# Lotería Familiar — Primeros pasos

Guía para pasar de esta carpeta a la app funcionando. Sigue los pasos en orden.

## Qué hay en esta carpeta

| Archivo | Para qué |
|---|---|
| `CLAUDE.md` | La especificación completa. Claude Code la lee sola en cada sesión |
| `supabase/migrations/0001_esquema_loteria.sql` | La base de datos completa (tablas, seguridad, reglas del juego). Ya probada |
| `.env.example` | Plantilla de las claves de Supabase |
| `PRIMEROS_PASOS.md` | Esta guía |

---

## Paso 1 — Instala lo necesario (una sola vez)

1. **Node.js 22 LTS** o más reciente: https://nodejs.org
2. **Git**: https://git-scm.com
3. **Claude Code**: sigue la guía oficial en https://docs.claude.com/en/docs/claude-code
4. Una cuenta gratis en **Supabase** (https://supabase.com), **GitHub** y **Vercel** (https://vercel.com, entra con tu GitHub).

---

## Paso 2 — Crea el proyecto en Supabase

1. En Supabase, crea un **New project**. Ponle `loteria-familiar`, guarda la contraseña de la base de datos
   en un lugar seguro y elige la región más cercana (por ejemplo, una de Estados Unidos).
2. Ve a **SQL Editor → New query**, abre el archivo `supabase/migrations/0001_esquema_loteria.sql`,
   copia **todo** su contenido, pégalo y presiona **Run**. Debe decir *Success*.
   ⚠️ Ejecútalo una sola vez. Si lo corres de nuevo dará error porque las tablas ya existen.
3. Ve a **Authentication → Sign In / Providers** y activa **Allow anonymous sign-ins**
   (así los jugadores entran sin registrarse). Deja **Email** activado (es para ti, el administrador).
4. Copia tus claves: en el botón **Connect** del proyecto, o en **Project Settings → API Keys**, busca
   - la **Project URL** (algo como `https://abcd1234.supabase.co`)
   - la **publishable key** (empieza con `sb_publishable_…`; en proyectos antiguos se llama *anon key*)

   ⚠️ Nunca copies la *secret key* / *service_role* a la app.

---

## Paso 3 — Prepara la carpeta del proyecto

1. Copia la carpeta `loteria-familiar` donde guardes tus proyectos.
2. Dentro, crea un archivo `.env.local` copiando `.env.example` y pega tus valores:
   ```
   VITE_SUPABASE_URL=https://abcd1234.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx
   ```
3. Abre una terminal en esa carpeta y ejecuta `claude`.

---

## Paso 4 — Construye por fases con Claude Code

Copia y pega estos mensajes **uno a la vez**. Al terminar cada fase, pruébala antes de pasar a la siguiente.
Si algo falla, descríbele a Claude Code qué ves (o pega el error de la consola).

**Fase 0 — Arranque**
```
Lee CLAUDE.md completo. Haz la Fase 0. El proyecto debe crearse dentro de esta misma carpeta,
sin borrar CLAUDE.md, PRIMEROS_PASOS.md ni la carpeta supabase/. Al final dime cómo abrirlo en mi teléfono.
```

**Fase 1 — Baraja**
```
Haz la Fase 1 de CLAUDE.md: login del administrador con correo y el editor de la baraja con fotos,
recorte cuadrado, compresión y versos.
```

**Fase 2 — Salas**
```
Haz la Fase 2 de CLAUDE.md: crear sala, pantalla del anfitrión en lobby con código y QR, entrada de
jugadores con sesión anónima, el hook useSalaEnVivo con resincronización, presencia y elegir 1 de 3 tablas.
```

**Fase 3 — Juego**
```
Haz la Fase 3 de CLAUDE.md: comenzar la ronda, sacar cartas (manual y automático), pausa, que los
jugadores vean la carta al instante y marquen frijolitos con opción de auto-marcar. Precarga las imágenes.
```

**Fase 4 — ¡Lotería!**
```
Haz la Fase 4 de CLAUDE.md: botón ¡LOTERÍA! con validación por RPC, pantallas de ganador en la TV
y en los teléfonos, nueva ronda con tamaño y modo configurables, y cerrar sala.
```

**Fase 5 — El cantor**
```
Haz la Fase 5 de CLAUDE.md: cantar cartas con voz sintética en español (con selector de voz),
desbloqueo de audio para iPhone, botón repetir, y grabación de audios por carta en el admin.
```

**Fase 6 — Pulido**
```
Haz la Fase 6 de CLAUDE.md: robustez de reconexión, Wake Lock, animaciones, diseño final estilo
lotería mexicana, mensajes de error amables y el botón para imprimir tablas en PDF.
```

**Fase 7 — Publicar**
```
Haz la Fase 7 de CLAUDE.md: prepárame el proyecto para GitHub y Vercel, y dame los pasos exactos
que debo hacer yo en GitHub, Vercel y Supabase.
```

### Consejos
- Para simular varios jugadores en tu computadora, usa ventanas de **incógnito** o **navegadores distintos**
  (cada uno necesita su propia sesión).
- Prueba en un **iPhone real** desde la Fase 2. Safari es el más delicado con el audio y la pantalla encendida.
- Haz `git commit` al terminar cada fase que funcione, así puedes volver atrás si algo se rompe.
- El correo de inicio de sesión gratuito de Supabase tiene un límite bajo de envíos por hora. Para un solo
  administrador basta; si no te llega, espera unos minutos.

---

## Paso 5 — Antes de la reunión

- [ ] **Uno o dos días antes, entra a Supabase y abre el proyecto.** Los proyectos gratis se pausan tras
      7 días sin uso; si está pausado, presiona *Restore* (no se pierde nada).
- [ ] Haz una partida de prueba completa con 4 o 5 personas usando la URL pública.
- [ ] Carga todas las cartas con foto y verso (y graba los audios que quieras).
- [ ] Revisa el Wi-Fi del lugar o que haya buena señal de datos.
- [ ] Ten la laptop conectada a la TV y a una bocina, con el sonido activado.
- [ ] Crea la sala antes de que llegue la gente, con el QR en la TV.
- [ ] Imprime algunas tablas como plan B.

¡Que se diviertan!
