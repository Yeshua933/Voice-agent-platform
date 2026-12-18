---
lang: es
translated_from: technical/history/portal-iterations.md
source_hash: bc63c154
index: false
reviewed: 2026-12-02
---

# Portal de llamadas del agente de voz — iteraciones para un ciclo de agentes

**En una línea:** El plan del portal de llamadas dividido en 20 iteraciones pequeñas, cada una un pull request que un agente puede tomar, construir, verificar y entregar en ciclo hasta completar todas; la app se construye primero y las pruebas automatizadas se agrupan al final.

**Arriba:** [Plan del portal de llamadas](../architecture/transcript-portal.md). Esa nota dice *qué* construir y por qué; esta dice *en qué orden* y *cómo demuestra un agente que cada pieza funciona*. Detalles de costo, herramientas y evaluación: [Costo por llamada, llamadas a herramientas y evaluación](../architecture/call-measurement.md). Pantallas: [Opciones de diseño de interfaz](../../design/portal-ui-options.md#chosen-layout).

**Diseño histórico.** Para la implementación al 2026-12-17, consulta [funcionalidades y verificación de producción](../production-readiness.md). El estado y los ejemplos siguientes describen el plan original.

**Estado (2026-12-02):** **En progreso.** I0 está fusionado; I1 está en revisión. El avance se rastrea en el repositorio de código, no aquí (ver [Seguimiento de avance](#seguimiento-de-avance)).

**Cambio de orden (decidido el 2026-12-02): construir primero, probar al final.** Poner la app en marcha antes de escribir pruebas automatizadas. Cada iteración se valida con una **prueba de humo** rápida (arrancarla y verla funcionar una vez), y todas las pruebas automatizadas nuevas, incluido el servidor simulado de OpenAI (I2), pasan al hito [M7 Lote de pruebas](#m7--lote-de-pruebas-al-final). Detalles: [Construir primero, probar al final](#construir-primero-probar-al-final).

## Cómo funciona el ciclo

Una corrida del agente ejecuta **una iteración** y se detiene. Tú revisas y fusionas su pull request; la siguiente corrida toma la siguiente iteración. El ciclo se pausa solo en las **puertas**: una decisión que solo tú puedes tomar, una llamada telefónica real o la aprobación de privacidad.

```mermaid
stateDiagram-v2
    [*] --> todo
    todo --> in_progress: el agente la toma (deps listas, puertas abiertas)
    in_progress --> in_review: verificaciones pasan, PR abierto
    in_progress --> blocked: fallan tras 3 intentos
    blocked --> in_progress: tú la desbloqueas
    in_review --> in_progress: pides cambios
    in_review --> done: fusionas el PR
    done --> [*]
```

Fuente editable: [iteration-lifecycle.mmd](iteration-lifecycle.mmd). Texto alternativo: una iteración pasa de todo a in progress, luego a in review cuando pasan sus pruebas o a blocked tras tres intentos fallidos, y queda done cuando fusionas el pull request.

### Construir primero, probar al final

Decidido el 2026-12-02 por el propietario: lograr primero que la app funcione de extremo a extremo; escribir pruebas automatizadas al final, cuando el código haya dejado de moverse.

- **Durante M1–M6**, una iteración termina cuando `npm run verify` sigue pasando (verificación de tipos más pruebas existentes) y su **prueba de humo** funciona: el agente o portal arranca y la nueva función trabaja una vez, validada a mano con `curl`, un script o el navegador integrado. Las pruebas de humo aparecen en [Pruebas de humo durante la construcción](#pruebas-de-humo-durante-la-construcción). No escribir pruebas automatizadas nuevas en estas iteraciones.
- **La lista "Terminado cuando" de cada tarjeta se conserva** como especificación para las pruebas escritas en [M7](#m7--lote-de-pruebas-al-final). Las pruebas ya escritas en I1 (aislamiento de inquilinos) permanecen activas.
- **La llamada telefónica real (H1) se vuelve la prueba principal** de que el lado del agente funciona, porque el servidor simulado de OpenAI (I2) se construye al final. Cualquier prueba de humo que requiera OpenAI la realiza el propietario en H1, no el agente.
- **Riesgo aceptado:** los fallos se detectan más tarde y pueden requerir retrabajo en varias iteraciones. El aislamiento de inquilinos ya está probado, lo que cubre el riesgo más grave.

```mermaid
flowchart LR
    B[Construcción M1–M6<br/>tipos + prueba de humo] --> H[Llamada real H1<br/>propietario]
    H --> T[Lote de pruebas M7<br/>OpenAI simulado, pruebas agente,<br/>pruebas navegador]
    T --> P[Aprobación privacidad H2]
```

Fuente editable: [iterations-build-then-test.mmd](iterations-build-then-test.mmd). Texto alternativo: los hitos de construcción se revisan con tipos y pruebas de humo, sigue la llamada real del propietario, luego el lote de pruebas y después la aprobación de privacidad. Todo planeado.

## Protocolo del ciclo (para el agente)

Lee toda esta sección al inicio de cada corrida. Estas reglas prevalecen sobre cualquier implicación de una tarjeta de iteración.

### Cada corrida

1. **Leer el tablero de avance.** Trae `origin/main` y lee `docs/portal/PROGRESS.md` en el repositorio de código. Antes de fusionar I0 no existe: entonces la siguiente iteración es I0.
2. **Esperar si hay una revisión pendiente.** Si alguna iteración está `in_review`, revisa su pull request. Fusionado → márcala `done` como primer cambio de la rama de esta corrida. Aún abierto → reporta "waiting for review: <enlace PR>" y detente sin cambiar nada.
3. **Elegir la siguiente iteración:** la primera fila `todo`, en orden de tabla, cuyas dependencias estén todas `done` y cuyas puertas estén despejadas. Si una puerta la bloquea, reporta la puerta y qué necesitas del propietario y detente. Si todas las filas están `done`, reporta que el ciclo terminó y detenlo.
4. **Preparar el worktree.** Usa el único worktree de agente, nunca la carpeta principal:

   ```bash
   git -C ~/Projects/Apps/voice-agent-platform worktree list
   git -C ~/Projects/Apps/voice-agent-platform worktree add --detach ~/Projects/.worktrees/Voice-agent-platform origin/main   # only if missing
   git -C ~/Projects/.worktrees/Voice-agent-platform status --short   # must be empty; otherwise stop and ask
   git -C ~/Projects/.worktrees/Voice-agent-platform fetch origin
   git -C ~/Projects/.worktrees/Voice-agent-platform switch -c portal/<id>-<slug> origin/main
   ```

5. **Construir solo el alcance de esa iteración.** Sigue su tarjeta. Si la tarjeta es incorrecta o imposible, haz el ajuste mínimo razonable y regístralo bajo **Plan deviations** en el pull request y en las notas del tablero. Nunca cambies por tu cuenta una decisión registrada en el vault.
6. **Ejecutar las verificaciones:** `npm run verify` más la [prueba de humo](#pruebas-de-humo-durante-la-construcción) de la iteración; en M7, todas las comprobaciones de la tarjeta. Todas deben pasar. No escribas nuevas pruebas automatizadas antes de M7. Si algo falla, corrige y reintenta como máximo **3 veces**; luego marca la fila `blocked` indicando qué falló, abre un pull request en **borrador** y detente.
7. **Registrarlo.** Cambia la fila a `in_review` con el enlace del PR, fecha y notas breves. Agrega una línea bajo `## Unreleased` en `CHANGELOG.md`.
8. **Publicar.** Haz commit, push y abre un pull request listo cuyo cuerpo enumere: qué cambió, verificaciones ejecutadas con resultados, desviaciones del plan y cualquier acción requerida del propietario. El repositorio pertenece a la cuenta personal de GitHub del propietario, así que pasa su token a `gh` sin cambiar de cuenta:

   ```bash
   GH_TOKEN="$(gh auth token --user Yeshua933)" gh pr create --fill-first --base main
   ```

9. **Detenerse.** Deja el worktree limpio. Una iteración por corrida.

### Siempre

- **Sin secretos en git.** Las llaves reales permanecen en LastPass y `.env`. Las pruebas usan llaves ficticias y el servidor simulado.
- **Sin datos reales de llamantes.** Los fixtures son sintéticos; el registro de H1 es revisado y anonimizado por el propietario antes de subirse.
- **Sin llamadas telefónicas ni gasto.** Solo el propietario hace llamadas y ejecuta la revisión real por IA (H1, D4).
- **Sin audio** almacenado en ningún lado ([por qué](../architecture/transcript-portal.md#what-the-portal-does)).
- **Seguridad Git:** nunca ejecutes `checkout`, `stash`, `reset` o `rebase` en `~/Projects/Apps/voice-agent-platform`; nunca hagas commit de cambios que no hiciste.
- **Las notas del vault** solo se cambian mediante el proceso del vault (`~/Projects/Documentation/AGENTS.md`), al final de hitos, nunca en medio de una iteración.

### Iniciar el ciclo

En Claude Code, desde cualquier carpeta en esta máquina, el propietario lo inicia con:

```text
/loop Work the voice agent portal build: follow "Loop protocol (for the agent)" in ~/Projects/Documentation/SyncedProjects/voice-agent-platform/portal/iterations.md. Do exactly one iteration per run, then stop. If waiting for a review or a gate, say so and check again later.
```

Sin intervalo, `/loop` regula su ritmo solo; mientras espera revisión debe revisar con poca frecuencia (cada 30–60 minutos). Cualquier otro agente puede ejecutar la misma instrucción una vez por iteración.

## Puertas (solo propietario)

Son los puntos donde el ciclo se detiene hasta que actúes. Cada una tiene un valor predeterminado que el agente puede usar si escribiste "use default" en la tabla de Puertas del tablero.

**Decidido el 2026-12-02:** D1–D4 usan sus valores predeterminados; la [plantilla del tablero](#seguimiento-de-avance) ya lo registra, así que el ciclo no se detiene en ellas. Para D4 esto significa que el trabajo de evaluación se construye y prueba con revisor simulado y modelo configurable; tú eliges el modelo real tras probarlo en llamadas de prueba. H1, H2 y R no tienen valor predeterminado y quedan contigo.

| ID | Puerta | Necesaria antes de | Valor predeterminado si dices "use default" |
|---|---|---|---|
| D1 | Método de inicio de sesión | I6 | Enlace mágico por correo; en desarrollo se imprime en consola del servidor, sin requerir servicio de correo todavía |
| D2 | Idioma del portal | I7 | Inglés por ahora, con cada texto visible en un archivo de mensajes por pantalla para traducir al español después |
| D3 | ¿Los negocios ven costos? | I10 | No: solo admin; los negocios ven minutos |
| D4 | Modelo para la revisión por IA | Corrida real de I11 (pruebas usan simulador) | Modelo de texto económico en la cuenta actual de OpenAI, elegido por ti tras 10–20 llamadas de prueba |
| H1 | Llamada real de prueba por el nuevo agente y archivo de eventos grabado | Fin de M2; recomendado antes de I8 | Ninguno: tú haces la llamada, revisas las filas en Postgres y apruebas el registro anonimizado |
| H2 | Aprobación de privacidad: aviso publicado, mención en saludo, retención configurada | Cualquier llamada real de clientes (después de I19) | Ninguno |
| R | Revisión y fusión de pull request | Cada iteración | Ninguno |

## Hitos y dependencias

El diagrama muestra qué iteraciones deben fusionarse antes de que inicien otras; las puertas marcan dónde se pausa el ciclo.

```mermaid
flowchart LR
    subgraph M1["M1 Base"]
        I0[I0 Workspace] --> I1[I1 Base de datos]
    end
    subgraph M2["M2 El agente registra llamadas"]
        I3[I3 Inquilino + contexto] --> I4[I4 Transcripción]
        I4 --> I5[I5 Captura de costos]
    end
    subgraph M3["M3 Bandeja en vivo"]
        I6[I6 Spike] --> I7[I7 Estructura portal]
        I7 --> I8[I8 Bandeja en vivo]
    end
    subgraph M4["M4 Medición"]
        I9[I9 Editor contexto]
        I10[I10 Costo en vivo]
        I11[I11 Trabajo evaluación] --> I12[I12 UI calificación]
    end
    subgraph M5["M5 Operación y admin"]
        I13[I13 Tablero seguimientos]
        I14[I14 Resumen admin]
        I15[I15 Panel brechas]
    end
    subgraph M6["M6 Herramientas y privacidad"]
        I16[I16 Herramientas]
        I17[I17 Privacidad]
    end
    I1 --> I3
    I1 --> I6
    I4 --> I8
    I7 --> I9
    I3 --> I9
    I5 --> I10
    I8 --> I10
    I4 --> I11
    I8 --> I12
    I8 --> I13
    I10 --> I14
    I11 --> I15
    I9 --> I15
    I8 --> I16
    I12 --> I17
    I5 -. H1 llamada real .-> I8
    subgraph M7["M7 Lote de pruebas"]
        I2[I2 OpenAI simulado] --> I18[I18 Pruebas agente]
        I2 --> I19[I19 Pruebas navegador]
    end
    I17 --> I2
    I19 -. H2 aprobación privacidad .-> Live[Llamadas reales de clientes]
```

Fuente editable: [iterations-dependencies.mmd](iterations-dependencies.mmd). Texto alternativo: siete hitos desde la base hasta el lote de pruebas; las flechas muestran qué iteración debe fusionarse antes de iniciar la siguiente, con la puerta de llamada real H1 antes de la bandeja en vivo, el servidor OpenAI simulado y pruebas automatizadas al final, y la puerta de privacidad H2 antes de llamadas reales de clientes.

## Iteraciones

Cada tarjeta tiene las mismas partes: **Meta**, **Depende de**, **Puerta**, **Alcance**, **Tareas**, **Terminado cuando** y **Fuera de alcance**. Desde el 2026-12-02, **Terminado cuando** en M1–M6 sirve como especificación para las pruebas escritas en M7; durante la construcción decide la [prueba de humo](#pruebas-de-humo-durante-la-construcción). Los estimados son aproximaciones de tiempo de agente, no medidos. Los enlaces "Plan" apuntan al detalle de diseño.

### Pruebas de humo durante la construcción

Esta tabla enumera la verificación rápida que cierra cada iteración de construcción. "Navegador" significa el navegador integrado, validado manualmente con captura en el pull request.

| ID | Prueba de humo |
|---|---|
| I0 | `npm run verify`; `/health` del agente responde ok (hecho) |
| I1 | `npm run db:reset` funciona; la prueba de aislamiento existente pasa (hecho) |
| I3 | Un webhook de prueba firmado para el número sembrado crea una fila `calls` con inquilino y versión correctos; repetir el mismo webhook no agrega otra; un número desconocido no agrega ninguna (la llamada accept a OpenAI puede fallar con llave ficticia) |
| I4 | Un script reproduce algunos eventos de llamante y agente por los manejadores del agente hacia Postgres; las filas quedan en orden y una sesión `psql` `LISTEN` imprime una notificación por línea |
| I5 | El mismo script con cifras `usage`; el total de la llamada iguala el cálculo manual en el pull request |
| I6 | Navegador: iniciar sesión con enlace mágico de consola; un `NOTIFY` desde `psql` aparece en la página; se reconecta tras reiniciar el servidor |
| I7 | Navegador: un usuario de Fumifaster ve solo llamadas de Fumifaster; los filtros sobreviven una recarga; usable a 375 px |
| I8 | Navegador: las líneas insertadas por el script de I4 aparecen en vivo en dos ventanas; recargar a mitad de llamada no deja huecos |
| I9 | Navegador: publicar nuevos horarios; el siguiente webhook de prueba carga la nueva versión |
| I10 | Navegador: el total acumulado sube conforme el script agrega consumo; un usuario de negocio no ve montos en dólares |
| I11 | Correr el trabajo sobre una llamada terminada con el revisor simulado; aparece una fila de calificación |
| I12 | Navegador: se muestran la calificación y sus enlaces de evidencia; se guarda una calificación humana |
| I13 | Navegador: enviar una llamada a seguimientos, moverla a Hecho y ver el estado en la bandeja |
| I14 | Navegador: el admin ve ambos negocios; un propietario recibe "not found" en `/admin` |
| I15 | Navegador: una pregunta sin respuesta sembrada aparece y se resuelve tras publicar |
| I16 | Script: corre la herramienta de prueba, guarda su fila con argumentos enmascarados y rechaza una herramienta apagada |
| I17 | Correr el trabajo de retención sobre filas con fecha atrasada; solo se borra el texto expirado |

### M1 — Base

#### I0 — Workspace, comando verify y tablero de avance

- **Meta:** un solo repositorio con tres partes y un comando que pruebe que todo sigue funcionando.
- **Depende de:** ninguna. **Puerta:** ninguna. **Est.:** 0.5 día.
- **Alcance:** raíz del repositorio, `apps/agent/` (código movido), `packages/db/` (paquete vacío), `docs/portal/PROGRESS.md`.
- **Tareas:**
  1. Convertir a npm workspaces. Mover `src/` y `test/` a `apps/agent/` sin cambiar comportamiento.
  2. Agregar scripts raíz: `verify` (verificación de tipos + pruebas en cada workspace), `test`, `check`.
  3. Crear `docs/portal/PROGRESS.md` desde la [plantilla de tablero](#seguimiento-de-avance), con I0 en `in_review`.
- **Terminado cuando:** `npm install && npm run verify` pasa; las 3 pruebas existentes pasan desde `apps/agent`; `npm run dev -w apps/agent` arranca y `GET /health` devuelve `{"status":"ok"}` con un `.env` ficticio.
- **Fuera de alcance:** la base de datos y cualquier comportamiento nuevo.

#### I1 — Postgres local, esquema y seguridad a nivel de fila

- **Meta:** todo el modelo de datos en Postgres, aislando los datos de cada negocio.
- **Depende de:** I0. **Puerta:** ninguna. **Est.:** 1 día. **Plan:** [modelo de datos](../architecture/transcript-portal.md#data-model-planned), [tablas de medición](../architecture/call-measurement.md#data-model-additions), [campos de flujo](../../design/portal-ui-options.md#what-the-workflow-adds-to-the-data-model).
- **Alcance:** `packages/db/` (esquema Drizzle, migraciones, semilla, políticas RLS), scripts raíz `db:up`, `db:migrate`, `db:seed`, `db:reset`.
- **Tareas:**
  1. `db:up` levanta `postgres:17` en Podman en un puerto local; credenciales solo en `.env`.
  2. Esquema Drizzle para todas las tablas planeadas, incluidas `price_rates`, `cost_lines`, `tool_calls`, `call_scores`, `call_ratings`, `unanswered_questions` y los campos de seguimiento. Dinero en `numeric(12,6)`.
  3. Seguridad a nivel de fila en cada tabla por inquilino, fijada por transacción con `SET LOCAL app.tenant_id`.
  4. Semilla: inquilino Fumifaster, número de prueba, contexto v1 construido desde `fumifaster.ts`, tarifas de `docs/costs.md` y un segundo inquilino "Demo" para pruebas de aislamiento.
- **Terminado cuando:** `npm run db:reset` construye una base limpia; una prueba demuestra que el inquilino A no ve filas del inquilino B en ninguna tabla; `npm run verify` pasa.
- **Fuera de alcance:** que el agente y el portal usen la base de datos.

### M2 — El agente registra llamadas

#### I3 — Inquilino, contexto y registro durable de llamada

- **Meta:** el agente sabe a qué negocio llamaron y registra cada llamada una sola vez.
- **Depende de:** I1. **Puerta:** ninguna. **Est.:** 1 día. **Plan:** [multi-inquilino](../architecture/transcript-portal.md#multi-tenancy), [cambios en el agente](../architecture/transcript-portal.md#changes-needed-in-the-agent) 4–5.
- **Tareas:**
  1. Mover `buildInstructions` y el tipo de perfil a un paquete compartido para que el portal pueda previsualizar el mismo prompt después.
  2. En el webhook: leer el número marcado desde encabezados SIP, buscar en `phone_numbers`, cargar la versión publicada de contexto, insertar la fila `calls` y luego aceptar. Un número desconocido se rechaza y registra solo por ID.
  3. Reemplazar `CallRegistry` en memoria por la unicidad de `openai_call_id`.
- **Terminado cuando:** reproducir un fixture crea exactamente una fila `calls` con el inquilino y versión de contexto correctos; enviar el mismo webhook dos veces sigue dejando una fila; un número desconocido no crea ninguna; `npm run verify` pasa.
- **Fuera de alcance:** transcripciones.

#### I4 — Transcripción en vivo y fin de llamada

- **Meta:** cada línea del llamante y del agente llega en orden a Postgres y se avisa a los oyentes.
- **Depende de:** I3. **Puerta:** ninguna. **Est.:** 1–2 días. **Plan:** [saltos en tiempo real](../architecture/transcript-portal.md#answer-how-does-real-time-work-if-not-a-webhook), [cambios en el agente](../architecture/transcript-portal.md#changes-needed-in-the-agent) 1–3 y 6.
- **Tareas:**
  1. Mantener el socket sideband abierto durante toda la llamada; enviar el saludo por ahí.
  2. Activar la transcripción del llamante en los ajustes de aceptación.
  3. Guardar `transcript_lines` con `seq` por llamada y `pg_notify('call_events', {tenant_id, call_id, seq})`.
  4. Marcar la llamada terminada al cerrar; un recolector marca como `abandoned` las que lleven demasiado tiempo activas.
  5. Guardar `call_events` de aceptación, saludo, error y colgado, sin texto de payload.
- **Terminado cuando:** reproducir cada fixture produce líneas ordenadas y el estado final correcto; un `LISTEN` de prueba recibe una notificación por línea; los logs no contienen texto de transcripción; `npm run verify` pasa.

#### I5 — Captura de costos

- **Meta:** cada parte facturable de una llamada se convierte en una línea de costo.
- **Depende de:** I4. **Puerta:** ninguna. **Est.:** 1–1.5 días. **Plan:** [cómo se calcula un costo](../architecture/call-measurement.md#how-a-cost-is-calculated).
- **Tareas:**
  1. Desde cada `response.done` y evento de transcripción del llamante, guardar cantidades y calcular `cost_usd` con la tarifa vigente.
  2. Línea telefónica: línea estimada durante la llamada (duración × tarifa), marcada `estimated`.
  3. Mantener actualizados `calls.cost_total_usd` y `cost_basis`.
- **Terminado cuando:** para cada fixture, una prueba calcula el total esperado a mano con las cifras de uso y tarifas sembradas, y el total en base de datos coincide al centavo; `npm run verify` pasa.
- **Fuera de alcance:** precio real de Twilio (requiere H1 para confirmar el encabezado de ID de llamada); mostrar costos en UI.

**Fin de hito M2 — puerta H1.** El propietario corre el agente con el número real, hace una llamada de prueba, revisa las filas y aprueba un registro anonimizado de los eventos reales para los fixtures de I2 en M7. Luego el agente abre un pull request en el vault actualizando las líneas de estado del plan.

### M3 — Bandeja en vivo

#### I6 — Prueba técnica (spike) de TanStack Start

- **Meta:** demostrar la parte riesgosa del framework antes de construir pantallas.
- **Depende de:** I1. **Puerta:** D1. **Est.:** 1 día. **Plan:** [elección de framework](../architecture/transcript-portal.md#framework-choice).
- **Alcance:** `apps/portal/` (nuevo), configuración de Playwright.
- **Tareas:**
  1. Crear una app TanStack Start que corra como servidor Node.
  2. Better Auth con plugin de organizaciones y el método de acceso D1.
  3. Una ruta de servidor que transmita SSE desde Postgres `LISTEN`, con reconexión mediante `Last-Event-ID`.
- **Terminado cuando:** una prueba Playwright inicia sesión, abre el flujo, ejecuta `NOTIFY` y ve el evento en menos de 2 segundos; tras reiniciar el servidor el navegador reconecta y recibe el siguiente evento.
- **Regla de respaldo:** si no pasa tras 3 intentos, marcar I6 como `blocked`, documentar qué falló y proponer rehacer I6 con Next.js. No cambiar de framework sin el sí del propietario.

#### I7 — Estructura del portal e historial de llamadas

- **Meta:** un propietario autenticado ve únicamente las llamadas de su negocio.
- **Depende de:** I6. **Puerta:** D2. **Est.:** 1–2 días. **Plan:** [páginas](../architecture/transcript-portal.md#recommended-ui).
- **Tareas:**
  1. Mapear organizaciones de Better Auth a inquilinos; roles propietario y lector.
  2. Diseño: navegación (Llamadas, Seguimientos, Contexto, Equipo), selector de negocio, shadcn/ui.
  3. Lista `/calls` con TanStack Query y Table, filtros tipados en URL (estado, fecha, búsqueda).
  4. Cada lectura a base de datos corre dentro de una transacción con `app.tenant_id` asignado.
- **Terminado cuando:** Playwright: un usuario de Fumifaster ve llamadas sembradas de Fumifaster y ninguna de Demo, los filtros sobreviven recargas y la página funciona a 375 px de ancho.

#### I8 — Bandeja de llamadas en vivo (Opción A)

- **Meta:** observar la transcripción de una llamada aparecer en vivo.
- **Depende de:** I4, I7. **Puerta:** H1 recomendada. **Est.:** 1.5–2 días. **Plan:** [diseño elegido](../../design/portal-ui-options.md#chosen-layout).
- **Tareas:**
  1. Tres paneles: lista (En vivo / Hoy / Todas), transcripción y detalles. Diseño móvil lista → transcripción → panel de detalles.
  2. SSE por llamada con puesta al día tras el último `seq`; autodesplazamiento con "Ir a lo último".
  3. Líneas del llamante etiquetadas como "transcrito".
- **Terminado cuando:** Playwright con reproducción de fixture: dos sesiones de navegador ven las mismas líneas en ~1 segundo; recargar a mitad de llamada no pierde ni repite líneas; la vista móvil funciona a 375 px.

### M4 — Contexto y medición

#### I9 — Editor de contexto del negocio

- **Meta:** los propietarios cambian lo que sabe el agente sin tocar código.
- **Depende de:** I7 (e I3 en el lado del agente). **Puerta:** ninguna. **Est.:** 1.5–2 días. **Plan:** [editor de contexto](../architecture/transcript-portal.md#business-context-editor-improvement-loop).
- **Tareas:** secciones con TanStack Form y Zod; borrador, publicación y restauración como versión nueva; vista previa del prompt generada por `buildInstructions` compartido; tamaño en tokens; diff contra la versión publicada; registro de quién publicó y cuándo.
- **Terminado cuando:** Playwright publica nuevos horarios de sábado; una llamada de fixture iniciada después se acepta con instrucciones que los incluyen, mientras una llamada ya en curso conserva la versión previa.
- **Fuera de alcance:** el panel de brechas (I15).

#### I10 — Costo en vivo en la bandeja

- **Meta:** ver cuánto cuesta una llamada mientras ocurre.
- **Depende de:** I5, I8. **Puerta:** D3. **Est.:** 0.5–1 día. **Plan:** [quién ve qué](../architecture/call-measurement.md#who-sees-what).
- **Tareas:** total acumulado en encabezado y lista de llamadas; costo por turno del agente y línea del llamante; desglose de costos en detalles; visible solo para los roles permitidos por D3.
- **Terminado cuando:** Playwright: durante una reproducción de fixture el total sube tras cada turno del agente y coincide con la base de datos; un usuario de negocio bajo el valor predeterminado D3 no ve montos en dólares.

#### I11 — Trabajo de evaluación

- **Meta:** cada llamada terminada recibe calificación con razones.
- **Depende de:** I4. **Puerta:** D4 solo para el modelo real. **Est.:** 2 días. **Plan:** [evaluación](../architecture/call-measurement.md#scoring-at-the-end-of-a-call).
- **Tareas:**
  1. Cola de trabajos en Postgres (`pg-boss`); encolar trabajo cuando termina una llamada.
  2. Chequeos de código: velocidad de respuesta, errores de herramientas, patrón de precio inventado.
  3. Revisión por IA detrás de una interfaz con simulador para pruebas; rúbrica v1 en archivo versionado; salida validada con Zod.
  4. Combinar con pesos y topes de fallo grave; guardar `call_scores` con versión de rúbrica, modelo y costo de revisión; escribir también tema, resumen y `unanswered_questions`; notificar al portal.
- **Terminado cuando:** con el revisor simulado cada fixture obtiene la calificación esperada; un fixture con precio inventado queda topado a 40 y marcado; re-ejecutar un trabajo no duplica la calificación.

#### I12 — Calificación en la bandeja

- **Meta:** leer la calificación de una llamada y su motivo.
- **Depende de:** I8, I11. **Puerta:** ninguna. **Est.:** 1 día.
- **Tareas:** panel de calificación con criterios, banderas y enlaces de evidencia que desplazan a la línea exacta de la transcripción; calificación en la lista de llamadas; valoración De acuerdo / En desacuerdo con nota; minigráfica de costo por turno para admins.
- **Terminado cuando:** Playwright: la calificación aparece sin recargar al terminar el trabajo; hacer clic en evidencia resalta la línea correcta; la valoración se guarda.

### M5 — Operación y administración

#### I13 — Tablero de seguimientos (Opción B)

- **Meta:** atender devoluciones de llamada sin duplicar la bandeja.
- **Depende de:** I8 (I11 para el motivo). **Puerta:** ninguna. **Est.:** 1.5–2 días. **Plan:** [cómo se dividen A y B](../../design/portal-ui-options.md#how-a-and-b-split-the-work).
- **Tareas:** `/follow-ups` con Por devolver llamada, En proceso y Hecho esta semana; panel lateral con motivo, responsable, nota, llamadas previas del mismo número y "Abrir llamada →"; arrastrar y soltar más botones Iniciar/Hecho; lista móvil; "Enviar a seguimientos" en bandeja; el trabajo de evaluación puede marcar llamadas.
- **Terminado cuando:** Playwright: una llamada enviada desde la bandeja aparece en el tablero en otro navegador, pasa a Hecho y la bandeja refleja el nuevo estado; nada en el tablero muestra texto de transcripción.

#### I14 — Resumen de administración de plataforma

- **Meta:** ver cada negocio, su costo y su calidad.
- **Depende de:** I10. **Puerta:** ninguna. **Est.:** 2 días. **Plan:** [resumen admin](../architecture/transcript-portal.md#platform-admin-overview-you-only).
- **Tareas:** bandera de admin de plataforma en el usuario; rol de base de datos separado para lecturas entre inquilinos; tabla `/admin/tenants`; ver como admin con banner y bitácora de auditoría; agregar negocio (inquilino, número, primer contexto, invitación a propietario); `/admin/rates`; `/admin/health`.
- **Terminado cuando:** Playwright: un admin ve ambos negocios sembrados con costo y calificación; abrir uno registra auditoría; un propietario normal recibe "not found" en cada página `/admin`.

#### I15 — Panel de brechas

- **Meta:** convertir preguntas sin respuesta en mejor contexto.
- **Depende de:** I9, I11. **Puerta:** ninguna. **Est.:** 1 día.
- **Tareas:** preguntas sin respuesta agrupadas y contadas con enlace a llamadas; "Agregar a sección" precarga el editor; publicar marca la brecha como resuelta por esa versión.
- **Terminado cuando:** Playwright: una llamada de fixture con una pregunta sin respuesta aparece en el panel; agregar la respuesta y publicar la marca resuelta.

### M6 — Herramientas y privacidad

#### I16 — Marco y bitácora de llamadas a herramientas

- **Meta:** registrar y mostrar cualquier herramienta futura de la misma manera.
- **Depende de:** I8. **Puerta:** ninguna. **Est.:** 1–1.5 días. **Plan:** [llamadas a herramientas](../architecture/call-measurement.md#tool-calls).
- **Tareas:** registro de herramientas; activación por versión de contexto; filas `tool_calls` con argumentos enmascarados, estado, duración y costo; resultado devuelto a OpenAI; líneas de herramienta en transcripción. Entregar solo una herramienta de prueba inofensiva; herramientas reales de negocio esperan decisiones de fase 3.
- **Terminado cuando:** el fixture de herramienta muestra una línea en ejecución y luego finalizada en la bandeja en vivo; argumentos con número telefónico se guardan enmascarados; una herramienta apagada en la versión de contexto es rechazada.

#### I17 — Privacidad y retención

- **Meta:** dejar la plataforma lista para la aprobación de privacidad.
- **Depende de:** I12. **Puerta:** ninguna (H2 viene después). **Est.:** 1 día. **Plan:** [privacidad y seguridad](../architecture/transcript-portal.md#privacy-and-safety).
- **Tareas:** tarea nocturna borra transcripciones y argumentos de herramientas más antiguos que el periodo de retención (90 días por defecto); texto de aviso en el saludo dentro del editor de contexto; auditoría de vista admin activa; prueba que confirma que ningún texto de transcripción llega a los logs.
- **Terminado cuando:** una prueba con llamadas atrasadas borra solo datos expirados y conserva totales de costo y calificación; `npm run verify` pasa.

### M7 — Lote de pruebas (al final)

Agregado el 2026-12-02 ([por qué](#construir-primero-probar-al-final)). Estas iteraciones escriben las pruebas automatizadas de todo lo construido en M1–M6, usando la lista **Terminado cuando** de cada tarjeta como especificación. Si una prueba detecta un fallo pequeño se corrige en la misma iteración; de lo contrario el agente lo anota en el tablero y abre un pull request aparte.

#### I2 — Servidor OpenAI Realtime simulado y fixtures de eventos

- **Meta:** probar llamadas completas sin teléfono ni llave de OpenAI.
- **Depende de:** I17 (movido al lote de pruebas el 2026-12-02). **Puerta:** ninguna. **Est.:** 1 día.
- **Alcance:** `packages/fake-realtime/` (o `apps/agent/test/fake/`), archivos fixture, ajustes del agente para las URL base de OpenAI.
- **Tareas:**
  1. Servidor local que imita el endpoint accept y el WebSocket sideband, y reproduce un fixture: lista cronometrada de eventos (transcripción del llamante, transcripción del agente, `response.done` con `usage`, llamadas de función, cierre).
  2. Utilidad que envía un webhook `realtime.call.incoming` firmado correctamente (secreto ficticio) con encabezados SIP, incluido el número marcado.
  3. El agente lee variables opcionales `OPENAI_API_BASE` y `OPENAI_REALTIME_URL`; los valores por defecto siguen siendo las URL reales de OpenAI.
  4. Tres fixtures: llamada corta de preguntas y respuestas, llamada con herramienta y llamada colgada a mitad de respuesta. Verificar nombres y campos de eventos contra la documentación vigente de OpenAI Realtime y anotar la fecha en el README de fixtures.
- **Terminado cuando:** una prueba corre el agente contra el servidor simulado y una llamada completa de fixture llega a Postgres; `npm run verify` pasa. Si H1 produjo un registro aprobado, se incluye como fixture.
- **Fuera de alcance:** cambiar comportamiento del agente más allá de los dos ajustes de URL.

#### I18 — Pruebas de agente y trabajos

- **Meta:** cubrir el lado del agente con pruebas que corran sin teléfono ni llave de OpenAI.
- **Depende de:** I2. **Puerta:** ninguna. **Est.:** 2–3 días.
- **Tareas:** convertir las listas **Terminado cuando** de I3, I4, I5, I11, I16 e I17 en pruebas contra el servidor simulado y la base de datos de prueba, incluyendo: una fila por llamada y webhooks duplicados, líneas ordenadas y un `NOTIFY` por línea, cero texto de transcripción en logs, totales de costo al centavo, calificaciones con revisor simulado y tope por precio inventado, argumentos enmascarados y retención borrando solo texto expirado.
- **Terminado cuando:** cada verificación listada tiene una prueba que pasa; `npm run verify` pasa.

#### I19 — Pruebas de navegador del portal

- **Meta:** cubrir las pantallas del portal con pruebas Playwright (scripts que manejan un navegador real).
- **Depende de:** I2. **Puerta:** ninguna. **Est.:** 2–3 días.
- **Tareas:** configurar Playwright; convertir las listas **Terminado cuando** de I6, I7, I8, I9, I10, I12, I13, I14 e I15 en pruebas de navegador impulsadas por reproducción de fixtures, incluidas las pruebas a ancho móvil (375 px).
- **Terminado cuando:** cada verificación listada tiene una prueba que pasa; `npm run verify` las ejecuta; luego el ciclo se detiene en **H2**.

## Seguimiento de avance

I0 crea `docs/portal/PROGRESS.md` en el repositorio de código con este contenido. El agente lo actualiza en el pull request de cada iteración; tú editas la tabla de Puertas para liberar una puerta.

```markdown
# Call portal progress

Plan: ~/Projects/Documentation/SyncedProjects/voice-agent-platform/portal/iterations.md

## Gates

| ID | Status | Decision |
|---|---|---|
| D1 | use default | 2026-12-02: email magic link; dev prints the link to the server console |
| D2 | use default | 2026-12-02: English; all visible strings in one messages file per screen |
| D3 | use default | 2026-12-02: cost visible to platform admin only; businesses see minutes |
| D4 | use default | 2026-12-02: fake reviewer in tests, model set by config; owner picks the real model after 10–20 test calls |
| H1 | open | |
| H2 | open | |

## Iterations

| ID | Iteration | Status | PR | Updated | Notes |
|---|---|---|---|---|---|
| I0 | Workspace, verify command, tracker | in_review | | | |
| I1 | Postgres, schema, RLS | todo | | | |
| I3 | Tenant, context, call record | todo | | | |
| I4 | Live transcript and call end | todo | | | |
| I5 | Cost capture | todo | | | |
| I6 | TanStack Start spike | todo | | | |
| I7 | Portal shell and call history | todo | | | |
| I8 | Live calls inbox (A) | todo | | | |
| I9 | Business context editor | todo | | | |
| I10 | Live cost in the inbox | todo | | | |
| I11 | Scoring job | todo | | | |
| I12 | Score in the inbox | todo | | | |
| I13 | Follow-up board (B) | todo | | | |
| I14 | Platform admin overview | todo | | | |
| I15 | Gaps panel | todo | | | |
| I16 | Tool call framework and log | todo | | | |
| I17 | Privacy and retention | todo | | | |
| I2 | Fake OpenAI Realtime server (test batch) | todo | | | |
| I18 | Agent and job tests | todo | | | |
| I19 | Portal browser tests | todo | | | |
```

Estados: `todo`, `in_progress`, `in_review`, `blocked`, `done`. Una puerta queda despejada cuando su Estado es `cleared` o `use default`.

## Correspondencia con los pasos de construcción del plan

Esta tabla relaciona cada paso del [orden de construcción del plan](../architecture/transcript-portal.md#build-order) con su iteración, para poder usar cualquiera de las dos listas.

| Paso del plan | Iteración |
|---|---|
| 1 Workspaces | I0 |
| 2 Prueba técnica de framework | I6 |
| 3 Postgres, esquema, RLS | I1 |
| 4 Inquilino y contexto | I3 |
| 5 Transcripción | I4 |
| 6 Esqueleto del portal | I7 |
| 7 En vivo | I8 |
| 8 Editor de contexto | I9 |
| 9 Privacidad | I17 |
| 10–13 Costo, costo en vivo, evaluación, herramientas | I5, I10, I11 + I12, I16 |
| 14 Resumen admin | I14 |
| 15 Panel de brechas | I15 |
| 16 Tablero de seguimientos | I13 |
| Pruebas de todo lo anterior | I2, I18, I19 (M7, agregado el 2026-12-02) |

Total: alrededor de 24–32 días de trabajo de agente (suma de estimados por tarjeta, incluido el lote M7), más tu tiempo de revisión y las puertas.
