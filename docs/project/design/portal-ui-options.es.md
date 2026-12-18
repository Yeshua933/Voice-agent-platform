---
lang: es
translated_from: design/portal-ui-options.md
source_hash: e620bf78
index: false
status: plan
reviewed: 2026-12-02
---

# Portal de llamadas del agente de voz — Opciones de diseño de interfaz

**En una línea:** Opciones de diseño para el rastreador de llamadas multi-negocio, el flujo de trabajo que respaldan y la arquitectura elegida con costo, llamadas a herramientas y calificación.

**Arriba:** [Plan del portal de llamadas](../technical/architecture/transcript-portal.md). Esa nota cubre la arquitectura, el modelo de datos y el orden de construcción; esta cubre únicamente las pantallas. Cómo se miden costos, herramientas y calificación: [Costo de llamadas, herramientas y calificación](../technical/architecture/call-measurement.md).

**Diseño histórico.** Para el estado real implementado al 2026-12-17, consulta [funciones y verificación en producción](../technical/production-readiness.md). El estado y los ejemplos siguientes describen el plan original.

**Estado (2026-12-02):** **Diseño elegido: Opciones A + B, con D en teléfonos** ([ir directo](#diseño-elegido)). Nada construido aún en esta fecha. Son wireframes en ASCII, no diseños definitivos. Todos los nombres, cifras y costos son ilustrativos.

## Empezar por el flujo de trabajo, no por las pantallas

Vigilar una transcripción no es el trabajo principal. La pregunta real del dueño del negocio es: **"¿Algún cliente me necesitó y al agente le faltó información?"** Por eso un buen portal de llamadas es una **cola de trabajo** con vista en vivo encima, no solo un visor de registros.

```mermaid
flowchart LR
    A[Entra llamada] --> B[En vivo: el dueño puede verla]
    B --> C[Termina llamada]
    C --> D{¿Requiere persona?}
    D -- no --> E[Listo]
    D -- sí --> F[Tablero de seguimientos]
    F --> G[El dueño devuelve la llamada y marca listo]
    C --> H{¿El agente no supo responder?}
    H -- sí --> I[Lista de huecos]
    I --> J[El dueño agrega respuesta al contexto]
    J --> K[Publica nueva versión]
    K -. siguientes llamadas mejoran .-> A
```

Fuente editable: [transcript-portal-workflow.mmd](../technical/architecture/transcript-portal-workflow.mmd). Descripción: una llamada entra en vivo, termina y o bien se cierra, pasa al tablero de seguimientos para el dueño o agrega una pregunta sin respuesta a la lista de huecos que alimenta el editor de contexto del negocio.

De aquí salen dos ciclos:

1. **Ciclo de seguimiento:** llamadas que requieren atención humana → cola → el dueño actúa → listo.
2. **Ciclo de mejora:** preguntas que el agente no pudo contestar → lista de huecos → edición de contexto → mejor siguiente llamada.

### Quién lo utiliza

Esta tabla lista cada tipo de usuario y qué necesita primero.

| Usuario | Pregunta principal | Qué necesita primero |
|---|---|---|
| Dueño del negocio (tenant) | "¿A quién debo devolver la llamada? ¿En qué se equivocó el agente?" | Tablero de seguimientos, transcripción, editor de contexto, cómodo en celular |
| Equipo del negocio (solo lectura) | "¿Qué pasó en esa llamada?" | Lista de llamadas y transcripción en solo lectura |
| Administrador de plataforma (tú) | "¿Todos los negocios funcionan bien? ¿Cuánto cuesta?" | Vista general de todos los negocios, llamadas activas, minutos y errores |

### Qué agrega el flujo al modelo de datos

Estos campos se agregan al [modelo de datos del plan](../technical/architecture/transcript-portal.md#data-model-planned) al construir seguimientos y huecos de información.

| Campo | Propósito | Cómo se actualiza |
|---|---|---|
| `calls.follow_up` (`none`, `to_call_back`, `in_progress`, `done`) | Controla las columnas del tablero de seguimientos | Manualmente por el dueño primero; después por herramienta del agente (fase 3) |
| `calls.follow_up_note`, `calls.assigned_to` | Quién devuelve la llamada y qué decir | Dueño |
| `calls.summary`, `calls.topic` | Tema de una línea en listas y resumen breve en el detalle | Modelo de texto post-llamada |
| Tabla `unanswered_questions` | Lista de huecos de conocimiento | Herramienta del agente cuando no tiene respuesta o resumen post-llamada |

Las tablas de costos, llamadas a herramientas y calificación se definen en [Costo de llamadas, herramientas y calificación](../technical/architecture/call-measurement.md#data-model-additions).

## Opción A — Bandeja en vivo de tres paneles

Diseño clásico de bandejas de soporte (como Intercom o Front): lista de llamadas a la izquierda, transcripción al centro, detalles y seguimiento a la derecha. Las pestañas (En vivo / Seguimiento / Todas) la convierten en una cola de trabajo.

- **Fuerte en:** ver llamadas en vivo y atender seguimientos uno por uno sin cambiar de página.
- **Débil en:** ver todo el día de un vistazo; requiere pantalla ancha.

## Opción B — Tablero de seguimientos

Tablero Kanban (columnas de tarjetas, tipo Trello). Cada llamada es una tarjeta que avanza de *Por devolver* a *En progreso* y *Listo*. Al hacer clic se abre un panel con el resumen y la transcripción.

- **Fuerte en:** equipos que se reparten devoluciones de llamada y ver cuánto trabajo está abierto de un vistazo.
- **Débil en:** leer transcripciones largas en el panel lateral; se siente vacío con pocas llamadas al día.

## Opción C — Dashboard y tabla

Vista administrativa clásica: fila de totales del día, franja de llamadas en vivo y tabla filtrable (TanStack Table). Cada fila abre la página completa de la llamada.

- **Fuerte en:** dueños que revisan llamadas una o dos veces al día, métricas y exportación.
- **Débil en:** monitoreo en vivo continuo; requiere un clic adicional para leer la transcripción.

## Opción D — Primero en celular

Tres pantallas alternables en móvil: lista → transcripción → hoja inferior de detalles. Así colapsa la Opción A en pantallas angostas.

- **Fuerte en:** dueños que revisan llamadas entre servicios en campo (la mayoría).
- **Débil en:** editar el contexto completo del negocio, que conviene hacer en escritorio.

## Comparativa

| Necesidad | A Bandeja | B Tablero | C Dashboard | D Celular |
|---|---|---|---|---|
| Ver una llamada en vivo | Mejor | Débil | Débil | Buena |
| Trabajar la cola de seguimientos | Buena | Mejor | Buena | Buena |
| Leer una transcripción completa | Mejor | Débil | Buena | Buena |
| Ver el día de un vistazo | Débil | Buena | Mejor | Débil |
| Pocas llamadas al día (piloto) | Buena | Débil | Buena | Buena |
| Esfuerzo de construcción | Medio | Medio | Bajo | Viene con A |

## Diseño elegido

**Decisión (2026-12-02):** Construir **A (Bandeja de llamadas)** y **B (Tablero de seguimientos)** como dos pantallas con propósitos separados, usando **D** como diseño móvil para ambas. Los costos en USD son visibles únicamente para el administrador de plataforma ([decidido el 2026-12-02](../technical/architecture/call-measurement.md#who-sees-what)).

### Cómo se dividen el trabajo A y B

Regla: **A es para entender una llamada; B es para actuar sobre ella.** Cada dato tiene un solo dueño y la otra pantalla enlaza a él.

| Información o acción | Bandeja de llamadas (A) | Tablero de seguimientos (B) |
|---|---|---|
| Llamadas en vivo, transcripción y herramientas | **Dueña** | Enlace: "Abrir llamada →" |
| Desglose de calificación y costo | **Dueña** | Solo número de calificación en tarjeta |
| Enviar llamada a seguimientos | **Dueña** (un botón) | — |
| Estado de seguimiento, responsable y nota | Muestra solo estado con enlace "Abrir en seguimientos →" | **Dueña** |
| Por qué requiere devolución de llamada | — | **Dueña** (resumen + criterio señalado) |
| Llamadas anteriores del mismo número | — | **Dueña** |
| Mover avance (Iniciar / Listo) | — | **Dueña** |

Flujo entre ambas:

1. Termina una llamada. El proceso de calificación o el agente la marca, o presionas **Enviar a seguimientos** en A. Aparece en la columna **Por devolver** de B.
2. En B se asigna responsable, se agrega nota y se mueve a **En progreso**. Si necesitas detalle completo, **Abrir llamada →** la abre en A.
3. Tras devolver la llamada, presionas **Listo**. A refleja el estado completado sin duplicar trabajo.

## Pantallas de apoyo

Dos pantallas adicionales completan el flujo ([editor de contexto](../technical/architecture/transcript-portal.md#business-context-editor-improvement-loop) y [vista general de administrador](../technical/architecture/transcript-portal.md#platform-admin-overview-you-only)):

- **Editor de contexto del negocio (ciclo de mejora):** Secciones e historial de versiones a la izquierda, formulario con preguntas que el agente no supo responder al centro y vista previa exacta del prompt a la derecha.
- **Vista general de plataforma (solo dueño de plataforma):** Todos los negocios en una sola tabla con llamadas activas, minutos, costo del día y calificación promedio, además del catálogo de tarifas.

## Siguiente paso

La bandeja entra en los pasos 6–8 del plan, el tablero en el paso 16 y costos/calificación en los [pasos de medición](../technical/architecture/call-measurement.md#build-steps) 10–13. Los campos de [Qué agrega el flujo](#qué-agrega-el-flujo-al-modelo-de-datos) se integran en el esquema en el paso 3.
