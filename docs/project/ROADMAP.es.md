---
lang: es
translated_from: ROADMAP.md
source_hash: e540779e
index: false
---

# Fases de implementación del agente de voz

**En una línea:** Entregar primero una llamada funcional, después conocimiento del negocio, acciones de prospectos, validación en vivo y solo entonces un segundo cliente.

**Arriba:** [Mapa del proyecto](README.md).

**Estado (2026-12-17)** — La conectividad en sandbox pasó el 3 de diciembre. El descubrimiento aún necesita aprobación del dueño y el conocimiento del negocio espera la [evaluación de 20 llamadas](operations/pilots/fumifaster/testing.md). Las capacidades ya desplegadas se registran en [preparación para producción](technical/production-readiness.md).

## Compuertas por fase

Cada fase tiene un criterio de salida observable. El trabajo puede detenerse en cualquier compuerta sin comprometer alcance futuro.

| Fase | Trabajo | Criterio de salida |
|---|---|---|
| 0 Descubrimiento | Contexto público del negocio; confirmar puntos pendientes | El dueño aprueba el contexto básico de demostración |
| 1 Conectividad | Número Twilio, SIP de OpenAI, webhook firmado, saludo | Una llamada en español funciona en un número sandbox |
| 2 Conocimiento del negocio | Perfil estático, restricciones conversacionales, evaluación | Las respuestas coinciden con hechos conocidos; sin precios inventados |
| 3 Acciones de negocio | Solicitudes de servicio, llamadas a funciones validadas, persistencia, correo | Un prospecto sintético se guarda y se entrega exactamente una vez |
| 4 Piloto en vivo | Desvío condicional, monitoreo, retroalimentación y reversión | El dueño aprueba seguridad y valor de negocio |
| 5 Automatización | Agenda, WhatsApp e integraciones solo si se justifican | Cada flujo se verifica de forma independiente |
| 6 Segundo cliente | Enrutamiento por número, datos por tenant, medición, onboarding | Se agrega un segundo negocio sin cambios al código base |

## Disciplina de iteración

Comienza con un corte vertical por pull request. Mantén al día el historial de cambios del código y actualiza la nota dueña en el Vault tras la revisión. Prefiere por ahora un backend pequeño y un perfil de negocio estático; agrega persistencia solo cuando la primera acción de negocio la necesite. Mide minutos de llamada, consumo de tokens del modelo, latencia de respuesta, respuestas correctas y conversión de prospectos antes de fijar un precio comercial. No se requiere calendario, punto de venta (POS), dashboard, facturación ni grabación de audio para la demo inicial.

Antes de salir a producción, verifica el manejo de fallos, la privacidad, los límites de gasto y la aprobación del dueño. Consulta las [pruebas del piloto](operations/pilots/fumifaster/testing.md).
