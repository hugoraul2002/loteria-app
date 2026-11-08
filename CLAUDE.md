# Lotería Familiar — instrucciones para Claude Code

Este archivo es la especificación del proyecto. Léelo completo antes de cada tarea y respétalo.
Si algo de aquí choca con una petición mía, pregúntame antes de cambiar el diseño.

---

## 1. Qué estamos construyendo

Una **web app (PWA)** para jugar **lotería mexicana** en una reunión familiar, en tiempo real,
desde teléfonos Android y iPhone, **sin publicar en tiendas de apps**. Los jugadores abren un link
o escanean un QR.

La baraja es personalizada: **cada carta es un miembro de la familia** (o mascota, objeto, chiste
interno) con nombre, foto, número, verso y, opcionalmente, un audio grabado.

Tres tipos de usuario:

| Rol | Dispositivo | Cómo entra | Qué hace |
|---|---|---|---|
| **Administrador / anfitrión** | Laptop conectada a TV + bocina | Correo y contraseña (`supabase.auth.signInWithPassword`; el usuario se crea a mano en Supabase, sin pantalla de registro) | Arma la baraja, crea la sala, saca las cartas, controla las rondas |
| **Jugador** | Su teléfono | Sesión anónima de Supabase (sin registro) | Entra con código, elige tabla, marca frijolitos, grita "¡Lotería!" |
| **Pantalla del cantor** | La misma laptop del anfitrión | — | Muestra la carta en grande y la canta en voz alta |

---

## 2. Reglas del juego

1. El anfitrión crea una **sala** → se genera un **código de 4 letras** (ej. `TAMA`) y un QR.
2. Los jugadores entran con el código y escriben su nombre.
3. Cada jugador **elige su tabla** entre **3 opciones** generadas al azar (como en la vida real).
4. El anfitrión configura la ronda:
   - **Tamaño de tabla:** `3` (3×3) o `4` (4×4).
   - **Modo de victoria:** `llena` (tabla llena, el predeterminado), `linea` (fila, columna o diagonal),
     `esquinas` (las 4 esquinas), `centro` (las 4 casillas centrales, solo 4×4).
5. El anfitrión inicia → saca cartas **una por una** (botón manual o automático cada X segundos).
6. Cada carta se **canta** en la pantalla del anfitrión (audio + verso en grande).
7. Los jugadores marcan sus casillas tocándolas (frijolitos). Opción **auto-marcar** para abuelos y niños.
8. Al completar el patrón, el jugador aprieta **"¡LOTERÍA!"**.
9. El **servidor valida** contra las cartas que realmente salieron (no contra los frijolitos).
   **El primero que llega al servidor gana.** Un reclamo falso solo le muestra "¡Todavía no!" a ese jugador.
10. Con ganador, la ronda termina, se muestra la tabla ganadora en la TV y el anfitrión puede iniciar **nueva ronda**.
11. Si alguien llega tarde (ya salieron cartas), el servidor le asigna una tabla al azar y juega desde ese momento.
12. Mínimo de cartas en la baraja: `n*n + 4` (13 para 3×3, 20 para 4×4). Recomendado: 25+ para 3×3, 30+ para 4×4.
    La UI del admin debe mostrar esta advertencia.

---

## 3. Stack (no cambiar sin preguntar)

- **Vite + React 18+ + TypeScript (strict)**
- **Tailwind CSS v4** (con `@tailwindcss/vite`)
- **React Router** para las rutas
- **@supabase/supabase-js v2**: base de datos Postgres, Auth (correo con contraseña + anónimo), Realtime, Storage
- **vite-plugin-pwa**: instalable en pantalla de inicio
- **qrcode.react**: QR de la sala
- **browser-image-compression** (o canvas propio): comprimir fotos antes de subir
- Hosting: **Vercel** (despliegue automático desde GitHub)

Nada de backend propio (Node/Express). Toda la lógica crítica vive en **funciones SQL de Supabase**.

Variables de entorno (archivo `.env.local`, nunca subir a git):
```
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```
**Nunca** usar la `service_role` / secret key en el frontend.

---

## 4. Base de datos (ya está hecha y probada)

El esquema completo está en `supabase/migrations/0001_esquema_loteria.sql`. **No lo modifiques**
sin pedírmelo; si hace falta un cambio, crea una nueva migración `0002_...sql` y explícame por qué.

### Tablas
| Tabla | Para qué |
|---|---|
| `barajas` | Baraja reutilizable (`owner_id`, `nombre`) |
| `personajes` | Cartas: `baraja_id`, `numero`, `nombre`, `imagen_path`, `verso`, `audio_path` |
| `salas` | `codigo`, `anfitrion_id`, `baraja_id`, `estado` (`lobby`/`jugando`/`pausa`/`terminada`), `tamano_tabla`, `modo_victoria`, `ronda`, `ganador_jugador_id`, `cerrada` |
| `jugadores` | `sala_id`, `user_id`, `nombre`, `tabla bigint[]` (ids de personajes fila por fila), `marcas bigint[]` |
| `cartas_cantadas` | `sala_id`, `ronda`, `personaje_id`, `orden`, `cantada_at` |
| `reclamos` | Historial de "¡Lotería!" (`valido` true/false) |

### Reglas de acceso
- `barajas` y `personajes`: el admin las escribe **directamente** con supabase-js (RLS lo permite solo al dueño
  con sesión de correo). Cualquiera con sesión las puede leer.
- `salas`, `jugadores`, `cartas_cantadas`, `reclamos`: **solo lectura** desde el frontend
  (y solo para miembros de la sala). **Toda escritura va por RPC.**

### Funciones RPC (`supabase.rpc('nombre', {...})`)
| Función | Quién | Parámetros | Devuelve |
|---|---|---|---|
| `crear_sala` | anfitrión | `p_baraja_id, p_tamano=4, p_modo='llena'` | fila de `salas` |
| `unirse_sala` | jugador | `p_codigo, p_nombre` | fila de `jugadores` (si ya existía, la misma: reconexión) |
| `generar_tabla` | jugador | `p_sala_id` | `bigint[]` aleatorio (no lo guarda) |
| `elegir_tabla` | jugador | `p_sala_id, p_tabla` | `bigint[]` guardada (si llegó tarde, una del servidor) |
| `marcar` | jugador | `p_sala_id, p_personaje_id, p_marcado` | `bigint[]` marcas |
| `cambiar_estado` | anfitrión | `p_sala_id, p_estado` | fila de `salas` |
| `configurar_ronda` | anfitrión | `p_sala_id, p_tamano?, p_modo?` (solo en lobby) | fila de `salas` |
| `sacar_carta` | anfitrión | `p_sala_id` | fila de `cartas_cantadas`, o `null` si ya no hay cartas |
| `reclamar_loteria` | jugador | `p_sala_id` | `{ valido, motivo: 'gano'|'faltan_cartas'|'ya_hay_ganador'|'ronda_no_activa', ganador_jugador_id }` |
| `nueva_ronda` | anfitrión | `p_sala_id, p_tamano?, p_modo?` | fila de `salas` |
| `cerrar_sala` | anfitrión | `p_sala_id` | void |

Los errores llegan como texto en mayúsculas (`SALA_NO_EXISTE`, `SOLO_ANFITRION`, `BARAJA_MUY_PEQUENA`, etc.).
Crea un mapa en `src/lib/errores.ts` que los traduzca a mensajes amables en español.

Genera los tipos de TypeScript con `npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts`
(o escríbelos a mano a partir del SQL si no hay CLI).

### Storage
- Bucket público **`baraja`**.
- Ruta obligatoria: `{user_id}/{baraja_id}/{personaje_id}-{timestamp}.webp` (fotos) y `...-{timestamp}.{ext}` (audios).
  El `timestamp` en el nombre evita problemas de caché al reemplazar una foto.
- Solo el dueño (sesión con correo) puede subir/borrar en su carpeta.
- Leer con `supabase.storage.from('baraja').getPublicUrl(path)`.

---

## 5. Arquitectura del tiempo real

**Principio:** la base de datos es la única fuente de verdad. Los teléfonos solo **escuchan** y **piden acciones por RPC**.

### Suscripciones (Supabase Realtime, `postgres_changes`, filtradas por `sala_id`)
- `salas` (UPDATE, filtro `id=eq.{salaId}`): estado, ronda, ganador, modo, tamaño.
- `cartas_cantadas` (INSERT, filtro `sala_id=eq.{salaId}`): nueva carta.
- `jugadores` (INSERT/UPDATE, filtro `sala_id=eq.{salaId}`): lista de jugadores y tablas (la usa el anfitrión).
- **Presence** en un canal `sala:{codigo}` para saber quién está conectado (punto verde/gris en la TV).

### Resincronización (crítico)
Los teléfonos bloquean la pantalla, cambian de app o pierden señal. Implementa un hook
`useSalaEnVivo(salaId)` que:
1. Cargue el estado completo desde la base (sala, jugadores, cartas de la ronda actual, mi jugador).
2. Se suscriba a los cambios.
3. **Vuelva a cargar todo** cuando: el canal pase a `SUBSCRIBED` (incluida reconexión), ocurra
   `visibilitychange` a visible, o el evento `online`.
4. Ignore eventos de una `ronda` distinta a la actual.
5. Exponga `{ sala, jugadores, cartas, miJugador, conectado, cargando }`.

Nunca confíes solo en los eventos: siempre debe poder reconstruirse desde la base.

### Sesión del jugador
- Al abrir la app, si no hay sesión: `supabase.auth.signInAnonymously()`.
- La sesión persiste en el navegador → al volver, `unirse_sala` devuelve el mismo jugador con su tabla.
- Guardar en `localStorage` el último `codigo` y `nombre` para reconectar con un toque.

### Anfitrión
- El botón "Siguiente carta" llama `sacar_carta`. Deshabilitarlo mientras la llamada está en curso.
- Modo automático: intervalo configurable (8–30 s) que llama `sacar_carta`; se detiene solo si el estado
  deja de ser `jugando` (ganador, pausa) o si devuelve `null`.
- Solo puede haber **una** pantalla de anfitrión controlando el modo automático.

---

## 6. El cantor (audio)

- **El audio suena SOLO en la pantalla del anfitrión.** Los teléfonos muestran la carta en silencio
  (como mucho una vibración corta con `navigator.vibrate` donde exista).
- Prioridad al cantar una carta:
  1. Si la carta tiene `audio_path` → reproducir ese audio.
  2. Si no → **voz sintética** con `speechSynthesis` leyendo `"{numero}. {nombre}. {verso}"`.
     Elegir una voz en español (`es-MX`, `es-US`, `es-ES`…), configurable en la pantalla del anfitrión
     y recordada en `localStorage`. Velocidad ~0.9.
  3. Siempre mostrar el verso en grande para que un cantor humano pueda leerlo.
- Botón **"Repetir"** para volver a cantar la carta actual.
- **Desbloqueo de audio:** iOS y Chrome bloquean el audio hasta un toque del usuario. La pantalla del anfitrión
  muestra un botón "🔊 Activar sonido" antes de comenzar, que reproduce un sonido silencioso y un
  `speechSynthesis.speak` vacío.
- Precargar el audio de la siguiente carta no es posible (es aleatoria); precargar **todos** los audios al abrir la sala.

### Grabación de audios (panel admin)
- `MediaRecorder` con el formato que soporte el navegador (`MediaRecorder.isTypeSupported`:
  probar `audio/webm;codecs=opus`, luego `audio/mp4`). Guardar la extensión correcta.
- Límite de 15 segundos por audio. Botones: grabar, escuchar, volver a grabar, borrar.

---

## 7. Fotos

- En el admin: elegir foto (o cámara en el teléfono), **recorte cuadrado** (centrado por defecto, ajustable),
  compresión en el navegador a **400×400 WebP, < 150 KB**, y subir a Storage.
- Al entrar a una sala (jugador y anfitrión), **precargar todas las imágenes** de la baraja y mostrar
  una barra de "Cargando cartas…" para que no haya parpadeos durante el juego.
- Si una carta no tiene foto, mostrar un placeholder con las iniciales del nombre sobre un color derivado del número.

---

## 8. Rutas y pantallas

| Ruta | Quién | Contenido |
|---|---|---|
| `/` | Jugador | Inicio: campo de código + nombre, botón "Entrar". Si viene `?c=CODE` (del QR), prellenar. Enlace discreto "Soy el anfitrión" |
| `/sala/:codigo` | Jugador | Según estado: **lobby** (elegir 1 de 3 tablas, ver quién está), **jugando/pausa** (tabla, última carta, botón LOTERÍA), **terminada** (quién ganó, esperar nueva ronda) |
| `/admin` | Admin | Login con correo y contraseña. Lista de barajas, crear baraja, crear sala |
| `/admin/baraja/:id` | Admin | Editor de cartas: cuadrícula con todas, agregar/editar/borrar, foto, verso, audio, contador y advertencia de mínimo |
| `/anfitrion/:codigo` | Admin | Pantalla para TV (ver abajo) |

### Pantalla del anfitrión (`/anfitrion/:codigo`) — pensada para TV horizontal
- **Lobby:** código gigante + QR (URL `{origen}/?c={codigo}`), lista de jugadores con punto de conexión,
  quién ya eligió tabla, selector de tamaño y modo, botón "Activar sonido", botón "¡Comenzar!".
- **Jugando:** carta actual enorme (foto, número, nombre, verso), contador de cartas (12/30),
  tira con las últimas 5 cartas, botones Siguiente / Repetir / Pausa / Automático, selector de voz.
  Panel lateral plegable con la cuadrícula de todas las cartas (salidas en color, pendientes en gris).
- **Ganador:** pantalla de celebración con confeti, nombre del ganador y su tabla con las casillas resaltadas.
  Botones "Nueva ronda" (con selector de tamaño y modo) y "Cerrar sala".
- **Reclamos falsos:** aviso pequeño y temporal ("La tía Rosa gritó lotería… ¡pero no!"). Opcional, divertido.

### Pantalla del jugador (teléfono, vertical)
- Arriba: la **última carta** cantada (foto + nombre), tocable para ver las anteriores.
- Centro: la **tabla** ocupando el ancho, casillas cuadradas con foto y nombre. Al tocar, aparece un
  **frijolito** (círculo café con textura/sombra) con una pequeña animación. Tocar de nuevo lo quita.
  Las marcas se guardan con `marcar` (actualización optimista; si falla, revertir).
- Abajo: botón **"¡LOTERÍA!"** grande, siempre visible. Al apretarlo, confirmar con una animación y llamar
  `reclamar_loteria`. Mostrar el resultado según `motivo`.
- Interruptor **auto-marcar** (guardado en `localStorage`): marca automáticamente al salir cada carta.
- Indicador de conexión (si se pierde, banner "Reconectando…").
- Mantener la pantalla encendida con la **Wake Lock API** mientras se juega (re-pedirla al volver a la pestaña).

---

## 9. Diseño visual

- Estética de **lotería mexicana tradicional**: cartas con marco, número en la esquina superior izquierda,
  nombre abajo en tipografía de cartel; colores vivos (rojo, amarillo mostaza, verde, rosa mexicano, azul añil)
  sobre fondo crema/papel; detalles de papel picado en encabezados.
- Tipografías de Google Fonts con carácter (ej. una display tipo cartel para nombres y números, una sans
  legible para la interfaz). Usa la skill `frontend-design` si está disponible.
- **Mobile-first**, botones de al menos 48 px, textos grandes: juegan abuelos y niños.
- Todo el texto de la interfaz en **español**.
- Contraste alto; que se vea bien en exteriores con sol.

---

## 10. Estructura de carpetas sugerida

```
src/
  lib/
    supabase.ts          # cliente
    database.types.ts    # tipos generados
    errores.ts           # códigos de error → mensajes en español
    patrones.ts          # misma lógica de patron_completo (SOLO para resaltar en UI, nunca para decidir)
    audio.ts             # cantar(carta), desbloquearAudio(), voces disponibles
    imagenes.ts          # comprimir, recortar, subir, precargar
    wakeLock.ts
  hooks/
    useSesion.ts         # sesión anónima / admin
    useSalaEnVivo.ts     # estado + realtime + resincronización
    usePresencia.ts
  components/
    Carta.tsx            # carta individual estilo lotería
    Tabla.tsx            # cuadrícula del jugador con frijolitos
    Frijolito.tsx
    BotonLoteria.tsx
    QRSala.tsx
  pages/
    Inicio.tsx
    SalaJugador.tsx
    AdminLogin.tsx
    AdminBarajas.tsx
    AdminBaraja.tsx
    Anfitrion.tsx
supabase/
  migrations/0001_esquema_loteria.sql
```

---

## 11. Fases de trabajo

Trabaja **una fase a la vez**. Al terminar cada fase: explica cómo probarla y espera mi confirmación.

### Fase 0 — Arranque
- Crear proyecto Vite React TS, Tailwind v4, React Router, supabase-js, vite-plugin-pwa (manifest básico,
  nombre "Lotería Familiar", íconos placeholder), `.env.local` desde `.env.example`.
- Cliente de Supabase y página `/` mínima que muestre "Conectado" si `signInAnonymously` funciona.
- ✅ Listo cuando: `npm run dev` funciona y abre en el teléfono por la red local (`--host`).

### Fase 1 — Baraja (admin)
- Login de admin con correo y contraseña (`signInWithPassword`). Nada de OTP ni enlaces mágicos.
- CRUD de barajas y personajes, subida de fotos con recorte y compresión, verso, número automático (siguiente libre).
- ✅ Listo cuando: puedo crear una baraja con 5 familiares con foto y verso, y verlos en cuadrícula.

### Fase 2 — Salas y lobby
- Crear sala (RPC), pantalla del anfitrión en lobby con código y QR.
- Jugador: entrar con código/QR, sesión anónima, nombre, reconexión.
- Hook `useSalaEnVivo` + presencia.
- Elegir 1 de 3 tablas (`generar_tabla` ×3 → `elegir_tabla`).
- ✅ Listo cuando: con 3 pestañas + 1 teléfono, todos aparecen en la TV en tiempo real y eligen tabla.

### Fase 3 — Juego
- Comenzar, sacar carta (manual y automático), pausa.
- Jugador ve la carta al instante, marca frijolitos (con auto-marcar).
- Precarga de imágenes.
- ✅ Listo cuando: una partida completa fluye en varias pestañas sin recargar.

### Fase 4 — ¡Lotería!
- Botón y resultado (`reclamar_loteria`), pantalla de ganador en TV y teléfonos, nueva ronda, cerrar sala.
- Modos de victoria y tamaño configurables; resaltado del patrón con `patrones.ts`.
- ✅ Listo cuando: pruebo reclamo falso, ganador, empate (dos pestañas al mismo tiempo) y nueva ronda.

### Fase 5 — El cantor
- Voz sintética con selector de voz, desbloqueo de audio, botón repetir.
- Grabación de audios en el admin y reproducción prioritaria.
- ✅ Listo cuando: funciona en Chrome de escritorio y en Safari de iPhone.

### Fase 6 — Pulido y robustez
- Resincronización al bloquear/desbloquear, banner de reconexión, Wake Lock.
- Animaciones (frijolito, carta nueva, confeti), vibración, diseño final, íconos PWA reales.
- Mensajes de error amables.
- **Botón "Imprimir tablas"** en el admin: genera un PDF/página imprimible con N tablas aleatorias (plan B
  si falla el internet el día de la reunión).
- ✅ Listo cuando: bloqueo el teléfono 1 minuto a media partida, lo desbloqueo y todo está al día.

### Fase 7 — Despliegue
- Subir a GitHub, desplegar en Vercel con las variables de entorno, configurar `vercel.json` para que
  las rutas del SPA funcionen (rewrite a `index.html`).
- Agregar la URL de Vercel en Supabase → Authentication → URL Configuration (Site URL / Redirect URLs).
- ✅ Listo cuando: juego una partida con 4–5 personas usando la URL pública.

---

## 12. Cómo probar

- Varias pestañas = varios jugadores. **Cada jugador necesita una sesión distinta:** usa una ventana normal,
  una de incógnito y otro navegador, o perfiles distintos de Chrome.
- Probar en teléfono real con `npm run dev -- --host` (misma red Wi-Fi).
- Safari de iPhone es el navegador más estricto (audio, Wake Lock, PWA): pruébalo pronto, no al final.

---

## 13. Lo que NO hay que hacer

- No usar códigos OTP ni enlaces mágicos por correo, ni sugerir editar las plantillas de correo de Supabase
  (no se pueden editar sin SMTP propio). El admin entra con correo y contraseña.
- No poner lógica de quién gana, qué carta sale o validación de tablas en el frontend.
- No escribir directo en `salas`, `jugadores`, `cartas_cantadas` o `reclamos` (fallará por RLS; usar RPC).
- No reproducir audio en los teléfonos de los jugadores.
- No usar `localStorage` para estado del juego (solo preferencias: voz, auto-marcar, último código/nombre).
- No agregar librerías grandes sin preguntar (nada de Redux, Firebase, Socket.io, etc.).
- No usar la service key en el código del cliente.
