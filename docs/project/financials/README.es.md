---
lang: es
translated_from: financials/README.md
source_hash: 67dad56b
index: false
reviewed: 2026-12-15
---

# Costos del piloto del agente de voz y economía unitaria

**En una línea:** Un cliente mexicano cuesta alrededor de MXN 1.28 por minuto de llamada más MXN 125 por su número y una parte del servidor, de modo que los planes de referencia Básico y Profesional son rentables cuando el hospedaje es compartido, pero apenas cubren costos en un servidor dedicado.

**Arriba:** [Mapa del proyecto](../README.md).

**Estado (2026-12-16):** Precios de competidores y operadores agregados el 2026-12-16. Recalculado con precios de lista verificados el 2026-12-15 y una llamada medida. Los precios de los planes son **referencias provisionales** en el código (puerta G1, "no están a la venta"), no ofertas. El hospedaje es una suposición hasta completar el dimensionamiento en Lightsail. La moneda es USD salvo que se indique MXN; tipo de cambio 1 USD = MXN 19.93 (tasa media de mercado XE, 2026-12-16 02:25 UTC).

## Precios detrás del modelo

Esta tabla enumera cada insumo de costo y su fuente.

| Concepto | Tarifa | Fuente |
|---|---:|---|
| Número local de México en Twilio | $6.25/mes | [Voz Twilio México](https://www.twilio.com/en-us/voice/pricing/mx), "vigente a diciembre de 2026" |
| Número móvil de México en Twilio (por ejemplo 55) | $15.00/mes | Misma fuente |
| Recibir una llamada en un número mexicano (ruta TwiML Bin, usada hoy) | $0.0100/min + $0.0040/min tramo SIP a OpenAI = **$0.0140/min** | Misma fuente |
| Recibir una llamada mediante Elastic SIP trunk (más barato, no configurado) | **$0.0060/min** | [SIP trunking Twilio México](https://www.twilio.com/en-us/sip-trunking/pricing/mx), octubre de 2026 |
| OpenAI `gpt-realtime-2.1-mini` | Audio $10 entrada / $20 salida por 1M de tokens; audio en caché de entrada $0.30 | [Página del modelo OpenAI](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini), verificado el 2026-12-15 |
| Transcripción del llamante `gpt-realtime-whisper` | $0.017/min de voz del llamante | [Página del modelo OpenAI](https://developers.openai.com/api/docs/models/gpt-realtime-whisper), verificado el 2026-12-15 |
| OpenAI por minuto de llamada, **medido** | alrededor de $0.025/min | Primera llamada, 54 s, $0.0217 confirmados en la página de uso de OpenAI (repo de código `docs/costs.md`) |
| OpenAI por minuto de llamada, **planeación** | $0.05/min | Estimación: llamadas más largas releen las instrucciones en cada turno; reemplazar tras 10–20 llamadas |
| Servidor Lightsail, 2 GB (agente, portal, worker, Postgres) | $12/mes | [Precios de Lightsail](https://aws.amazon.com/lightsail/pricing/), con IPv4 pública; tamaño sin decidir |
| Stripe México, tarjeta nacional | 3.6% + MXN 3 por cobro, más 16% de IVA sobre la comisión | [Precios de Stripe México](https://stripe.com/en-mx/pricing) |
| IVA en precios de planes | 16%, incluido en el precio mostrado | Los planes se guardan con "impuesto incluido" en el código |

Tarifa de planeación por minuto de llamada: $0.014 + $0.05 = **$0.064 (MXN 1.28)** en la ruta actual, o $0.056 (MXN 1.12) en un SIP trunk. Con la tarifa de IA medida es $0.039 (MXN 0.78).

## Costo del piloto de Fumifaster

Cinco llamadas al día de tres minutos durante 30 días son 450 minutos. En el plan gratuito Piloto la plataforma absorbe todo el costo.

| Concepto | USD/mes |
|---|---:|
| 450 min × $0.064 | $28.80 |
| Número local de México | $6.25 |
| Servidor (los $12 completos, un solo cliente) | $12.00 |
| **Total** | **$47.05 (≈ MXN 938)** |

Usar un número móvil en lugar de uno local lo sube a $55.80. Esto queda justo por debajo del presupuesto predeterminado de la plataforma de USD 50 al mes (puerta G8), así que conviene subir ese presupuesto o esperar alertas si las llamadas duran más.

## Costo por cliente frente a los planes

Los planes de abajo son las referencias provisionales sembradas en el código (migración `0016_plans.sql`). Cada uno se muestra al 100% de uso de sus minutos incluidos, con un número local, la tarifa de IA de planeación y la ruta TwiML actual.

| | Básico | Profesional |
|---|---:|---:|
| Precio mostrado al cliente (IVA incluido) | MXN 799 | MXN 1,499 |
| Minutos incluidos | 150 | 400 |
| Minuto adicional | MXN 4.00 | MXN 3.50 |
| Ingreso después de IVA y Stripe | MXN 652 | MXN 1,226 |
| Costo de minutos de llamada | MXN 191 | MXN 510 |
| Número | MXN 125 | MXN 125 |
| Servidor, un cliente por servidor | MXN 239 | MXN 239 |
| **Margen, un cliente por servidor** | **MXN 97 (15%)** | **MXN 352 (29%)** |
| Servidor compartido por 10 clientes (MXN 24 c/u) | MXN 312 (48%) | MXN 567 (46%) |
| Mismo caso, con número móvil en lugar de local | MXN 138 (21%) | MXN 393 (32%) |

Conclusiones clave:

- **Los minutos adicionales son rentables:** MXN 4.00 equivalen a MXN 3.45 después de IVA frente a MXN 1.28 de costo; MXN 3.50 equivalen a MXN 3.02.
- **Los costos fijos definen el margen.** En un servidor propio, un cliente Básico con número móvil pierde alrededor de MXN 77 al mes. Conviene usar número local y compartir un servidor entre varios clientes.
- **Punto de equilibrio con servidor compartido:** Básico cubre su costo hasta unos 395 minutos y Profesional hasta unos 845, por lo que los minutos incluidos dejan colchón ante costos de IA mayores a los planeados.
- **Una prueba cuesta alrededor de MXN 135** (60 minutos más medio mes de número) por cada negocio que no convierte.
- Un SIP trunk ahorra MXN 0.16 por minuto: unos MXN 24 al mes en Básico y MXN 64 en Profesional.

No contemplado: comisión de socios o tiempo comercial, labor de soporte, proveedor de correo, proveedor de facturación CFDI, el cargo del operador del propio cliente por desvío, impuesto sobre la renta y variaciones cambiarias. La página de Margen en la consola usa `USD_MXN_RATE`, cuyo valor predeterminado es 17.50; ajústalo a la tasa vigente (alrededor de 19.93) para cifras reales.

## Qué cobran los competidores en México

Son recepcionistas telefónicas con IA vendidas a negocios en México, tomadas de las páginas públicas de cada proveedor verificadas el 2026-12-16 salvo indicación contraria. Son precios de marketing, no cotizaciones, y algunos no aclaran si incluyen IVA. "Por minuto incluido" divide el precio mensual, con IVA, entre los minutos incluidos.

| Servicio | Precio mensual | Minutos incluidos | Minuto adicional | Configuración | Por minuto incluido |
|---|---:|---:|---:|---:|---:|
| **Nuestro: Básico (provisional)** | MXN 799 con IVA | 150 | MXN 4.00 | Ninguna | MXN 5.33 |
| **Nuestro: Profesional (provisional)** | MXN 1,499 con IVA | 400 | MXN 3.50 | Ninguna | MXN 3.75 |
| [Voztro](https://www.voztro.com/) | MXN 299 + IVA por el número +52 | 0 (pago por uso) | MXN 4.50 + IVA | Ninguna | MXN 7.53 en 150 min |
| [Vokey](https://vokey.ai/) Starter | MXN 999 (no indica IVA) | 100, un número | No indicado | Ninguna | MXN 9.99 |
| Vokey Business | MXN 2,499 | 500, dos números | No indicado | Ninguna | MXN 5.00 |
| Callbeat Basic IA (de la [comparativa de Kosmo](https://kosmo.com.mx/blog/mejores-agentes-de-voz-ia-mexico), julio de 2026) | MXN 1,290 con IVA | 200 | MXN 2.80 | No indicado | MXN 6.45 |
| Callbeat Starter IA (misma fuente) | MXN 2,800 con IVA | 900 | MXN 2.60 | No indicado | MXN 3.11 |
| [+Digital MX](https://masdigitalmx.com/) Básico | MXN 3,800 + IVA | 200 | MXN 15 (MXN 1,500 por 100) | MXN 12,000 + IVA, mínimo 3 meses | MXN 22.04 |
| [Codify Business](https://codifybusiness.com/) Crecimiento | MXN 5,900 + IVA, más minutos de voz al costo | No indicado | Al costo del proveedor | MXN 5,000 + IVA | — |
| [Recepción IA](https://recepcionia.mx/) Pro (clínicas dentales) | MXN 8,900 + IVA | 300 | No indicado | MXN 9,500 | MXN 34.41 |

No comparables, por lo que quedan fuera de la tabla: [Recepcionistapp](https://recepcionistapp.com/) (MXN 349–749, solo WhatsApp, sin llamadas telefónicas), [Bukkii](https://www.bukkii.ai/mx/blog/recepcionista-virtual) (responde solo en inglés), y [TitanIA](https://titania.lat/recepcionista-virtual-ia), [Sinerg-IA](https://sinerg-ia.mx/servicios/agentes-de-ia) y Neural-IA, que cotizan por proyecto (Sinerg-IA: MXN 20,000–60,000).

Las alternativas a una recepcionista con IA son una persona o un menú telefónico. Una recepcionista de tiempo completo cuesta alrededor de MXN 9,600 al mes con el salario mínimo de 2026 antes de prestaciones ([Catalizadora](https://catalizadora.ai/blog/recepcionista-o-asistente-de-ia-cuanto-cuesta)), o MXN 12,000–18,000 con prestaciones ([EZContact](https://ezcontact.ai/es/blog/2026-06-06-recepcionista-virtual-ia-pequenas-empresas-guia-2026/), blog de proveedor). [Convok](http://www.convok.net/recepcionista-virtual) vende un conmutador virtual desde MXN 625 + IVA al mes que enruta 10 llamadas a una línea fija.

Conclusiones clave:

- **Básico es el plan de entrada más barato con minutos incluidos.** Vokey empieza en MXN 999 por 100 minutos y Callbeat en MXN 1,290 por 200. Voztro resulta más barato solo por debajo de unos 60 minutos al mes.
- **Por minuto, ambas referencias provisionales se ubican en la mitad del mercado.** Los planes más grandes y excedentes de Callbeat (MXN 2.20–2.80) son los más bajos vistos. Nuestro costo es de unos MXN 1.28 por minuto, así que hay margen para igualarlos.
- **Nadie se acerca al costo de una persona.** Incluso el plan de voz más caro (MXN 10,300 con IVA) cuesta más o menos lo mismo que una recepcionista.
- **Espacio de precio:** Básico podría subir hacia MXN 999 y seguir a la par del plan de entrada de Vokey. Esa es una decisión de puerta G1 para los socios, no un cambio hecho aquí.

## Otros operadores para el número mexicano

Twilio cobra $6.25 al mes por un número local mexicano y $0.0100 por minuto para recibir llamadas (ver arriba). Esta tabla compara precios públicos de otros dos operadores, verificados el 2026-12-16.

| Operador | Número local mexicano | Recibir llamadas | Notas |
|---|---:|---:|---|
| Twilio | $6.25/mes | $0.0100/min ($0.0060 en SIP trunk) | En uso; funciona hoy con OpenAI SIP |
| [Zadarma](https://zadarma.com/en/tariffs/numbers/mexico/) | $3/mes (Ciudad de México, Monterrey, Guadalajara); $7.50 en la mayoría de otras ciudades | Gratis | Requiere documentos; dos llamadas simultáneas por número; enrutamiento a OpenAI sin probar |
| Telnyx | Desde $5/mes (resultado de búsqueda; la página de México de Telnyx no cargó) | Tarifa de México no publicada | Tarifa en EE. UU. desde $0.0032/min ([Telnyx](https://telnyx.com/pricing/elastic-sip)) |

Un operador con llamadas entrantes gratuitas ahorraría unos MXN 0.20 por minuto frente a la ruta TwiML de Twilio. Vale la pena probarlo cuando haya varios clientes, no para el primer piloto.

## Fórmula y escalamiento

Costo mensual por cliente = número + parte del servidor + minutos × (tarifa del operador + tarifa de IA). Margen = precio ÷ 1.16 − comisión de Stripe − costo.

Esta tabla usa la tarifa de planeación, un número local y un servidor dedicado de $12 para un cliente.

| Llamadas al día (3 min) | Minutos/mes | USD/mes |
|---:|---:|---:|
| 5 | 450 | $47.05 |
| 10 | 900 | $75.85 |
| 30 | 2,700 | $191.05 |
| 100 | 9,000 | $594.25 |

## Economía comercial

Registra el costo real por llamada contestada, por prospecto calificado y por cliente convertido. Contribución bruta = suscripción + minutos adicionales − costos directos del servicio. Cotiza paquetes con minutos incluidos y cobro por minuto excedente; nunca prometas llamadas ilimitadas. Valida la disposición a pagar con Fumifaster antes de fijar precios reales (puerta G1). Reemplaza la tarifa de IA de planeación por el promedio de las primeras 10–20 llamadas de prueba.

Pasos de lanzamiento y elección de número: [Lanzamiento de Fumifaster](../operations/pilots/fumifaster/go-live.md). Dimensionamiento del servidor, inversión inicial y presupuesto de lanzamiento en México: [Inversión inicial y costos de servidor](startup-investment-and-server-costs.md).
