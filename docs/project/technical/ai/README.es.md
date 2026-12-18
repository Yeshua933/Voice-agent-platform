---
lang: es
translated_from: technical/ai/README.md
source_hash: 809b2699
index: false
---

# Opciones de modelos y proveedores de voz con IA

**En una línea:** Empezar con integración directa a OpenAI Realtime SIP; evaluar otras pilas de voz según calidad de español mexicano, exactitud, latencia y costo real.

**Arriba:** [Referencia técnica](../README.md) · [Mapa del proyecto](../../README.md).

**Estado (2026-12-01):** Lista corta propuesta, sin pruebas comparativas todavía.

## Opciones de proveedores

La tabla distingue modelos integrados de plataformas administradas de orquestación. No se asume que ningún proveedor sea el mejor sin probarlo.

| Opción | Arquitectura | Compromiso / Trade-off |
|---|---|---|
| [OpenAI Realtime](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) | Voz a voz con herramientas y SIP | Línea base; control directo, backend propio |
| [Gemini Live](https://ai.google.dev/gemini-api/docs/live) | API multimodal en tiempo real | Evaluar puente de telefonía y calidad en español |
| [Amazon Nova Sonic](https://aws.amazon.com/nova/) | Voz a voz a través de Bedrock | Evaluar integración con AWS y requisitos de telefonía |
| [Vapi](https://vapi.ai/) | Orquestación administrada de agentes de voz | Integraciones más rápidas, comisiones de plataforma |
| [Retell](https://www.retellai.com/) | Agente telefónico administrado | Comparar transferencias, analítica y costo total |
| [ElevenLabs Agents](https://elevenlabs.io/agents) | Voz conversacional administrada | Comparar calidad de idioma, herramientas y precios |
| Deepgram + modelo de texto + síntesis de voz | Cadena de reconocimiento de voz, razonamiento y texto a voz | Mayor control por componente, mayor complejidad de integración y latencia |

## Modelo del piloto y evaluación comparativa

Configuración predeterminada: `gpt-realtime-2.1-mini`; la selección de modelo permanece en la configuración de entorno. Comparar frente a `gpt-realtime-2.1` usando guiones sintéticos idénticos en español; incluir acentos, interrupciones, ruido de fondo, precios desconocidos e instrucciones adversarias. Medir latencia de respuesta, precisión factual, promesas falsas, tasa de resolución y costo. Las tarifas del proveedor y la disponibilidad regional deben verificarse antes de cambiar.

El perfil del negocio se inyecta en las instrucciones de sesión, no en entrenamiento del modelo. Cotizaciones dinámicas o creación de prospectos en el futuro usarán llamadas a herramientas cuya ejecución validada permanece en nuestro backend.

Fuentes para la línea base: [referencia de modelo OpenAI](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) y [precios](https://developers.openai.com/api/docs/pricing), consultados el 2026-12-01. Los enlaces de proveedores alternativos son puntos de entrada para evaluación, no cotizaciones verificadas.
