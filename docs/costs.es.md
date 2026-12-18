---
lang: es
translated_from: costs.md
source_hash: 3fcff76d
index: false
reviewed: 2026-12-04
---

# Costos del agente de voz

Parte de la [configuración local de pruebas telefónicas](local-test-setup.md). Esta nota registra cuánto cuesta operar el agente de voz de Fumifaster: números telefónicos, minutos de llamadas en Twilio y consumo de OpenAI Realtime.

**Estado (2026-12-03):** Cuenta de Twilio **actualizada a plan de pago** con $20 prepagados; número de EE. UU. `+1 689 588 1826` en $1.15/mes; proyecto de OpenAI `voice-agent-platform`. La primera llamada real (54 s) costó alrededor de **$0.034**: OpenAI $0.022, **confirmado** contra la página de consumo de OpenAI, y Twilio unos $0.0125, **estimado**. El 2026-12-04 el registro de llamadas de Twilio mostró **$0.004** para el tramo SIP hacia OpenAI, coincidiendo con el estimado, pero **$0.00** para el tramo entrante, donde el estimado es $0.0085. Ver [Primera llamada: estimado contra factura](#primera-llamada-estimado-contra-factura).

## Costos operativos por concepto

Esta tabla lista cada concepto de pago, su precio de lista y su fuente.

| Concepto | Precio (USD) | Base | Estado |
|---|---|---|---|
| Número local de EE. UU. en Twilio (`+1 689 588 1826`) | $1.15 / mes (lada sin costo $2.15) | [Precios de voz Twilio EE. UU.](https://www.twilio.com/voice/pricing/us) | Activo desde el 2026-12-02 |
| Minutos de llamada Twilio, ruta TwiML Bin (en uso) | $0.0125 / min: recibir en número local $0.0085 / min más el tramo `<Dial><Sip>` a OpenAI $0.0040 / min (interfaz SIP). Cada tramo se cobra por minuto iniciado. | [Precios de voz Twilio EE. UU.](https://www.twilio.com/en-us/voice/pricing/us), verificado el 2026-12-03 | En lista; aún sin empatar con un cargo de Twilio |
| Minutos entrantes Twilio, Elastic SIP trunk (no en uso) | $0.0034 / min | [Precios SIP Twilio EE. UU.](https://www.twilio.com/en-us/sip-trunking/pricing/us) | En lista |
| Número local de México en Twilio | $6.25 / mes en lista (móvil, p. ej. 55, $15; 800 $30); no había números 998 ni 984 disponibles el 2026-12-02 | [Precios de voz Twilio México](https://www.twilio.com/voice/pricing/mx); requiere paquete regulatorio (domicilio + identificación) y cuenta actualizada | En lista |
| Minutos entrantes México en Twilio | $0.0100 / min (tarifa Programmable Voice; tarifa SIP trunk sin confirmar) | [Precios de voz Twilio México](https://www.twilio.com/voice/pricing/mx) | En lista |
| Complemento de llamadas de emergencia Twilio | $0.75 / mes por número | Páginas de precios de Twilio | Opcional |
| Audio OpenAI `gpt-realtime-2.1-mini` | $10 / 1M tokens de entrada, $20 / 1M tokens de salida (texto $0.60 / $2.40); entrada en caché: audio $0.30, texto $0.06 por 1M (verificado el 2026-12-03) | [Página del modelo OpenAI](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) | En lista |
| Transcripción del llamante OpenAI, `gpt-realtime-whisper` (predeterminado desde el 2026-12-03) | $0.017 / min de audio del llamante, cobrado por duración | [Página del modelo OpenAI](https://developers.openai.com/api/docs/models/gpt-realtime-whisper), verificado el 2026-12-03 | En lista |
| Transcripción del llamante OpenAI, `gpt-4o-mini-transcribe` (marcado **Obsoleto** por OpenAI) | $1.25 / 1M tokens de audio entrada, $5 / 1M tokens salida (≈ $0.003 / min) | [Página del modelo OpenAI](https://developers.openai.com/api/docs/models/gpt-4o-mini-transcribe), verificado el 2026-12-03 | En lista; no se usa por defecto |
| Audio OpenAI, por minuto de llamada | alrededor de $0.02–0.05 / min | **Estimado**: asume ~600 tokens de audio entrada y ~1,200 salida por minuto, más relectura de instrucciones en cada turno | Estimado |
| Tailscale Funnel (URL pública de pruebas) | $0 | Incluido en el plan personal | Gratis; activo desde el 2026-12-02 |
| LastPass | $0 adicional | Cuenta existente | Gratis |

## Ejemplo: una llamada de prueba de 3 minutos

Estimación aproximada, no una factura medida.

- Minutos Twilio: 3 × $0.0125 ≈ $0.04 (ruta TwiML Bin: ambos tramos)
- Audio OpenAI: 3 × $0.02–0.05 ≈ $0.06–0.15 (la primera llamada midió ~$0.02 por 54 s, con respuestas breves)
- Transcripción del llamante: hasta 3 × $0.017 ≈ $0.05 (menos en la práctica: solo se transcribe la voz del llamante; la primera llamada transcribió 9 s por $0.0026)
- **Total:** alrededor de $0.10–0.24 por llamada, más la renta mensual del número.

## Primera llamada: estimado contra factura

La primera llamada real ocurrió el 2026-12-03 (54 s, 3 respuestas del agente, 2 preguntas del llamante). Las líneas de costo del portal se compararon esa misma noche contra la página **Usage → Spend categories** de OpenAI del proyecto `voice-agent-platform`, que mostró únicamente esta llamada (1 solicitud).

Esta tabla compara la cifra del portal con la del proveedor para cada componente.

| Parte | Portal (líneas de costo) | Proveedor | Coincidencia |
|---|---|---|---|
| Tokens, todas las categorías realtime | 2,148 | 2,148 | Exacta |
| Salida de audio realtime | $0.0170 | $0.017 | Sí |
| Transcripción del llamante (`gpt-realtime-whisper`) | $0.0026 | $0.003 | Sí, por redondeo |
| Salida de texto realtime | $0.0010 | $0.001 | Sí |
| Entrada de audio realtime | $0.0009 | $0.001 | Sí, por redondeo |
| Entrada de texto y entrada en caché | $0.0003 | $0 | Sí, por redondeo |
| **Total OpenAI** | **$0.0217** | **$0.02** (mostrado redondeado) | **Confirmado** |
| Tramo SIP Twilio a OpenAI (`CA318b…8f24`, 50 s) | $0.0040 | $0.004 | **Confirmado** |
| Tramo entrante Twilio a `+1 689 588 1826` (`CA2e02…cc91`, 53 s) | $0.0085 | $0.00 | **Abierto**: menor al estimado |
| **Total Twilio** | **$0.0125** | **$0.004** mostrado hasta ahora | Parcialmente confirmado |

Qué cambió: el estimado telefónico usaba la tarifa de Elastic SIP trunk ($0.0034 / min), pero las llamadas entran mediante un TwiML Bin que Twilio factura como dos tramos. Desde el 2026-12-03 el agente calcula una línea telefónica por tramo (`PHONE_RATE_SKU`, separado por comas), y la primera llamada se recalculó para reflejarlo. El lado de Twilio permanece como estimado hasta que aparezca precio en **Monitor → Logs → Calls** de Twilio (tanto la llamada entrante como su llamada hija SIP).

Revisión de Twilio (2026-12-04, **Monitor → Logs → Calls**, detalle de llamada): la llamada hija SIP muestra Costo $0.004, igual al precio de lista de un minuto iniciado. La llamada padre entrante muestra Costo $0.00 y el saldo sigue en $20.00. Twilio puede reflejar el cargo después o no cobrarlo; aún no se confirma. El portal mantiene el estimado de $0.0085 hasta que una llamada posterior o la página de facturación lo aclare, pecando por exceso.

## Bitácora de gasto

Agrega una fila cada vez que se gaste dinero real o cambie un plan.

| Fecha | Concepto | Monto | Notas |
|---|---|---|---|
| 2026-12-02 | Inicio de prueba Twilio | $0 | Crédito de prueba |
| 2026-12-02 | Actualización de cuenta Twilio | $20 prepagados | Perfil individual de cumplimiento; recarga automática sin confirmar |
| 2026-12-02 | Número de EE. UU. `+1 689 588 1826` | $1.15 / mes | Orlando (689) |
| 2026-12-02 | Creación de llave API de OpenAI | $0 | La llave vence el 2027-01-01 |
| 2026-12-02 | Configuración de webhook OpenAI + Tailscale Funnel | $0 | Sin llamadas aún |
| 2026-12-03 | Primera llamada real de prueba (54 s) | ≈ $0.026–0.034 | OpenAI $0.022 confirmado; tramo SIP Twilio $0.004 confirmado; tramo entrante muestra $0.00 (estimado $0.0085) |

## Preguntas abiertas

- México: el plan es desviar llamadas desde el número 998 de Fumifaster (ver [local-test-setup.md](local-test-setup.md#mexico-number-plan-paused)); en pausa.
- Por qué el tramo entrante de la primera llamada muestra $0.00 en el registro de Twilio (estimado $0.0085). Volver a revisarlo y revisar la siguiente llamada en la página de uso de Twilio; si los minutos entrantes realmente son gratis en esta ruta, quitar `twilio/us_local_inbound_voice` de `PHONE_RATE_SKU`.
- Confirmar la tarifa entrante de México sobre Elastic SIP Trunking (la cifra de $0.0100/min corresponde a Programmable Voice).
- Reemplazar el estimado por minuto de OpenAI por un promedio tras 10–20 llamadas de prueba; la primera llamada es demasiado corta para generalizar.

## Cómo registra costos el agente

Desde la iteración I5 del portal de llamadas, el agente guarda el costo de cada llamada en Postgres (`cost_lines`, valuado con la tabla `price_rates`, sembrada desde esta página). Los turnos del agente y la transcripción del llamante se **miden** con los eventos de uso de OpenAI; la línea telefónica es un **estimado**: minutos iniciados × cada tarifa en `PHONE_RATE_SKU`, una línea de costo por tramo facturado. El predeterminado, `twilio/us_local_inbound_voice,twilio/us_sip_interface_outbound`, corresponde a la ruta TwiML Bin; usa `twilio/us_local_inbound_sip` para Elastic SIP trunk. Permanece como estimado hasta empatar con el cargo real de Twilio. Cuando cambie un precio en esta página, añade una nueva fila en `price_rates` con su fecha de entrada en vigor; nunca edites una fila anterior.
