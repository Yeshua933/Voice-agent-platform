---
lang: es
translated_from: technical/README.md
source_hash: 65a6089b
index: false
---

# Referencia técnica

**En una línea:** Concentrar la arquitectura de ingeniería vigente, manuales de despliegue, evaluaciones de proveedores de IA, estado de preparación para producción y planes históricos de diseño.

**Arriba:** [Mapa del proyecto](../README.md).

**Estado (2026-12-17):** La pila de producción corre en AWS Lightsail (`voice.whitetower.app`, 4 GB RAM). El código fuente, las migraciones y el `CHANGELOG.md` de lanzamientos viven en `Yeshua933/Voice-agent-platform`. Revisar antes del 2027-02-15.

## Empieza aquí

Usa esta tabla para abrir el documento técnico vigente de cada subsistema.

| Necesito… | Empieza aquí |
|---|---|
| Comparar funcionalidades entregadas, pruebas automatizadas y verificaciones pendientes de producción | [Preparación para producción](production-readiness.md) |
| Entender Twilio, OpenAI Realtime SIP, Postgres y la topología del backend | [Resumen de infraestructura](infrastructure/README.md) |
| Desplegar, actualizar o revisar Lightsail, Caddy, CrowdSec y respaldos | [Plan de despliegue](infrastructure/deploy-plan.md) · [Diagrama de despliegue](infrastructure/deploy-plan.mmd) |
| Comparar modelos de voz con IA y proveedores administrados de voz | [Opciones de IA](ai/README.md) |
| Revisar el modelo de datos, flujos y arquitectura de evaluación del portal de llamadas | [Portal de transcripciones](architecture/transcript-portal.md) · [Medición y evaluación de llamadas](architecture/call-measurement.md) |
| Revisar el asistente IA con contexto de pantalla y el núcleo reutilizable `@vap/agent-ui` | [Arquitectura del asistente agent-first](architecture/agent-first-assistant.md) · [Estándar de apps agent-first](../../../Templates/Agent-First%20App%20Standard.md) |
| Consultar el orden histórico de construcción y planes originales de iteraciones | [Iteraciones del portal (historia)](history/portal-iterations.md) |

## Qué pertenece aquí

- **En `technical/`:** Arquitectura vigente del sistema, manuales de infraestructura y despliegue, evaluaciones de IA, verificación de preparación para producción y planes de ingeniería históricos claramente etiquetados (`technical/history/`).
- **No va aquí:** Precios del negocio ([Finanzas](../financials/README.md)), guías de incorporación de clientes ([Operaciones](../operations/README.md)), identidad visual ([Diseño](../design/README.md)), ni código fuente o secretos (el código vive en `Yeshua933/Voice-agent-platform`; los secretos permanecen en 1Password y el `.env` del servidor).
