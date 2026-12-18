---
lang: es
translated_from: technical/architecture/transcript-portal.md
source_hash: ec5fb023
index: false
reviewed: 2026-12-02
---

# Portal de llamadas del agente de voz — plan

**En una línea:** Plan para un portal multi-inquilino en TanStack Start, respaldado por PostgreSQL, que almacena el contexto del agente de cada negocio y muestra transcripciones de texto en vivo mientras la llamada está en curso.

**Arriba:** [Mapa del proyecto](../../README.md). Este plan parte del flujo actual de llamadas en [Infraestructura](../infrastructure/README.md) y el manual del repositorio de código `~/Projects/Apps/voice-agent-platform/docs/local-test-setup.md`.

**Diseño histórico.** Para la implementación al 2026-12-17, consulta [funcionalidades y verificación de producción](../production-readiness.md). El estado y los ejemplos siguientes describen el plan original.

**Estado (2026-12-02):** **Planeado.** Nada de lo siguiente está implementado. El agente actual ([repositorio de código](https://github.com/Yeshua933/Voice-agent-platform)) no guarda datos de llamadas, lee el contexto del negocio desde código (`src/businesses/fumifaster.ts`) y cierra su conexión con OpenAI justo después del saludo.

> **Nota de alcance:** la hoja de ruta del vault indica "sin tablero" para la primera demo. Este portal pertenece a las fases 3–4 de la hoja de ruta (persistencia y monitoreo). Constrúyelo después de que pase la primera llamada real de prueba, o acepta explícitamente el cambio de alcance.

## Qué hace el portal

1. **Contexto del negocio:** cada negocio (inquilino) edita su perfil — horarios, servicios, zona, preguntas frecuentes y reglas que el agente debe seguir. El agente carga esto desde Postgres cuando entra una llamada, en lugar de leerlo del código.
2. **Monitoreo en vivo:** un operador abre el portal y observa la transcripción de la llamada aparecer línea por línea mientras la persona sigue hablando.
3. **Historial de llamadas:** cada llamada terminada conserva su transcripción, duración, resultado y la versión exacta de contexto que usó el agente.
4. **Multi-inquilino:** una sola base de datos atiende a muchos negocios; cada usuario solo ve los datos de su propio negocio. Tú (administrador de plataforma) puedes verlos todos.
5. **Costo, herramientas y calificación:** cuánto cuesta ejecutar cada parte de una llamada (en vivo, turno por turno), cada herramienta que llama el agente y una calificación de calidad de 0–100 al finalizar. Detalles: [Costo por llamada, llamadas a herramientas y evaluación](call-measurement.md).

**Solo texto, sin audio.** La plataforma nunca graba ni almacena audio de llamadas. Guarda dos tipos de texto:

- **Líneas del agente:** el texto de lo que dijo el agente, que OpenAI genera junto con su voz.
- **Líneas del llamante:** texto de una pasada separada de reconocimiento de voz que OpenAI ejecuta sobre el audio del llamante. Como esa pasada es independiente del modelo de voz, una línea del llamante puede diferir ocasionalmente de lo que el agente entendió. La interfaz etiqueta las líneas del llamante como "transcrito".

La grabación de llamadas en Twilio permanece desactivada. El `<Dial>` del TwiML Bin actual no graba salvo que se le indique.

## Respuesta: ¿cómo funciona el "tiempo real" si no es un webhook?

Un webhook es una solicitud HTTP puntual de un servidor a otro. No puede empujar actualizaciones a una pestaña abierta del navegador. Aquí el tiempo real requiere **dos saltos**, cada uno con su tecnología:

| Salto | Tecnología | Por qué |
|---|---|---|
| OpenAI → agente | **WebSocket** (la conexión "sideband" que el agente ya abre) | OpenAI transmite eventos de transcripción por ahí durante la llamada. Hoy se cierra tras el saludo; debe mantenerse abierta toda la llamada. |
| Agente → Postgres | Inserciones simples + `pg_notify` | Cada frase terminada se vuelve una fila. `NOTIFY` avisa a los oyentes "la llamada X tiene una nueva línea". |
| Postgres → servidor del portal | **`LISTEN`** en una conexión dedicada | Postgres empuja la notificación; sin sondeo repetitivo. |
| Servidor del portal → navegador | **Server-Sent Events (SSE)** | Flujo unidireccional del servidor al navegador sobre HTTP normal. Nativo en navegadores (`EventSource`), se reconecta solo y se sirve desde una ruta de servidor en TanStack Start. |

**Por qué SSE en lugar de WebSocket en el navegador:** los datos solo fluyen en una dirección (servidor → operador). SSE es más simple, no necesita otro servidor y se reconecta solo. Cambia a WebSockets únicamente si después los operadores necesitan enviar acciones durante la llamada (por ejemplo "tomar la llamada").

**Por qué `LISTEN/NOTIFY` en lugar de Redis o un servicio hospedado (Pusher, Ably, Supabase Realtime):** ya existe un Postgres y el volumen es pequeño (pocas llamadas a la vez). Reconsiderar cuando haya muchos servidores del portal o cientos de llamadas concurrentes.

Dos reglas lo hacen confiable:

- **`NOTIFY` es un timbre, no los datos.** Los mensajes se pierden si nadie escucha y tienen un límite de 8 KB. Envía solo `{tenant_id, call_id, seq}`; los datos que ve el navegador siempre salen de la tabla.
- **Puesta al día al reconectar.** Cada línea de transcripción tiene un número de secuencia por llamada. El navegador envía el último que vio (`Last-Event-ID`); el servidor entrega primero las filas faltantes y luego continúa en vivo.

### Flujo de transcripción en vivo (planeado)

```mermaid
sequenceDiagram
    autonumber
    participant Caller as Llamante
    participant OpenAI as OpenAI Realtime
    participant Agent as Agente de voz
    participant DB as Postgres
    participant Portal as Portal (TanStack Start)
    participant Op as Navegador operador
    Caller->>OpenAI: Habla (audio vía Twilio SIP)
    OpenAI->>Agent: Webhook realtime.call.incoming
    Agent->>DB: Buscar inquilino por número marcado, cargar contexto
    Agent->>DB: INSERT call (estado live)
    Agent->>OpenAI: Aceptar con instrucciones del inquilino
    Agent->>OpenAI: Abrir WebSocket sideband (abierto toda la llamada)
    Op->>Portal: Abrir página de llamada (EventSource)
    Portal->>DB: Enviar filas tras último seq, luego LISTEN
    loop Cada frase terminada
        OpenAI-->>Agent: Evento de transcripción (llamante o agente)
        Agent->>DB: INSERT línea de transcripción + pg_notify
        DB-->>Portal: NOTIFY call_id, seq
        Portal->>DB: SELECT filas nuevas (validando inquilino)
        Portal-->>Op: Evento SSE, aparece la línea
    end
    OpenAI-->>Agent: Se cierra el socket (termina la llamada)
    Agent->>DB: UPDATE llamada terminada, duración, resultado
```

Fuente editable: [transcript-portal-flow.mmd](transcript-portal-flow.mmd). Todo en este diagrama está planeado; hoy solo existen el webhook, la aceptación y el saludo.

## Arquitectura

El plan reutiliza librerías de LC Portal (TanStack Query, Table, Form, Drizzle, shadcn/ui, Zod) pero corre sobre TanStack Start en lugar de Next.js. Elimina lo que solo tenía sentido en Aeroflow (procedimientos almacenados de SQL Server, Okta, Nx, AWS Fargate).

```mermaid
flowchart LR
    subgraph Phone["Lado telefónico (existe)"]
        C[Llamante] --> T[Número Twilio]
        T --> O[OpenAI Realtime]
    end
    subgraph Repo["Repo voice-agent-platform (monorepo planeado)"]
        A[apps/agent<br/>Webhook Node + sideband]
        P[apps/portal<br/>TanStack Start]
        D[packages/db<br/>Esquema Drizzle + migraciones]
    end
    O -- webhook + WebSocket --> A
    A -- escrituras, NOTIFY --> PG[(PostgreSQL)]
    P -- lecturas, LISTEN --> PG
    D -. tipos compartidos .-> A
    D -. tipos compartidos .-> P
    P -- SSE --> B[Navegador operador]
```

Fuente editable: [transcript-portal-architecture.mmd](transcript-portal-architecture.mmd).

### Pila tecnológica (comparada con LC Portal)

Esta tabla muestra cada capa, qué usa LC Portal y qué usará este portal.

| Capa | LC Portal | Este portal | Nota |
|---|---|---|---|
| Framework | Next.js 16 App Router, React Server Components | **TanStack Start 1.x** (TanStack Router + funciones y rutas de servidor sobre Vite) | Ver [Elección de framework](#elección-de-framework) |
| Datos / tablas / formularios | TanStack Query v5, Table v8, Form v1 | Igual | Query para lista de llamadas, Table para historial, Form para editor de contexto |
| Validación | Zod | Igual | Esquemas compartidos entre agente y portal; valida también parámetros de URL |
| Base de datos | Postgres (Drizzle) + SPs de SQL Server | **Solo Postgres**, Drizzle ORM | Sin sistema legado de registro aquí |
| Kit UI | Radix + shadcn/ui + Tailwind | shadcn/ui + Tailwind | |
| Autenticación | NextAuth + Okta | **Better Auth** con plugin de organizaciones, enlace mágico por correo o Google | Organizaciones, miembros, roles e invitaciones mapean directo a inquilinos; Okta sobra para negocios pequeños |
| Estructura del repo | Monorepo Nx | Monorepo **npm workspaces** | Nx no hace falta para dos apps |
| Base local | Docker | Contenedor **Podman** `postgres:17` | Podman está instalado; Docker no |
| Observabilidad | Datadog + Sentry | Logs con pino (sin texto de transcripciones en logs) | Agregar herramientas hospedadas después |

### Elección de framework

**Decisión (propuesta 2026-12-02): TanStack Start**, condicionada a una prueba técnica de un día (paso de construcción 2). Si la prueba falla, volver a Next.js. Todo lo demás de la pila se mantiene igual.

Por qué encaja mejor que Next.js en esta app:

- **La app es un tablero en vivo con sesión iniciada.** No tiene páginas públicas ni SEO, y las pantallas clave (lista en vivo, transcripción en streaming) corren en el navegador de todos modos. React Server Components, el fuerte de Next.js, aporta poco aquí y suma reglas de caché (la documentación de LC Portal registra un fallo de fechas en `unstable_cache`, por ejemplo).
- **TanStack Router mantiene filtros tipados en la URL.** Los filtros de estado, fecha y búsqueda en la lista de llamadas son parámetros tipados y validados, así los enlaces a vistas filtradas simplemente funcionan.
- **Una misma familia de librerías.** Router, Query, Table y Form provienen del mismo proyecto y están diseñados para trabajar juntos.
- **Las rutas de servidor devuelven objetos `Response` estándar web.** Un `Response` en streaming es todo lo que necesita SSE.

Riesgos y cómo los atiende el plan:

- **Es joven.** TanStack Start 1.0 salió estable el 2026-10-13, así que hay menos guías y ejemplos que para Next.js. La prueba inicial valida la parte riesgosa (SSE + Postgres `LISTEN` + inicio de sesión) antes de construir pantallas.
- **Ya conoces Next.js del trabajo.** Los patrones de TanStack Query, Table y Form se conservan intactos; solo cambian el enrutamiento y la carga de datos.

Opciones consideradas y descartadas:

| Opción | Por qué no |
|---|---|
| Next.js 16 (pila LC Portal) | Respaldo sólido. Más complejidad de la que necesita este tablero. |
| React Router v7 (antes Remix) | Funciona, pero no aporta nada aquí que TanStack Start no tenga, y sale de la familia TanStack |
| API Hono + app Vite React simple | Servidor más sencillo, pero autenticación, enrutamiento y carga de servidor tendrían que cablearse a mano |
| SvelteKit | Deja fuera React, shadcn/ui y las librerías TanStack que ya usas |

**Restricción de hospedaje para cualquier opción:** el portal debe correr como servidor Node de larga duración (en esta máquina, un VPS o contenedor), no en funciones serverless. Los flujos SSE y la conexión `LISTEN` permanecen abiertos varios minutos, y las plataformas serverless los cortan.

## Multi-inquilino

- Cada tabla con datos de negocio tiene una columna `tenant_id`.
- **El inquilino se determina por el número marcado**, leído del encabezado SIP `To` en el webhook `realtime.call.incoming` y comparado contra `phone_numbers`. Nunca confíes en nada que diga o envíe el llamante.
- **Seguridad a nivel de fila (RLS) en Postgres** es el respaldo de seguridad: cada solicitud ejecuta `SET LOCAL app.tenant_id = …` dentro de una transacción, y las políticas solo devuelven filas coincidentes. Si falta un `WHERE`, devuelve vacío en lugar de datos de otro inquilino.
- El endpoint SSE verifica la membresía del usuario para el inquilino de la llamada antes de transmitir y la revalida en cada reconexión.

### Modelo de datos (planeado)

```mermaid
erDiagram
    tenants ||--o{ phone_numbers : "owns"
    tenants ||--o{ context_versions : "has"
    tenants ||--o{ memberships : "grants"
    users ||--o{ memberships : "holds"
    tenants ||--o{ calls : "receives"
    context_versions ||--o{ calls : "used by"
    calls ||--o{ transcript_lines : "contains"
    calls ||--o{ call_events : "logs"
    tenants { uuid id text name text slug text timezone }
    phone_numbers { text e164 uuid tenant_id bool active }
    context_versions { uuid id uuid tenant_id int version jsonb profile text instructions bool published }
    users { uuid id text email }
    memberships { uuid user_id uuid tenant_id text role }
    calls { uuid id uuid tenant_id text openai_call_id text status timestamptz started_at timestamptz ended_at text caller_masked uuid context_version_id text outcome }
    transcript_lines { uuid call_id uuid tenant_id int seq text speaker text text timestamptz at }
    call_events { uuid call_id uuid tenant_id text type jsonb data timestamptz at }
```

Fuente editable: [transcript-portal-erd.mmd](transcript-portal-erd.mmd).

Decisiones clave:

- **Usuarios y membresías vienen de Better Auth.** Su plugin de organizaciones crea sus propias tablas `user`, `organization`, `member` e `invitation`. `tenants.id` es el ID de organización de Better Auth, por lo que las cajas `users` y `memberships` del diagrama representan esas tablas.
- **Sin columnas ni archivos de audio en ningún lugar.** `transcript_lines.text` es el único contenido guardado de la llamada. `speaker` es `caller` o `agent`; las líneas del llamante conservan además una bandera `source = 'transcription'` para la etiqueta "transcrito".
- **`context_versions` es solo de anexado.** Editar crea una versión nueva; publicar la vuelve activa. Cada llamada registra qué versión usó para saber por qué el agente dijo algo el martes pasado.
- **`calls.openai_call_id` es único.** Eso reemplaza el `CallRegistry` en memoria por deduplicación durable (el README ya señala esta necesidad).
- **`caller_masked`** guarda únicamente los últimos 4 dígitos hasta tener listo el aviso de privacidad (ver [Privacidad y seguridad](#privacidad-y-seguridad)).
- **`call_events`** guarda eventos sin texto (aceptada, saludo enviado, error, colgado) para depuración, sin payloads crudos.
- **Las tablas de costos, llamadas a herramientas y calificación** (`cost_lines`, `price_rates`, `tool_calls`, `call_scores`, `call_ratings`) están definidas en [Costo por llamada, llamadas a herramientas y evaluación](call-measurement.md#data-model-additions).

## Interfaz recomendada

**Decisión (2026-12-02): dos pantallas principales, A + B, con D en teléfono.**

- **Bandeja de llamadas (A):** una "bandeja en vivo" de tres paneles, el patrón usado por herramientas de soporte como Intercom o Front. Sirve para *entender* una llamada: transcripción en vivo, herramientas, calificación y costo.
- **Tablero de seguimientos (B):** tablero con columnas Por devolver llamada → En proceso → Hecho. Sirve para *actuar* sobre llamadas: a quién devolver llamada, quién la atiende y notas.
- **Vista en teléfono (D):** la bandeja pasa a lista → transcripción → detalles; el tablero se vuelve una sola lista agrupada.

Las dos pantallas no se duplican: cada dato vive en una de ellas y la otra enlaza hacia ahí. La separación, los bocetos elegidos (con costo, herramientas y calificación), las otras opciones evaluadas y el flujo de seguimiento están en [Opciones de diseño de interfaz](../../design/portal-ui-options.md#chosen-layout).

```mermaid
flowchart LR
    L["Izquierda: lista de llamadas<br/>EN VIVO arriba con punto pulsante<br/>luego hoy, luego anteriores<br/>filtro por estado / fecha"] --> M["Centro: transcripción<br/>burbujas de chat: Llamante vs Agente<br/>autodesplazamiento en vivo<br/>'ir a lo último' al subir"]
    M --> R["Derecha: detalles de llamada<br/>número (enmascarado), cronómetro<br/>versión de contexto usada<br/>resultado, resumen, eventos"]
```

Fuente editable: [transcript-portal-ui.mmd](../../design/portal-ui.mmd). Diseño de baja fidelidad, no es el diseño final.

Páginas:

| Ruta | Propósito |
|---|---|
| `/` → `/calls` | Bandeja de llamadas (A), pantalla principal |
| `/calls/$callId` | Misma vista con una llamada seleccionada; enlace compartible |
| `/follow-ups` | Tablero de seguimientos (B); `?card=<callId>` abre el panel lateral |
| `/context` | Editor de contexto del negocio: secciones de formulario (perfil, horarios, servicios, preguntas frecuentes, reglas), borrador vs publicado, historial de versiones con diferencias, "vista previa de instrucciones" con el prompt exacto que recibirá el agente |
| `/numbers` | Números telefónicos asignados a este negocio (solo admin) |
| `/settings/team` | Invitar usuarios y asignar roles (propietario, lector) |
| `/admin/tenants` | Solo admin de plataforma: todos los negocios, costo y calificación, ver como admin, agregar negocio |
| `/admin/rates` | Solo admin de plataforma: tabla de tarifas y costo mensual por negocio |
| `/admin/health` | Solo admin de plataforma: estado del agente, errores, llamadas atascadas, cola de evaluación |

En teléfono los paneles se colapsan en lista → transcripción, con detalles en un panel deslizable. La mayoría de los dueños de negocio revisarán desde su teléfono.

Más adelante, fuera de la primera entrega: una tira compacta de estadísticas sobre la lista de llamadas (llamadas hoy, minutos, calificación promedio, preguntas sin respuesta).

### Editor de contexto del negocio (ciclo de mejora)

**Planeado.** Donde un negocio mantiene los datos y reglas que usa el agente, y donde las llamadas mal atendidas se convierten en mejores respuestas. Boceto: [editor de contexto](../../design/portal-ui-options.md#business-context-editor-improvement-loop).

Qué hace:

1. **Editar por sección:** perfil, horarios, servicios, zona de servicio, preguntas frecuentes, reglas (lo que el agente nunca debe hacer) y, desde la fase 3, qué herramientas están activas. Cada sección es un TanStack Form con validación Zod.
2. **Borrador y luego publicar.** Guardar crea un borrador; **Publicar** lo convierte en la versión que el agente carga en la siguiente llamada. Las llamadas en curso conservan la versión con la que iniciaron. Restaurar una versión anterior publica una copia como versión nueva, sin reescribir el historial.
3. **Ver exactamente qué recibe el agente.** Una vista previa muestra las instrucciones completas construidas por el mismo código que usa el agente (compartido desde `packages/`), más un diff contra la versión publicada.
4. **Ver cuánto cuesta.** La vista previa muestra el tamaño aproximado en tokens de las instrucciones. El agente las relee en cada turno, así que un contexto más largo eleva el costo de cada llamada ([por qué](call-measurement.md#the-parts-of-a-call-and-where-each-cost-comes-from)).
5. **Cerrar brechas de llamadas reales.** Un panel lista preguntas que el agente no pudo responder, agrupadas y contadas, cada una enlazada a sus llamadas. **Agregar a sección** abre la sección correspondiente con la pregunta precargada; publicar marca la brecha como resuelta por esa versión.

Quién puede usarlo: propietarios editan y publican; lectores consultan; el administrador de plataforma puede hacer ambos para cualquier negocio. Cada publicación registra quién la hizo y cuándo.

Más adelante: probar un borrador por chat de texto antes de publicarlo.

### Resumen de administración de plataforma (solo tú)

**Planeado.** Tu vista sobre todos los negocios: si cada uno funciona, cuánto cuesta y qué tan buenas son sus llamadas. Boceto: [resumen admin](../../design/portal-ui-options.md#platform-admin-overview-you-only).

Qué hace:

1. **Todos los negocios en una tabla:** llamadas en vivo, llamadas y minutos hoy, costo hoy, costo por llamada, calificación promedio, seguimientos abiertos y estado de contexto (publicado o borrador). Ordenar por costo o calificación detecta problemas rápido.
2. **Ver como admin:** abrir un negocio muestra su portal con un banner indicando que lo ves como admin. Cada consulta administrativa de una llamada queda auditada, porque implica leer la transcripción de un cliente.
3. **Agregar negocio:** crear el inquilino, asociar número telefónico, escribir la primera versión de contexto e invitar al propietario por correo.
4. **Costos y tarifas** (`/admin/rates`): editar la tabla de tarifas con fecha de entrada en vigor, ver costo mensual por negocio incluyendo rentas de números y fijar una alerta diaria de gasto por negocio.
5. **Salud** (`/admin/health`): agente arriba o caído, errores de webhook y socket, llamadas atascadas en `live` y cuántas esperan evaluación.

Cómo funciona el acceso: "admin de plataforma" es una marca en tu usuario, no una membresía en un negocio. Las páginas administrativas usan un rol de base de datos separado al que RLS permite leer entre negocios; las páginas de inquilino nunca lo usan.

## Cambios necesarios en el agente

El agente actual todavía no puede alimentar este portal. Cambios requeridos:

1. **Mantener abierto el WebSocket sideband toda la llamada.** Hoy `RealtimeService.greet` lo cierra tras `response.done`.
2. **Activar transcripción del llamante.** Agregar transcripción de entrada en los ajustes de sesión al aceptar (`audio.input.transcription` en OpenAI Realtime con modelo de transcripción). Sin eso solo el lado del agente tiene texto.
3. **Manejar eventos de transcripción:** líneas del llamante desde `conversation.item.input_audio_transcription.completed`; líneas del agente desde `response.output_audio_transcript.done`. Guardar una fila por frase terminada; texto parcial en streaming puede agregarse después si se desea. Confirmar los nombres exactos de eventos contra la documentación vigente de OpenAI al implementar.
4. **Consultar inquilino y contexto desde Postgres** por el número marcado, reemplazando el import fijo de `fumifaster`.
5. **Escribir primero la fila de llamada y luego aceptar.** Si hay conflicto en `openai_call_id` único, omitir (webhook duplicado).
6. **Marcar la llamada como terminada** cuando cierre el socket, y marcar como `abandoned` llamadas atascadas en `live` más de N minutos (protección ante caídas del agente).
7. **Registrar uso para costo:** guardar tokens y duraciones de cada `response.done` y evento de transcripción como líneas de costo ([cómo](call-measurement.md#how-a-cost-is-calculated)).
8. **Registrar llamadas a herramientas** cuando existan y encolar el trabajo de evaluación al terminar la llamada ([cómo](call-measurement.md#scoring-at-the-end-of-a-call)).

## Privacidad y seguridad

No se graba audio, pero una transcripción de texto de lo que dijo un llamante sigue siendo dato personal: la gente dice su nombre, dirección y teléfono. Guardarla cambia la regla actual del proyecto ("no registrar transcripciones ni identidades de llamantes"). Antes de guardar datos de llamantes **reales**:

- Publicar un aviso de privacidad (requerido en México por la ley LFPDPPP) y añadir una breve mención en el saludo. Redactarlo como transcripción y no grabación, ya que no se guarda audio; por ejemplo: "Esta llamada es atendida por un asistente virtual y se guarda una transcripción en texto."
- Definir un periodo de retención (propuesta: 90 días para transcripciones y luego borrado) y una tarea nocturna de limpieza.
- Mantener el texto de transcripciones fuera de los logs de aplicación; los logs llevan solo IDs.
- Restringir acceso por roles; registrar quién consultó una llamada si un negocio lo solicita.
- Hasta entonces, usar únicamente llamadas de prueba desde tu propio teléfono.

## Orden de construcción

Cada paso es un pull request con su propia verificación. Los estimados son aproximados, no medidos. Para construir con ciclo de agentes, el mismo trabajo se divide en 18 iteraciones autoverificables con puertas en [Iteraciones para un ciclo de agentes](../history/portal-iterations.md).

| # | Paso | Terminado cuando | Est. |
|---|---|---|---|
| 1 | Convertir el repo a npm workspaces: `apps/agent` (mover código actual), `apps/portal`, `packages/db` | Las pruebas existentes siguen pasando desde la nueva ruta | 0.5 día |
| 2 | **Prueba técnica de framework:** app mínima TanStack Start con acceso Better Auth y una ruta de servidor que transmita SSE desde Postgres `LISTEN`, corriendo como servidor Node | Ejecutar `NOTIFY` en `psql` aparece en un navegador con sesión en ~1 s; la reconexión funciona tras reiniciar el servidor. Si no, cambiar a Next.js antes del paso 6 | 1 día |
| 3 | Postgres en Podman, esquema Drizzle, migraciones, políticas RLS, semilla de Fumifaster + número + contexto v1 | `npm run db:migrate && npm run db:seed` funciona; prueba RLS demuestra que el inquilino A no puede leer datos del inquilino B | 1 día |
| 4 | El agente lee inquilino + contexto desde DB, escribe fila `calls`, deduplicación durable | Una llamada de prueba crea una fila `calls` con el inquilino y versión de contexto correctos | 1 día |
| 5 | El agente mantiene abierto el sideband, activa transcripción del llamante, guarda `transcript_lines` + `pg_notify` | Una llamada de prueba produce líneas ordenadas de llamante y agente en DB, sin audio en ningún lado | 1–2 días |
| 6 | Esqueleto del portal: TanStack Start, organizaciones Better Auth, diseño shadcn, historial `/calls` con TanStack Query/Table y filtros tipados en URL | El propietario autenticado ve solo sus llamadas | 1–2 días |
| 7 | En vivo: conexión `LISTEN`, ruta SSE con puesta al día, autodesplazamiento del panel de transcripción | Dos navegadores ven actualizarse la misma llamada en ~1 s; recargar a mitad de llamada no deja huecos ni duplicados | 1–2 días |
| 8 | [Editor de contexto](#editor-de-contexto-del-negocio-ciclo-de-mejora): secciones, borrador y publicación, versiones, vista previa de instrucciones con tamaño; el agente toma la nueva versión en la siguiente llamada | Cambiar horarios en el portal cambia la respuesta del agente en la siguiente llamada | 1–2 días |
| 9 | Puntos de privacidad arriba, tarea de retención, limpieza de llamadas atascadas | Checklist firmado antes de cualquier llamada real de clientes | 0.5–1 día |
| 10–13 | Captura de costos, costo en vivo, trabajo de evaluación, bitácora de herramientas | Ver [Costo, herramientas y evaluación — pasos de construcción](call-measurement.md#build-steps). La captura de costos puede iniciar justo tras el paso 5 | 4.5–6 días |
| 14 | [Resumen admin](#resumen-de-administración-de-plataforma-solo-tú): tabla de negocios, ver como admin con auditoría, agregar negocio, tarifas y salud | Puedes agregar un segundo negocio de prueba, ver ambos lado a lado con costo y calificación, y cada vista admin queda auditada | 2 días |
| 15 | Panel de brechas en el editor de contexto, alimentado por el trabajo de evaluación (paso 12) | Una pregunta de prueba sin respuesta aparece en el panel; añadir la respuesta y publicar la marca resuelta | 1 día |
| 16 | Tablero de seguimientos (B): columnas, panel lateral, asignar, nota, arrastrar y soltar más botones Iniciar/Hecho, vista móvil; "Enviar a seguimientos" en bandeja | Una llamada enviada a seguimientos aparece en Por devolver llamada en otro navegador, pasa a Hecho y la bandeja refleja el nuevo estado | 1.5–2 días |

## Decisiones abiertas

- **Hospedaje:** ¿portal y agente en esta máquina Fedora detrás de Tailscale por ahora, o mover ambos a un VPS pequeño (por ejemplo Lightsail) con Postgres? Recomendación: local primero, VPS cuando salga el piloto en vivo.
- **Framework:** TanStack Start (recomendado) o Next.js. La prueba del paso 2 lo define.
- **Método de acceso:** decidido el 2026-12-02 — enlace mágico por correo; en desarrollo el enlace se imprime en consola del servidor. Hace falta un servicio de correo real (como Resend) antes de que entren otras personas.
- **Resumen por llamada:** generar un resumen corto tras colgar, en el mismo trabajo en segundo plano que la calificación (añade un pequeño costo por llamada; fuera del camino en vivo).
- **Visibilidad de costos y modelo de evaluación:** decidido el 2026-12-02, ver [decisiones de medición](call-measurement.md#open-decisions).
- **Idioma del portal:** decidido el 2026-12-02 — inglés por ahora, con cada cadena visible en un archivo de mensajes por pantalla para añadir español después.
