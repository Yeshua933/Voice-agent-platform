---
lang: es
translated_from: financials/startup-investment-and-server-costs.md
source_hash: 54eeec5c
index: false
---

# Inversión inicial, costos de servidor y presupuesto de lanzamiento en México

**En una línea:** Lanzar la recepcionista de voz en México sobre el despliegue activo en Lightsail requiere **$91–$188 USD (MXN 1,814–3,747)** de inversión inicial total —de los cuales **$32 USD (MXN 638)** ya están fondeados y **$59–$156 USD (MXN 1,176–3,109)** son efectivo nuevo pendiente—, con **$16–$21 USD/mes (MXN 322–428/mes)** de gasto fijo inicial que se cubre desde los primeros **1–2 clientes de pago**.

**Arriba:** [Finanzas](README.md) · [Mapa del proyecto](../README.md) · [Plan de despliegue](../technical/infrastructure/deploy-plan.md).

**Estado (2026-12-18):** Presupuesto operativo conciliado con base en el servidor Lightsail de 4 GB en producción (`voice.whitetower.app`), precios de lista revisados el 2026-12-15 y tipo de cambio `1 USD = MXN 19.93` (tasa media de mercado del 2026-12-16 en [Finanzas](README.md)). Reemplazar las tarifas de planeación (`$0.064/min`) por facturas reales después de las primeras 10–20 llamadas en producción. Revisar antes del 2027-02-15.

## 1. Inversión inicial en efectivo: ya fondeado vs. efectivo nuevo pendiente

Como la plataforma de software, el portal y la base de facturación ya están construidos y desplegados, el desembolso inicial cubre únicamente hospedaje, números telefónicos, saldo para llamadas y dominio/marca (se excluyen el trabajo de socios y la constitución formal posterior).

### Ya fondeado / activo hoy

| Concepto | USD | MXN | Estado |
|---|---:|---:|---|
| Mejora de servidor Lightsail a 4 GB (parte incremental del Mes 1) | $12 | MXN 239 | Activo desde el 2026-12-16 (`firefly-iii-production-4gb`) |
| Saldo prepagado en Twilio (activación inicial) | $20 | MXN 399 | Ya fondeado el 2026-12-02 (número demo de EE. UU. `$1.15/mes` activo) |
| **Subtotal ya fondeado** | **$32** | **MXN 638** | **Sin desembolso nuevo requerido** |

### Efectivo nuevo necesario para lanzar (Meses 0–1)

| Concepto | USD estimados | MXN estimados | Estado y disparador |
|---|---:|---:|---|
| Snapshots automáticos diarios en Lightsail (Mes 1) | $2–$4 | MXN 40–80 | Activar antes de recibir llamadas de clientes de pago; combinar con `pg_dump` nocturno |
| Número local de México en Twilio (`$6.25/mes`) + saldo para minutos | $20–$30 | MXN 399–598 | Pendiente de aprobación + expediente regulatorio de México (sin costo extra en Twilio; revisión ~1–5 días hábiles) |
| Colchón de crédito en OpenAI Realtime API (piloto Fumifaster + 20 pruebas + demos de hotel) | $25–$50 | MXN 498–997 | Configurar límites de gasto (`$5/día`, tope `$50/mes`); rotar llave antes del 2027-01-01 |
| Dominio de marca (`.com` en Cloudflare Registrar; `.mx` opcional) | $12–$52 | MXN 239–1,036 | Pendiente [Nombre, marca y dominios](../design/naming-and-domains.md) (`~$12/año` `.com`; `+$40/año` si se suma `.mx`) |
| Correo transaccional (Resend) | $0 | MXN 0 | El plan gratuito cubre hasta 3,000 correos/mes (100/día); verificado el 2026-12-16 |
| Herramientas iniciales de diseño / video (Canva, CapCut) | $0–$20 | MXN 0–399 | Opcional; solo si se necesitan plantillas o exportaciones de pago para el primer video comercial |
| **Subtotal efectivo nuevo pendiente** | **$59–$156** | **MXN 1,176–3,109** | **Lanzamiento mínimo austero: $59 USD (MXN 1,176)** |
| **Inversión total de lanzamiento Meses 0–1 (fondeado + nuevo)** | **$91–$188** | **MXN 1,814–3,747** | Cubre piloto en vivo de Fumifaster + demos de Hoteles Brisa Nopal |

## 2. Niveles de servidor y hospedaje

La pila en producción (agente de voz, portal, worker de evaluación y PostgreSQL 17) corre en Docker sobre AWS Lightsail detrás de Traefik/Caddy en `voice.whitetower.app`, consumiendo alrededor de 400 MB de RAM en reposo entre los cuatro contenedores.

| Etapa de hospedaje | Especificación del servidor | USD mensuales | MXN mensuales | Capacidad y disparador |
|---|---|---:|---:|---|
| **Servidor compartido (hoy)** | 4 GB RAM, 2 vCPU, 80 GB SSD (`$24` total del servidor; `$12` incrementales sobre el host previo de 2 GB) | $12 incrementales ($24 total) | MXN 239 (MXN 478 total) | Activo hoy (~1.8–2.1 GB de RAM libre); ideal para piloto y primeros 1–4 clientes |
| **Dedicado inicial** | Instancia Lightsail de 2 GB RAM, 2 vCPU, 60 GB SSD | $12 | MXN 239 | ~5–15 clientes locales pequeños si se busca mantener el costo mínimo al separarse |
| **Dedicado de crecimiento (recomendado en 3–5 clientes)** | Instancia Lightsail de 4 GB RAM, 2 vCPU, 80 GB SSD | $24 | MXN 478 | Aislamiento total respecto a apps personales; ~20–50+ clientes pequeños con Postgres y worker |
| **Snapshots automáticos diarios** | Respaldos automáticos de disco en Lightsail | $2–$4 | MXN 40–80 | Obligatorio antes de tráfico de clientes de pago; combinar con `pg_dump` nocturno |

## 3. Gasto fijo mensual vs. costos variables por cliente

Las tarifas de telefonía/IA por minuto y la comparativa de competidores en México viven en [Finanzas](README.md).

| Categoría de costo | Componentes | USD mensuales | MXN mensuales |
|---|---|---:|---:|
| **Gasto fijo — Arranque (bootstrap)** | Parte incremental de Lightsail (`$12`) + snapshots (`$2–$4`) + número demo EE. UU. (`$1.15`) + Resend (`$0`) + dominio amortizado (`$1–$4.33`) | **$16.15–$21.48** | **MXN 322–428** |
| **Gasto fijo — Servidor dedicado 4 GB** | Lightsail dedicado 4 GB (`$24`) + snapshots (`$3–$4`) + número demo EE. UU. (`$1.15`) + dominio (`$1–$4.33`) + Resend Pro si se requiere (`$0–$20`) | **$29.15–$53.48** | **MXN 581–1,066** |
| **Costo variable por cliente — Básico (150 min)** | Número local México (`$6.25`) + 150 min × `$0.064` tarifa de planeación (`$9.60`) | **$15.85** | **MXN 316** |
| **Costo variable por cliente — Profesional (400 min)** | Número local México (`$6.25`) + 400 min × `$0.064` tarifa de planeación (`$25.60`) | **$31.85** | **MXN 635** |
| **Complemento opcional — Asistente IA en portal (`ai_assistant`)** | Apagado por defecto para clientes; `gpt-4.1-nano` (~`$0.21`/1,000 mensajes; tope de `100k` tokens/día) | **$0 ($0.45 máx. si se activa)** | **MXN 0 (MXN 9 máx.)** |
| **Complemento opcional — Evaluación IA de llamadas (`scoring.ai_reviewer`)** | Apagado por defecto (`$0` con reglas actuales); activar solo como complemento de pago (compuerta D4) | **$0 hoy** | **MXN 0 hoy** |

**Palancas clave de margen (no incluidas todavía en las tablas conservadoras de abajo):**

- **Consumo real medido vs. tarifa de planeación:** La primera llamada real de 54 segundos midió **`$0.025/min`** en OpenAI (`$0.039/min` total con Twilio TwiML = `MXN 0.78/min`), frente a nuestro colchón conservador de **`$0.050/min`** (`$0.064/min` total = `MXN 1.28/min`). Si el promedio real se mantiene cerca de `$0.039/min`, el costo variable baja **MXN 75/mes** en Básico y **MXN 200/mes** en Profesional.
- **Elastic SIP Trunk vs. TwiML Bin:** Cambiar el enrutamiento en Twilio de TwiML Bin (`$0.0140/min`) a Elastic SIP Trunk (`$0.0060/min`) ahorra `$0.008/min` (`MXN 0.16/min`), es decir **MXN 24/mes** en Básico y **MXN 64/mes** en Profesional.
- **SPEI vs. Stripe México:** Stripe cobra `3.6% + MXN 3 + IVA` (~MXN 37–87/cliente/mes). Cobrar por transferencia SPEI a negocios mexicanos elimina por completo esa comisión. *(Cualquier cargo de desvío en la línea Telmex/Telcel/Izzi del cliente corre por cuenta del propio cliente.)*

## 4. Economía unitaria: precios provisionales vs. precios alineados al mercado en México

Todos los precios incluyen **IVA del 16%**, calculados al 100% de uso de los minutos incluidos con la tarifa conservadora de **`$0.064/min`** y comisión de tarjeta en Stripe México.

| Plan | Precio mensual (IVA incl.) | Minutos | Ingreso neto (tras IVA y Stripe) | Costo variable directo | Contribución / cliente (Stripe) | Margen (Stripe) | Contribución / cliente (SPEI) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Básico (provisional actual)** | MXN 799 | 150 | MXN 652 | MXN 316 | **MXN 336** | 52% | MXN 373 (54%) |
| **Profesional (provisional actual)** | MXN 1,499 | 400 | MXN 1,226 | MXN 635 | **MXN 591** | 48% | MXN 657 (51%) |
| **Básico (objetivo mercado MX)** | MXN 999 | 150 | MXN 816 | MXN 316 | **MXN 500** | 61% | MXN 545 (63%) |
| **Profesional (objetivo mercado MX)** | MXN 1,999 | 400 | MXN 1,636 | MXN 635 | **MXN 1,002** | 61% | MXN 1,089 (63%) |

*Por qué importa ajustar el precio al mercado:* Los competidores en México ya cobran MXN 999 por 100 minutos (Vokey Starter) y MXN 1,290 por 200 minutos (Callbeat Basic). Pasar de los precios provisionales a **MXN 999 / MXN 1,999** aumenta el margen de contribución en **+49% en Básico** y **+70% en Profesional** manteniéndonos muy competitivos.

## 5. Flujo de efectivo proyectado: de 0 a 25 clientes de pago

Supone una mezcla de **60% Básico / 40% Profesional**, uso completo de minutos a la tarifa conservadora de **`$0.064/min`**, comisiones de Stripe México y transición gradual desde hospedaje compartido (`$18/mes` ≈ MXN 359) hacia un servidor dedicado de 4 GB (`$30/mes` ≈ MXN 598 entre 5 y 10 clientes; `$50/mes` ≈ MXN 997 con Resend Pro en 25 clientes). Las cifras muestran el **excedente operativo mensual antes de contabilidad/CFDI de Fase 2 y retiros de socios**.

### Escenario A — Precios provisionales actuales (MXN 799 / MXN 1,499)

| Clientes activos (mezcla) | Facturación bruta (IVA incl.) | Neto tras IVA y Stripe | Costos variables directos | Infraestructura fija | Excedente mensual (MXN) | Excedente mensual (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (piloto / pre-ingresos)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Punto de equilibrio** | MXN 2,298 | MXN 1,878 | MXN 951 | MXN 359 | **+MXN 568** | **+$28** |
| **5 (3B / 2P)** | MXN 5,395 | MXN 4,408 | MXN 2,218 | MXN 598 | **+MXN 1,592** | **+$80** |
| **10 (6B / 4P)** | MXN 10,790 | MXN 8,816 | MXN 4,436 | MXN 598 | **+MXN 3,782** | **+$190** |
| **25 (15B / 10P)** | MXN 26,975 | MXN 22,040 | MXN 11,090 | MXN 997 | **+MXN 9,953** | **+$499** |

### Escenario B — Precios alineados al mercado en México (MXN 999 / MXN 1,999)

| Clientes activos (mezcla) | Facturación bruta (IVA incl.) | Neto tras IVA y Stripe | Costos variables directos | Infraestructura fija | Excedente mensual (MXN) | Excedente mensual (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (piloto / pre-ingresos)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Punto de equilibrio** | MXN 2,998 | MXN 2,452 | MXN 951 | MXN 359 | **+MXN 1,142** | **+$57** |
| **5 (3B / 2P)** | MXN 6,995 | MXN 5,720 | MXN 2,218 | MXN 598 | **+MXN 2,904** | **+$146** |
| **10 (6B / 4P)** | MXN 13,990 | MXN 11,440 | MXN 4,436 | MXN 598 | **+MXN 6,406** | **+$321** |
| **25 (15B / 10P)** | MXN 34,975 | MXN 28,600 | MXN 11,090 | MXN 997 | **+MXN 16,513** | **+$829** |

*(Margen al alza: con 25 clientes, si el costo real de OpenAI se mantiene cerca de `$0.039/min` en lugar de `$0.064/min`, el excedente mensual sube aproximadamente **+MXN 3,125/mes (~+$157 USD/mes)** adicionales.)*

## 6. Compuertas de gasto (cuándo gastar qué)

No gastar por adelantado antes de tener tracción comercial. Activar cada bloque de gasto solo al cumplir su hito:

| Compuerta | Hito disparador | Gasto autorizado |
|---|---|---|
| **Compuerta 0 — Piloto y demos (ahora)** | Piloto controlado de Fumifaster + demos de Hoteles Brisa Nopal | **$59–$156 de efectivo nuevo:** snapshots en Lightsail, número local de México en Twilio + expediente regulatorio, saldo OpenAI con tope de `$5/día` y `$50/mes`, dominio `.com` |
| **Compuerta 1 — Equilibrio (1–2 clientes de pago)** | Primer cliente firmado facturando en vivo | El gasto fijo de arranque (`$16–$21/mes`) queda cubierto; validar precios reales (compuerta G1) hacia MXN 999 / MXN 1,999 con llamadas medidas |
| **Compuerta 2 — Separar y formalizar (3–5 clientes de pago)** | Ingresos mensuales recurrentes estables | Migrar a servidor dedicado Lightsail de 4 GB (`$24/mes`), contratar software de facturación CFDI (`MXN 300–600/mes`) y contabilidad RESICO (`MXN 1,000–2,000/mes`) |
| **Compuerta 3 — Optimizar margen (10+ clientes de pago)** | Volumen de llamadas y retención probados | Migrar Twilio de TwiML Bin a Elastic SIP Trunk (`−MXN 0.16/min`), ofrecer `ai_assistant` / `scoring.ai_reviewer` como complementos de pago y evaluar LLC en EE. UU. (`$125–$300` pago único) solo si se facturan clientes estadounidenses |
