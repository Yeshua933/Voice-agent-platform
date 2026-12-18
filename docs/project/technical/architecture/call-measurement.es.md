---
lang: es
translated_from: technical/architecture/call-measurement.md
source_hash: 8492ab8d
index: false
reviewed: 2026-12-02
---

# Costo por llamada, llamadas a herramientas y evaluación — plan

**En una línea:** Cómo el portal mostrará cuánto cuesta ejecutar cada parte de una llamada, cada herramienta que invoca el agente y una calificación de calidad calculada al finalizar la llamada.

**Arriba:** [Plan del portal de llamadas](transcript-portal.md). Esa nota controla la arquitectura, transmisión en vivo y orden de construcción; esta cubre cómo medir cada llamada. Las pantallas están en [Opciones de diseño de interfaz](../../design/portal-ui-options.md#chosen-layout).

**Diseño histórico.** Para la implementación al 2026-12-17, consulta [funcionalidades y verificación de producción](../production-readiness.md). El estado y los ejemplos siguientes describen el plan original.

**Estado (2026-12-02):** **Planeado.** Nada aquí está implementado todavía. El agente aún no tiene herramientas (fase 3 de la hoja de ruta) y no se ha realizado ninguna llamada, así que todas las cifras de costo de abajo son ejemplos, no mediciones.

## Qué significa "costo" aquí

El costo es **lo que paga la plataforma por atender la llamada**: uso de OpenAI, minutos de Twilio y evaluación posterior a la llamada. No es lo que el negocio cobra a sus clientes. Los precios de lista y estimaciones vigentes viven en `docs/costs.md` del repositorio de código (aprox. $0.07–0.16 por una llamada de 3 minutos, estimado).

### Partes de una llamada y origen de cada costo

Esta tabla enumera cada parte de una llamada, qué se cobra y la fuente del dato.

| Parte | Qué se cobra | Fuente del número | Cuándo se conoce |
|---|---|---|---|
| Cada turno del agente | Tokens de OpenAI Realtime: audio entrada, audio salida, texto entrada, texto salida, entrada en caché | `usage` en el evento `response.done` (el socket sideband ya recibe este evento) | Justo después de cada turno, para mostrar un total acumulado en vivo |
| Cada línea del llamante | Reconocimiento de voz para el audio del llamante | `usage` en el evento de transcripción del llamante | Justo después de cada línea del llamante |
| Cada llamada a herramienta | Cualquier servicio externo que use la herramienta (a menudo $0) | El propio código de la herramienta del agente | Justo cuando responde la herramienta |
| Línea telefónica | Cargo por minuto de Twilio por toda la llamada | **Estimado** por duración × tarifa durante la llamada; **real** del registro de llamada de Twilio al terminar | Estimado en vivo; real minutos u horas después |
| Después de la llamada | Uso del modelo de resumen y evaluación | `usage` en esa respuesta de la API | Cuando termina la evaluación |
| No por llamada | Renta mensual del número telefónico | Fijo | Se muestra en la vista mensual de administración, no por llamada |

Dos puntos clave al leer las cifras:

- **Los turnos posteriores cuestan más.** Cada turno del agente relee toda la conversación acumulada como entrada, en parte a la tarifa más baja en caché. Un turno al final de una llamada larga puede costar varias veces el primero. La vista por turno hace esto visible.
- **Cada línea de costo tiene una base:** `measured` (desde un evento de uso), `estimated` (tarifa × duración) o `actual` (de la factura o registro del proveedor). La interfaz muestra los montos estimados con "~".

### Cómo se calcula un costo

1. El agente guarda las **cantidades crudas** de cada evento (tokens por tipo, segundos, minutos). Nunca guarda únicamente un monto en dólares.
2. Una tabla `price_rates` conserva cada tarifa con la fecha en que entró en vigor, sembrada desde `docs/costs.md`. Ejemplos: `openai / gpt-realtime-2.1-mini / audio_input / $10 por 1M de tokens`, `twilio / us_local_inbound / $0.0034 por minuto`.
3. Costo = cantidad × tarifa vigente al momento de la llamada. La línea conserva el ID de la tarifa usada, de modo que un cambio futuro de precio nunca reescribe llamadas pasadas.
4. El dinero se almacena como `numeric(12,6)` (decimales exactos), nunca en punto flotante.

Por verificar al implementar: los nombres exactos de los campos `usage` en los eventos de OpenAI y si Twilio envía su ID de llamada (`X-Twilio-CallSid`) en los encabezados SIP que OpenAI reenvía. Sin ese ID, la línea de Twilio queda como estimada hasta empatarla por hora y número.

## Llamadas a herramientas

**Planeado para la fase 3 de la hoja de ruta.** El agente actual solo responde preguntas. Cuando lleguen las herramientas (por ejemplo `save_service_request`, `check_service_area`), cada invocación se registrará y mostrará en la transcripción justo donde ocurrió.

Pasos de una llamada a herramienta:

1. OpenAI envía una llamada de función por el socket sideband: nombre de herramienta y argumentos.
2. El agente crea un registro en `tool_calls` (`running`) y notifica al portal.
3. El agente ejecuta la herramienta y actualiza la fila: `ok` o `error`, duración, un resumen breve y cualquier costo externo.
4. El agente devuelve el resultado a OpenAI, que continúa la conversación.

La transcripción muestra una línea compacta entre las burbujas, por ejemplo `⚙ check_service_area(zona: "Tulum") → sin cobertura · 120 ms`. Los argumentos se guardan con datos personales enmascarados (nombres, teléfonos, direcciones), porque suelen repetir lo que dijo el llamante.

Cada versión de contexto lista qué herramientas están activas para ese negocio, así el registro muestra qué tenía permitido hacer el agente en cada llamada.

## Evaluación al final de una llamada

Cuando la llamada termina, un trabajo en segundo plano le asigna una calificación de 0 a 100. Nunca corre durante la llamada, así que no puede frenar al agente.

```mermaid
flowchart LR
    A[Termina la llamada] --> B[Trabajo en cola en Postgres]
    B --> C[Chequeos automáticos<br/>código, sin costo de IA]
    B --> D[Revisión por IA<br/>modelo de texto + rúbrica]
    C --> E[Combinar en calificación 0–100<br/>aplicar topes de fallo grave]
    D --> E
    E --> F[Guardar calificación y costo de revisión]
    F --> G[El portal actualiza la llamada]
    G -. el propietario puede coincidir o discrepar .-> H[Calificación humana]
```

Fuente editable: [call-scoring-flow.mmd](call-scoring-flow.mmd). Texto alternativo: al terminar una llamada, un trabajo en cola corre chequeos de código y una revisión por IA, los combina en una calificación de 0–100, la guarda y actualiza el portal, donde el propietario puede añadir su propia calificación. Todo planeado.

### Qué mide la calificación

Esta tabla enumera cada parte de la calificación, cómo se evalúa y su peso propuesto.

| Criterio | Cómo se evalúa | Peso |
|---|---|---|
| Precisión | Revisión por IA: cada dato dicho por el agente coincide con la versión de contexto usada | 30 |
| Cumplimiento de reglas | Revisión por IA más chequeos de código: sin precios inventados, sin pedir datos personales (regla actual), sin promesas de citas | 25 |
| Resolvió la necesidad del llamante | Revisión por IA: respondió o dirigió correctamente al contacto del negocio | 20 |
| Claridad y tono | Revisión por IA: breve, cortés, una pregunta a la vez, en español | 10 |
| Velocidad | Código: tiempo desde que el llamante deja de hablar hasta que el agente empieza a responder, con marcas de tiempo del socket | 10 |
| Uso de herramientas | Código: errores y reintentos de herramientas (cuenta cuando existan herramientas; mientras tanto su peso pasa a Precisión) | 5 |

**Topes de fallo grave:** algunos errores limitan la calificación sin importar lo bien que salió el resto. Un precio inventado o una cita prometida fija el tope en 40 y levanta una bandera roja en la llamada.

Cada criterio de revisión por IA almacena una nota de 1–5, una razón en una frase y los números de línea de la transcripción en los que se basa, de modo que un clic salta directo a la evidencia.

### Cómo mantener confiable la calificación

- **Rúbrica versionada:** los criterios y el prompt se guardan con número de versión. Cada calificación registra versión de rúbrica y modelo usado. Cambiar la rúbrica nunca altera en silencio calificaciones previas; las llamadas antiguas pueden recalificarse a propósito.
- **Calificación humana:** el propietario puede marcar una llamada con 👍/👎 y una nota. Comparar esto con la nota de IA revela si la rúbrica necesita ajustes.
- **Las brechas alimentan al editor de contexto:** las preguntas que la revisión detecta sin respuesta van a la lista de brechas en el [flujo de trabajo](../../design/portal-ui-options.md#start-from-the-workflow-not-the-screens).
- **El costo de evaluación forma parte del costo de la llamada**, mostrado en su propia línea.
- **Privacidad:** la revisión envía el texto de la transcripción al proveedor del modelo, por lo que el aviso de privacidad debe cubrirlo. Enviar únicamente la transcripción y la versión de contexto, nunca el número del llamante.

La cola de trabajos corre sobre Postgres (por ejemplo la librería `pg-boss`), sin necesitar Redis ni servicios extra. El mismo trabajo puede escribir el tema de una línea y un resumen corto para la lista de llamadas.

## Ampliaciones al modelo de datos

Estas tablas extienden el [modelo de datos del portal](transcript-portal.md#data-model-planned). Todas tienen `tenant_id` y la misma seguridad a nivel de fila.

```mermaid
erDiagram
    calls ||--o{ cost_lines : "costs"
    calls ||--o{ tool_calls : "makes"
    calls ||--o{ call_scores : "scored by"
    calls ||--o{ call_ratings : "rated by"
    price_rates ||--o{ cost_lines : "priced with"
    calls { uuid id uuid tenant_id numeric cost_total_usd text cost_basis }
    cost_lines { uuid id uuid call_id int seq text part text provider jsonb quantities uuid rate_id numeric cost_usd text basis timestamptz at }
    price_rates { uuid id text provider text sku text unit numeric usd_per_unit date effective_from date effective_to text source_url }
    tool_calls { uuid id uuid call_id int seq text name jsonb arguments_masked text status int duration_ms text result_summary numeric cost_usd }
    call_scores { uuid id uuid call_id int overall jsonb criteria jsonb flags text rubric_version text model numeric review_cost_usd timestamptz at }
    call_ratings { uuid call_id uuid user_id bool thumbs_up text note timestamptz at }
```

Fuente editable: [call-measurement-erd.mmd](call-measurement-erd.mmd).

- `cost_lines.part` es `turn`, `caller_transcription`, `tool`, `phone`, `summary` o `scoring`. `seq` coloca los costos de turno y herramienta junto a la línea correspondiente de la transcripción.
- `calls.cost_total_usd` es un total acumulado que se actualiza con cada línea nueva, para que la lista de llamadas no tenga que sumar líneas en cada carga.
- `price_rates` se comparte entre inquilinos y solo el administrador de plataforma puede editarla.

## Quién ve qué

Esta tabla muestra quién puede ver cada medición, según lo decidido el 2026-12-02.

| Dato | Propietario del negocio | Lector del negocio | Administrador de plataforma |
|---|---|---|---|
| Calificación y criterios | Sí | Sí | Sí |
| Llamadas a herramientas | Sí | Sí | Sí |
| Costo por turno y por llamada | No | No | Sí |
| Minutos consumidos | Sí | No | Sí |

Los costos definen tu margen, así que por defecto solo tú los ves. Un negocio ve minutos, que es lo que le cobraría un plan por minutos.

## Pasos de construcción

Estos extienden el [orden de construcción del portal](transcript-portal.md#build-order). Los estimados son aproximaciones.

| # | Paso | Terminado cuando | Est. |
|---|---|---|---|
| 10 | `price_rates` sembrada desde `docs/costs.md`; el agente escribe `cost_lines` desde eventos de uso; estimado de Twilio durante la llamada, real después | El total de una llamada de prueba coincide con la página de uso de OpenAI dentro de unos centavos | 1–2 días |
| 11 | Costo mostrado en vivo: total acumulado en el encabezado de la llamada, costo por turno bajo las líneas del agente (solo admin) | Al observar una llamada en vivo, el total sube tras cada turno del agente | 0.5–1 día |
| 12 | Trabajo de evaluación: cola, chequeos de código, revisión por IA con rúbrica v1, combinar, guardar, notificar | Cada llamada de prueba terminada recibe calificación con razones; un precio inventado sembrado la limita a 40 | 2 días |
| 13 | Bitácora de llamadas a herramientas y etiquetas en transcripción (con la primera herramienta de fase 3) | Una llamada a herramienta aparece en la transcripción en vivo con estado y duración | 1 día |

## Decisiones abiertas

- **¿Los negocios ven el costo?** Decidido el 2026-12-02: no, solo admin; los negocios ven minutos.
- **¿Qué modelo revisa las llamadas?** Decidido el 2026-12-02: construido con revisor simulado para pruebas y modelo configurable. El propietario elige el modelo real, un modelo de texto de bajo costo en la cuenta existente de OpenAI, probando la rúbrica v1 en las primeras 10–20 llamadas de prueba frente a sus propias calificaciones.
- **Pesos de calificación:** los pesos anteriores son un punto de partida; ajustar después de compararlos con calificaciones humanas.
