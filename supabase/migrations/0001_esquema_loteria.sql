-- =====================================================================
--  LOTERÍA FAMILIAR — Esquema inicial para Supabase
-- ---------------------------------------------------------------------
--  Cómo usarlo:
--    Supabase → SQL Editor → New query → pega TODO este archivo → Run.
--    Ejecútalo UNA sola vez en un proyecto nuevo.
--
--  Principios:
--    * La base de datos es la única fuente de verdad del juego.
--    * Las tablas de juego (salas, jugadores, cartas_cantadas, reclamos)
--      NO se escriben directamente desde el frontend: solo a través de
--      las funciones RPC de este archivo (security definer), que validan
--      quién puede hacer qué.
--    * Los jugadores entran con "inicio de sesión anónimo" de Supabase.
--      El administrador (quien arma la baraja y es anfitrión) entra con
--      correo electrónico, para no perder su baraja si borra el navegador.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Funciones auxiliares
-- ---------------------------------------------------------------------

-- ¿El usuario actual entró con sesión anónima?
create or replace function public.es_anonimo()
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;


-- ---------------------------------------------------------------------
-- 2. Tablas
-- ---------------------------------------------------------------------

-- Baraja: el conjunto de cartas (familiares). Se reutiliza en muchas salas.
create table public.barajas (
  id          bigint generated always as identity primary key,
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre      text not null check (char_length(btrim(nombre)) between 1 and 60),
  created_at  timestamptz not null default now()
);

-- Cada carta de la baraja = un familiar (o mascota, objeto, chiste interno…)
create table public.personajes (
  id           bigint generated always as identity primary key,
  baraja_id    bigint not null references public.barajas(id) on delete cascade,
  numero       int not null check (numero > 0),
  nombre       text not null check (char_length(btrim(nombre)) between 1 and 40),
  imagen_path  text,   -- ruta dentro del bucket "baraja" de Storage
  verso        text,   -- lo que se "canta" (texto)
  audio_path   text,   -- audio grabado opcional, ruta dentro del bucket "baraja"
  created_at   timestamptz not null default now(),
  unique (baraja_id, numero)
);

-- Sala de juego. "ronda" aumenta cada vez que se juega otra partida en la misma sala.
create table public.salas (
  id                  bigint generated always as identity primary key,
  codigo              text not null,
  anfitrion_id        uuid not null references auth.users(id) on delete cascade,
  baraja_id           bigint not null references public.barajas(id) on delete restrict,
  estado              text not null default 'lobby'
                      check (estado in ('lobby', 'jugando', 'pausa', 'terminada')),
  tamano_tabla        int  not null default 4 check (tamano_tabla in (3, 4)),
  modo_victoria       text not null default 'llena'
                      check (modo_victoria in ('llena', 'linea', 'esquinas', 'centro')),
  ronda               int  not null default 1,
  ganador_jugador_id  bigint,
  cerrada             boolean not null default false,
  created_at          timestamptz not null default now(),
  constraint centro_solo_en_4x4 check (modo_victoria <> 'centro' or tamano_tabla = 4)
);

-- El código solo tiene que ser único entre salas abiertas.
create unique index salas_codigo_abierta on public.salas (codigo) where not cerrada;

-- Jugador dentro de una sala. Un mismo usuario (dispositivo) = un jugador por sala,
-- así al reconectarse recupera su misma tabla.
create table public.jugadores (
  id          bigint generated always as identity primary key,
  sala_id     bigint not null references public.salas(id) on delete cascade,
  user_id     uuid   not null references auth.users(id) on delete cascade,
  nombre      text   not null check (char_length(btrim(nombre)) between 1 and 30),
  tabla       bigint[],                    -- ids de personajes, fila por fila (null = aún no elige)
  marcas      bigint[] not null default '{}',  -- personajes marcados ("frijolitos")
  created_at  timestamptz not null default now(),
  unique (sala_id, user_id)
);
create index jugadores_user_id on public.jugadores (user_id);

alter table public.salas
  add constraint salas_ganador_fk
  foreign key (ganador_jugador_id) references public.jugadores(id) on delete set null;

-- Historial de cartas que han salido en cada ronda.
create table public.cartas_cantadas (
  id            bigint generated always as identity primary key,
  sala_id       bigint not null references public.salas(id) on delete cascade,
  ronda         int    not null,
  personaje_id  bigint not null references public.personajes(id) on delete cascade,
  orden         int    not null,
  cantada_at    timestamptz not null default now(),
  unique (sala_id, ronda, personaje_id),
  unique (sala_id, ronda, orden)
);

-- Cada vez que alguien aprieta "¡Lotería!" (válido o no).
create table public.reclamos (
  id          bigint generated always as identity primary key,
  sala_id     bigint not null references public.salas(id) on delete cascade,
  ronda       int    not null,
  jugador_id  bigint not null references public.jugadores(id) on delete cascade,
  valido      boolean not null,
  created_at  timestamptz not null default now()
);
create index reclamos_sala_ronda on public.reclamos (sala_id, ronda);


-- ---------------------------------------------------------------------
-- 3. Más auxiliares (necesitan las tablas)
-- ---------------------------------------------------------------------

-- ¿El usuario actual es jugador o anfitrión de esta sala?
create or replace function public.es_miembro(p_sala_id bigint)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.jugadores j
                 where j.sala_id = p_sala_id and j.user_id = auth.uid())
      or exists (select 1 from public.salas s
                 where s.id = p_sala_id and s.anfitrion_id = auth.uid())
$$;

-- ¿La tabla cumple el patrón de victoria con las cartas que ya salieron?
-- Posiciones 1..n*n, fila por fila.
create or replace function public.patron_completo(
  p_tabla bigint[], p_cantadas bigint[], p_n int, p_modo text)
returns boolean
language plpgsql immutable
set search_path = ''
as $$
declare
  ok   boolean[];
  r    int;
  c    int;
  todo boolean;
begin
  if p_tabla is null or cardinality(p_tabla) <> p_n * p_n then
    return false;
  end if;

  ok := array(
    select t = any(coalesce(p_cantadas, '{}'::bigint[]))
    from unnest(p_tabla) with ordinality as u(t, k)
    order by k
  );

  if p_modo = 'llena' then
    return not (false = any(ok));

  elsif p_modo = 'esquinas' then
    return ok[1] and ok[p_n] and ok[p_n * (p_n - 1) + 1] and ok[p_n * p_n];

  elsif p_modo = 'centro' then
    if p_n <> 4 then return false; end if;
    return ok[6] and ok[7] and ok[10] and ok[11];

  elsif p_modo = 'linea' then
    -- filas
    for r in 0 .. p_n - 1 loop
      todo := true;
      for c in 0 .. p_n - 1 loop todo := todo and ok[r * p_n + c + 1]; end loop;
      if todo then return true; end if;
    end loop;
    -- columnas
    for c in 0 .. p_n - 1 loop
      todo := true;
      for r in 0 .. p_n - 1 loop todo := todo and ok[r * p_n + c + 1]; end loop;
      if todo then return true; end if;
    end loop;
    -- diagonal principal
    todo := true;
    for r in 0 .. p_n - 1 loop todo := todo and ok[r * p_n + r + 1]; end loop;
    if todo then return true; end if;
    -- diagonal inversa
    todo := true;
    for r in 0 .. p_n - 1 loop todo := todo and ok[r * p_n + (p_n - 1 - r) + 1]; end loop;
    return todo;
  end if;

  return false;
end
$$;

-- Tabla aleatoria (uso interno).
create or replace function public._tabla_aleatoria(p_baraja_id bigint, p_n int)
returns bigint[]
language sql volatile security definer
set search_path = ''
as $$
  select array_agg(id)
  from (select p.id from public.personajes p
        where p.baraja_id = p_baraja_id
        order by random()
        limit p_n * p_n) x
$$;

-- Mínimo de cartas en la baraja para un tamaño de tabla.
-- (Con más cartas las tablas se parecen menos; se recomiendan 25+ para 3x3 y 30+ para 4x4.)
create or replace function public._minimo_cartas(p_n int)
returns int
language sql immutable
set search_path = ''
as $$ select p_n * p_n + 4 $$;


-- ---------------------------------------------------------------------
-- 4. Funciones RPC del juego (las llama el frontend con supabase.rpc)
-- ---------------------------------------------------------------------

-- ANFITRIÓN: crea una sala con un código de 4 letras (sin I ni O para evitar confusiones).
create or replace function public.crear_sala(
  p_baraja_id bigint, p_tamano int default 4, p_modo text default 'llena')
returns public.salas
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala     public.salas;
  v_codigo   text;
  v_intentos int := 0;
  v_cartas   int;
begin
  if auth.uid() is null then raise exception 'NO_AUTENTICADO'; end if;

  if not exists (select 1 from public.barajas b
                 where b.id = p_baraja_id and b.owner_id = auth.uid()) then
    raise exception 'BARAJA_NO_ES_TUYA';
  end if;

  select count(*) into v_cartas from public.personajes where baraja_id = p_baraja_id;
  if v_cartas < public._minimo_cartas(p_tamano) then
    raise exception 'BARAJA_MUY_PEQUENA: se necesitan al menos % cartas para tablas de %x%',
      public._minimo_cartas(p_tamano), p_tamano, p_tamano;
  end if;

  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '')
      into v_codigo
      from generate_series(1, 4);
    exit when not exists (select 1 from public.salas where codigo = v_codigo and not cerrada);
    v_intentos := v_intentos + 1;
    if v_intentos > 50 then raise exception 'NO_SE_PUDO_GENERAR_CODIGO'; end if;
  end loop;

  insert into public.salas (codigo, anfitrion_id, baraja_id, tamano_tabla, modo_victoria)
  values (v_codigo, auth.uid(), p_baraja_id, p_tamano, p_modo)
  returning * into v_sala;

  return v_sala;
end
$$;

-- JUGADOR: entra a una sala con su código. Si ya estaba (reconexión), solo actualiza el nombre.
create or replace function public.unirse_sala(p_codigo text, p_nombre text)
returns public.jugadores
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala    public.salas;
  v_jugador public.jugadores;
begin
  if auth.uid() is null then raise exception 'NO_AUTENTICADO'; end if;

  select * into v_sala from public.salas
  where codigo = upper(btrim(p_codigo)) and not cerrada;
  if not found then raise exception 'SALA_NO_EXISTE'; end if;

  insert into public.jugadores (sala_id, user_id, nombre)
  values (v_sala.id, auth.uid(), btrim(p_nombre))
  on conflict (sala_id, user_id) do update set nombre = excluded.nombre
  returning * into v_jugador;

  return v_jugador;
end
$$;

-- JUGADOR: genera una tabla al azar para mostrarla como opción (no la guarda).
create or replace function public.generar_tabla(p_sala_id bigint)
returns bigint[]
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala public.salas;
begin
  if not public.es_miembro(p_sala_id) then raise exception 'NO_ERES_MIEMBRO'; end if;
  select * into v_sala from public.salas where id = p_sala_id;
  return public._tabla_aleatoria(v_sala.baraja_id, v_sala.tamano_tabla);
end
$$;

-- JUGADOR: guarda la tabla elegida.
--  * Si la ronda aún no tiene cartas cantadas: acepta la tabla enviada (validándola).
--  * Si ya empezaron a salir cartas (llegó tarde): ignora la tabla enviada y le asigna
--    una al azar desde el servidor, para que nadie pueda armar una tabla "a la medida".
create or replace function public.elegir_tabla(p_sala_id bigint, p_tabla bigint[])
returns bigint[]
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala    public.salas;
  v_jugador public.jugadores;
  v_n       int;
  v_tabla   bigint[];
begin
  select * into v_sala from public.salas where id = p_sala_id for update;
  if not found then raise exception 'SALA_NO_EXISTE'; end if;

  select * into v_jugador from public.jugadores
  where sala_id = p_sala_id and user_id = auth.uid();
  if not found then raise exception 'NO_ERES_JUGADOR'; end if;

  if v_sala.estado = 'terminada' then raise exception 'RONDA_TERMINADA'; end if;

  v_n := v_sala.tamano_tabla;

  if exists (select 1 from public.cartas_cantadas
             where sala_id = p_sala_id and ronda = v_sala.ronda) then
    -- Ronda en curso: no se puede cambiar de tabla; si no tiene, se asigna una al azar.
    if v_jugador.tabla is not null then
      return v_jugador.tabla;
    end if;
    v_tabla := public._tabla_aleatoria(v_sala.baraja_id, v_n);
  else
    if p_tabla is null or cardinality(p_tabla) <> v_n * v_n then
      raise exception 'TABLA_TAMANO_INVALIDO';
    end if;
    if (select count(distinct x) from unnest(p_tabla) as x) <> v_n * v_n then
      raise exception 'TABLA_CON_REPETIDOS';
    end if;
    if (select count(*) from public.personajes
        where baraja_id = v_sala.baraja_id and id = any(p_tabla)) <> v_n * v_n then
      raise exception 'TABLA_CON_CARTAS_AJENAS';
    end if;
    v_tabla := p_tabla;
  end if;

  update public.jugadores set tabla = v_tabla, marcas = '{}' where id = v_jugador.id;
  return v_tabla;
end
$$;

-- JUGADOR: pone o quita un frijolito. Devuelve las marcas actualizadas.
create or replace function public.marcar(p_sala_id bigint, p_personaje_id bigint, p_marcado boolean)
returns bigint[]
language plpgsql security definer
set search_path = ''
as $$
declare
  v_marcas bigint[];
begin
  update public.jugadores
  set marcas = case
                 when p_marcado then array_append(array_remove(marcas, p_personaje_id), p_personaje_id)
                 else array_remove(marcas, p_personaje_id)
               end
  where sala_id = p_sala_id
    and user_id = auth.uid()
    and p_personaje_id = any(tabla)
  returning marcas into v_marcas;

  if not found then raise exception 'NO_SE_PUEDE_MARCAR'; end if;
  return v_marcas;
end
$$;

-- ANFITRIÓN: cambia el estado de la ronda.
--   lobby → jugando, jugando → pausa, pausa → jugando, jugando/pausa → terminada
create or replace function public.cambiar_estado(p_sala_id bigint, p_estado text)
returns public.salas
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala public.salas;
begin
  select * into v_sala from public.salas where id = p_sala_id for update;
  if not found or v_sala.anfitrion_id <> auth.uid() then raise exception 'SOLO_ANFITRION'; end if;

  if not (
       (v_sala.estado = 'lobby'   and p_estado = 'jugando')
    or (v_sala.estado = 'jugando' and p_estado in ('pausa', 'terminada'))
    or (v_sala.estado = 'pausa'   and p_estado in ('jugando', 'terminada'))
  ) then
    raise exception 'TRANSICION_INVALIDA: % → %', v_sala.estado, p_estado;
  end if;

  update public.salas set estado = p_estado where id = p_sala_id returning * into v_sala;
  return v_sala;
end
$$;

-- ANFITRIÓN: cambia tamaño de tabla y/o modo de victoria mientras la sala está en lobby.
-- Si cambia el tamaño, se borran las tablas ya elegidas.
create or replace function public.configurar_ronda(
  p_sala_id bigint, p_tamano int default null, p_modo text default null)
returns public.salas
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala   public.salas;
  v_tamano int;
begin
  select * into v_sala from public.salas where id = p_sala_id for update;
  if not found or v_sala.anfitrion_id <> auth.uid() then raise exception 'SOLO_ANFITRION'; end if;
  if v_sala.estado <> 'lobby' then raise exception 'SOLO_EN_LOBBY'; end if;

  v_tamano := coalesce(p_tamano, v_sala.tamano_tabla);
  if (select count(*) from public.personajes where baraja_id = v_sala.baraja_id)
       < public._minimo_cartas(v_tamano) then
    raise exception 'BARAJA_MUY_PEQUENA';
  end if;

  update public.salas
  set tamano_tabla = v_tamano,
      modo_victoria = coalesce(p_modo, modo_victoria)
  where id = p_sala_id
  returning * into v_sala;

  -- Las tablas guardadas que no coincidan con el nuevo tamaño se descartan.
  update public.jugadores
  set tabla = null, marcas = '{}'
  where sala_id = p_sala_id
    and tabla is not null
    and cardinality(tabla) <> v_tamano * v_tamano;

  return v_sala;
end
$$;

-- ANFITRIÓN: saca la siguiente carta al azar entre las que no han salido en esta ronda.
-- Devuelve la fila insertada en cartas_cantadas, o null si ya salieron todas
-- (en ese caso la ronda pasa a 'terminada').
create or replace function public.sacar_carta(p_sala_id bigint)
returns public.cartas_cantadas
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala      public.salas;
  v_personaje bigint;
  v_orden     int;
  v_carta     public.cartas_cantadas;
begin
  select * into v_sala from public.salas where id = p_sala_id for update;
  if not found or v_sala.anfitrion_id <> auth.uid() then raise exception 'SOLO_ANFITRION'; end if;
  if v_sala.estado <> 'jugando' then raise exception 'JUEGO_NO_ACTIVO'; end if;

  select p.id into v_personaje
  from public.personajes p
  where p.baraja_id = v_sala.baraja_id
    and not exists (select 1 from public.cartas_cantadas c
                    where c.sala_id = v_sala.id and c.ronda = v_sala.ronda
                      and c.personaje_id = p.id)
  order by random()
  limit 1;

  if v_personaje is null then
    update public.salas set estado = 'terminada' where id = p_sala_id;
    return null;
  end if;

  select coalesce(max(orden), 0) + 1 into v_orden
  from public.cartas_cantadas where sala_id = p_sala_id and ronda = v_sala.ronda;

  insert into public.cartas_cantadas (sala_id, ronda, personaje_id, orden)
  values (p_sala_id, v_sala.ronda, v_personaje, v_orden)
  returning * into v_carta;

  return v_carta;
end
$$;

-- JUGADOR: "¡Lotería!". Valida contra las cartas que realmente salieron
-- (no contra los frijolitos). El primero que llega al servidor gana.
-- Devuelve: { valido, motivo, ganador_jugador_id }
--   motivo: 'gano' | 'faltan_cartas' | 'ya_hay_ganador' | 'ronda_no_activa'
create or replace function public.reclamar_loteria(p_sala_id bigint)
returns json
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala     public.salas;
  v_jugador  public.jugadores;
  v_cantadas bigint[];
  v_valido   boolean;
begin
  select * into v_sala from public.salas where id = p_sala_id for update;
  if not found then raise exception 'SALA_NO_EXISTE'; end if;

  select * into v_jugador from public.jugadores
  where sala_id = p_sala_id and user_id = auth.uid();
  if not found then raise exception 'NO_ERES_JUGADOR'; end if;

  if v_sala.ganador_jugador_id is not null then
    return json_build_object('valido', false, 'motivo', 'ya_hay_ganador',
                             'ganador_jugador_id', v_sala.ganador_jugador_id);
  end if;

  if v_sala.estado not in ('jugando', 'pausa') then
    return json_build_object('valido', false, 'motivo', 'ronda_no_activa',
                             'ganador_jugador_id', null);
  end if;

  select array_agg(personaje_id) into v_cantadas
  from public.cartas_cantadas where sala_id = p_sala_id and ronda = v_sala.ronda;

  v_valido := public.patron_completo(v_jugador.tabla, v_cantadas,
                                     v_sala.tamano_tabla, v_sala.modo_victoria);

  insert into public.reclamos (sala_id, ronda, jugador_id, valido)
  values (p_sala_id, v_sala.ronda, v_jugador.id, v_valido);

  if v_valido then
    update public.salas
    set ganador_jugador_id = v_jugador.id, estado = 'terminada'
    where id = p_sala_id;
    return json_build_object('valido', true, 'motivo', 'gano',
                             'ganador_jugador_id', v_jugador.id);
  end if;

  return json_build_object('valido', false, 'motivo', 'faltan_cartas',
                           'ganador_jugador_id', null);
end
$$;

-- ANFITRIÓN: empieza otra ronda en la misma sala (todos vuelven a elegir tabla).
create or replace function public.nueva_ronda(
  p_sala_id bigint, p_tamano int default null, p_modo text default null)
returns public.salas
language plpgsql security definer
set search_path = ''
as $$
declare
  v_sala   public.salas;
  v_tamano int;
begin
  select * into v_sala from public.salas where id = p_sala_id for update;
  if not found or v_sala.anfitrion_id <> auth.uid() then raise exception 'SOLO_ANFITRION'; end if;

  v_tamano := coalesce(p_tamano, v_sala.tamano_tabla);
  if (select count(*) from public.personajes where baraja_id = v_sala.baraja_id)
       < public._minimo_cartas(v_tamano) then
    raise exception 'BARAJA_MUY_PEQUENA';
  end if;

  update public.salas
  set ronda = ronda + 1,
      estado = 'lobby',
      ganador_jugador_id = null,
      tamano_tabla = v_tamano,
      modo_victoria = coalesce(p_modo, modo_victoria)
  where id = p_sala_id
  returning * into v_sala;

  update public.jugadores set tabla = null, marcas = '{}' where sala_id = p_sala_id;

  return v_sala;
end
$$;

-- ANFITRIÓN: cierra la sala (libera el código).
create or replace function public.cerrar_sala(p_sala_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.salas set cerrada = true
  where id = p_sala_id and anfitrion_id = auth.uid();
  if not found then raise exception 'SOLO_ANFITRION'; end if;
end
$$;


-- ---------------------------------------------------------------------
-- 5. Permisos de ejecución
-- ---------------------------------------------------------------------
-- Nadie sin sesión (rol anon) puede llamar funciones. Los jugadores anónimos
-- de Supabase usan el rol "authenticated", así que sí pueden.

revoke execute on function
  public.es_anonimo(), public.es_miembro(bigint),
  public.patron_completo(bigint[], bigint[], int, text),
  public._tabla_aleatoria(bigint, int), public._minimo_cartas(int),
  public.crear_sala(bigint, int, text), public.unirse_sala(text, text),
  public.generar_tabla(bigint), public.elegir_tabla(bigint, bigint[]),
  public.marcar(bigint, bigint, boolean), public.cambiar_estado(bigint, text),
  public.configurar_ronda(bigint, int, text), public.sacar_carta(bigint),
  public.reclamar_loteria(bigint), public.nueva_ronda(bigint, int, text),
  public.cerrar_sala(bigint)
from public, anon;

grant execute on function
  public.es_anonimo(), public.es_miembro(bigint),
  public.patron_completo(bigint[], bigint[], int, text),
  public.crear_sala(bigint, int, text), public.unirse_sala(text, text),
  public.generar_tabla(bigint), public.elegir_tabla(bigint, bigint[]),
  public.marcar(bigint, bigint, boolean), public.cambiar_estado(bigint, text),
  public.configurar_ronda(bigint, int, text), public.sacar_carta(bigint),
  public.reclamar_loteria(bigint), public.nueva_ronda(bigint, int, text),
  public.cerrar_sala(bigint)
to authenticated;
-- _tabla_aleatoria y _minimo_cartas quedan solo para uso interno.


-- ---------------------------------------------------------------------
-- 6. Seguridad por filas (RLS)
-- ---------------------------------------------------------------------

alter table public.barajas         enable row level security;
alter table public.personajes      enable row level security;
alter table public.salas           enable row level security;
alter table public.jugadores       enable row level security;
alter table public.cartas_cantadas enable row level security;
alter table public.reclamos        enable row level security;

-- Barajas: cualquiera con sesión las puede leer; solo el dueño (con correo) las edita.
create policy barajas_leer on public.barajas
  for select to authenticated using (true);
create policy barajas_crear on public.barajas
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and not public.es_anonimo());
create policy barajas_editar on public.barajas
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy barajas_borrar on public.barajas
  for delete to authenticated using (owner_id = (select auth.uid()));

-- Personajes: lectura para todos con sesión; escritura solo el dueño de la baraja.
create policy personajes_leer on public.personajes
  for select to authenticated using (true);
create policy personajes_crear on public.personajes
  for insert to authenticated
  with check (exists (select 1 from public.barajas b
                      where b.id = baraja_id and b.owner_id = (select auth.uid())));
create policy personajes_editar on public.personajes
  for update to authenticated
  using (exists (select 1 from public.barajas b
                 where b.id = baraja_id and b.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.barajas b
                      where b.id = baraja_id and b.owner_id = (select auth.uid())));
create policy personajes_borrar on public.personajes
  for delete to authenticated
  using (exists (select 1 from public.barajas b
                 where b.id = baraja_id and b.owner_id = (select auth.uid())));

-- Tablas del juego: solo lectura para los miembros de la sala.
-- (Se escriben exclusivamente a través de las funciones RPC.)
create policy salas_leer on public.salas
  for select to authenticated using (public.es_miembro(id));
create policy jugadores_leer on public.jugadores
  for select to authenticated using (public.es_miembro(sala_id));
create policy cartas_leer on public.cartas_cantadas
  for select to authenticated using (public.es_miembro(sala_id));
create policy reclamos_leer on public.reclamos
  for select to authenticated using (public.es_miembro(sala_id));


-- ---------------------------------------------------------------------
-- 7. Tiempo real
-- ---------------------------------------------------------------------
-- Los cambios en estas tablas se envían por Supabase Realtime
-- (respetando las políticas RLS de arriba).

alter publication supabase_realtime
  add table public.salas, public.jugadores, public.cartas_cantadas, public.reclamos;


-- ---------------------------------------------------------------------
-- 8. Almacenamiento de fotos y audios
-- ---------------------------------------------------------------------
-- Bucket público "baraja" (lectura pública por URL).
-- Ruta de archivos: {user_id}/{baraja_id}/{personaje_id}-{timestamp}.webp
-- Solo el administrador (sesión con correo) sube, cambia o borra archivos en su carpeta.

insert into storage.buckets (id, name, public)
values ('baraja', 'baraja', true)
on conflict (id) do nothing;

create policy baraja_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'baraja'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and not public.es_anonimo());

create policy baraja_actualizar on storage.objects
  for update to authenticated
  using (bucket_id = 'baraja'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and not public.es_anonimo());

create policy baraja_borrar on storage.objects
  for delete to authenticated
  using (bucket_id = 'baraja'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and not public.es_anonimo());

-- Fin del esquema.
