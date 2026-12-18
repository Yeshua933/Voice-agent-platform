---
lang: es
translated_from: financials/startup-investment-and-server-costs.md
source_hash: 1e1e9633
index: false
---

# Inversión inicial, costos fijos y plan de ingresos por cliente

**En una línea:** Lanzar en México requiere **$91–$188 USD (MXN 1,814–3,747)** de inversión inicial total (**$32 USD** ya fondeados; **$59–$156 USD** en efectivo nuevo pendiente) y **$16–$21 USD/mes (MXN 322–428/mes)** de gasto fijo mensual —que **1–2 clientes de pago** cubren por completo—, mientras cada cliente en precios objetivo genera **MXN 500–2,282/mes (MXN 6,000–27,380/año)** de contribución neta.

**Arriba:** [Finanzas](README.md) · [Mapa del proyecto](../README.md) · [Plan de despliegue](../technical/infrastructure/deploy-plan.md).

**Estado (2026-12-18):** Plan conciliado de costos e ingresos por cliente anclado al servidor Lightsail de 4 GB en producción (`voice.whitetower.app`), precios de lista revisados el 2026-12-15 y tipo de cambio `1 USD = MXN 19.93` (tasa media de mercado del 2026-12-16 en [Finanzas](README.md)). Reemplazar las tarifas de planeación (`$0.064/min`) por facturas reales tras las primeras 10–20 llamadas en producción. Revisar antes del 2027-02-15.

---

## 1. Nuestros costos: inversión inicial única (fondeado vs. efectivo nuevo)

Como la plataforma, el portal y la base de facturación ya están construidos y desplegados, el desembolso inicial cubre solo infraestructura, números telefónicos, saldo para llamadas y marca/dominio (se excluyen trabajo de socios y constitución formal posterior).

### Ya fondeado / activo hoy

| Concepto | USD | MXN | Estado |
|---|---:|---:|---|
| Mejora de servidor Lightsail a 4 GB (parte incremental Mes 1) | $12 | MXN 239 | Activo desde el 2026-12-16 (`firefly-iii-production-4gb`) |
| Saldo prepagado en Twilio (activación inicial) | $20 | MXN 399 | Ya fondeado el 2026-12-02 (número demo EE. UU. `$1.15/mes` activo) |
| **Subtotal ya fondeado** | **$32** | **MXN 638** | **Sin desembolso nuevo requerido** |

### Efectivo nuevo necesario para lanzar (Meses 0–1)

| Concepto | USD estimados | MXN estimados | Estado y disparador |
|---|---:|---:|---|
| Snapshots automáticos diarios en Lightsail (Mes 1) | $2–$4 | MXN 40–80 | Activar antes de recibir llamadas de clientes de pago; combinar con `pg_dump` nocturno |
| Número local de México en Twilio (`$6.25/mes`) + saldo de minutos | $20–$30 | MXN 399–598 | Pendiente de aprobación + expediente regulatorio de México (sin cuota extra en Twilio; revisión ~1–5 días hábiles) |
| Colchón de crédito en OpenAI Realtime API (piloto Fumifaster + 20 pruebas + demos de hotel) | $25–$50 | MXN 498–997 | Configurar límites de gasto (`$5/día`, tope `$50/mes`); rotar llave antes del 2027-01-01 |
| Dominio de marca (`.com` en Cloudflare Registrar; `.mx` opcional) | $12–$52 | MXN 239–1,036 | Pendiente [Nombre, marca y dominios](../design/naming-and-domains.md) (`~$12/año` `.com`; `+$40/año` si se suma `.mx`) |
| Correo transaccional (Resend) | $0 | MXN 0 | Plan gratuito cubre hasta 3,000 correos/mes (100/día); verificado el 2026-12-16 |
| Herramientas iniciales de diseño / video (Canva, CapCut) | $0–$20 | MXN 0–399 | Opcional; solo si se necesitan plantillas o exportaciones de pago para el primer video |
| **Subtotal efectivo nuevo pendiente** | **$59–$156** | **MXN 1,176–3,109** | **Lanzamiento mínimo austero: $59 USD (MXN 1,176)** |
| **Inversión total Meses 0–1 (fondeado + nuevo)** | **$91–$188** | **MXN 1,814–3,747** | Cubre piloto en vivo de Fumifaster + demos de Hoteles Brisa Nopal |

---

## 2. Nuestros costos fijos mensuales (servidor y plataforma)

Estos gastos son fijos sin importar cuántos clientes estén activos. La pila en producción (agente, portal, worker y PostgreSQL 17) usa ~400 MB de RAM en reposo entre los cuatro contenedores.

| Etapa de costo fijo | Componentes incluidos | USD mensuales | MXN mensuales | Cuándo usarla |
|---|---|---:|---:|---|
| **Arranque (hoy — servidor compartido)** | Incremento Lightsail 4 GB (`$12`) + snapshots diarios (`$2–$4`) + número demo EE. UU. (`$1.15`) + Resend gratis (`$0`) + dominio amortizado (`$1–$4.33`) | **$16.15–$21.48** | **MXN 322–428** | Piloto y primeros 1–4 clientes de pago (~1.8–2.1 GB RAM libre) |
| **Servidor dedicado inicial** | Lightsail dedicado 2 GB (`$12`) + snapshots (`$2–$3`) + número demo (`$1.15`) + dominio (`$1–$4.33`) | **$16.15–$20.48** | **MXN 322–408** | Separación austera para ~5–15 clientes pequeños |
| **Servidor dedicado de crecimiento (recomendado en 3–5 clientes)** | Lightsail dedicado 4 GB (`$24`) + snapshots (`$3–$4`) + número demo (`$1.15`) + dominio (`$1–$4.33`) + Resend Pro si hace falta (`$0–$20`) | **$29.15–$53.48** | **MXN 581–1,066** | Aislamiento total de apps personales; ~20–50+ clientes pequeños |

*(Gastos de formalización de Fase 2 —activar solo con 3–5+ clientes de pago: software CFDI `MXN 300–600/mes` y contabilidad RESICO `MXN 1,000–2,000/mes`.)*

---

## 3. Costo variable directo por cliente

Cada cliente nuevo suma únicamente su(s) número(s) telefónico(s) mexicano(s) dedicado(s) y los minutos de voz realmente consumidos. Las tarifas por minuto y competidores viven en [Finanzas](README.md).

| Concepto variable | Costo unitario (USD) | Costo unitario (MXN) | Notas |
|---|---:|---:|---|
| Número telefónico local de México en Twilio | $6.25 / mes | MXN 125 / mes | Número `+52` local dedicado por línea (usar local, no móvil de `$15`) |
| Minuto de llamada — **tarifa conservadora de planeación** | $0.064 / min | MXN 1.28 / min | `$0.014` Twilio TwiML + `$0.050` colchón OpenAI |
| Minuto de llamada — **con Elastic SIP Trunk** | $0.056 / min | MXN 1.12 / min | Ahorra `MXN 0.16/min` al migrar de TwiML Bin |
| Minuto de llamada — **primera llamada real medida** | $0.039 / min | MXN 0.78 / min | `$0.014` Twilio + `$0.025` OpenAI medidos en prueba de 54 s |
| Asistente IA opcional en el portal (`ai_assistant`, apagado por defecto) | $0 ($0.45 máx./mes) | MXN 0 (MXN 9 máx./mes) | `gpt-4.1-nano` (~`$0.21`/1,000 mensajes; tope de `100k` tokens/día) |
| Evaluación IA opcional de llamadas (`scoring.ai_reviewer`, apagado por defecto) | $0 hoy | MXN 0 hoy | La evaluación por reglas es gratuita; activar solo como complemento de pago |

*(Cualquier cargo de desvío en la línea Telmex/Telcel/Izzi del cliente lo paga el propio cliente.)*

---

## 4. Plan de ingresos y utilidad por cliente (mensual y anual)

Todos los precios incluyen **IVA del 16%**. Abajo se muestra el estado de resultados exacto por cliente comparando los **precios provisionales del código** (`MXN 799 / 1,499`) contra los **planes comerciales objetivo para México** (`MXN 999 / 1,999 / 3,999`, incluyendo un plan **Empresa / Hotel** diseñado para hoteles multipropiedad como Hoteles Brisa Nopal).

Cálculos con la tarifa conservadora de **`$0.064/min`** y comisiones de **Stripe México (`3.6% + MXN 3 + IVA`)**:

### Estado de resultados paso a paso para 1 cliente (al 100% de minutos incluidos)

| Plan | Precio cobrado (IVA incl.) | Menos IVA 16% | Menos Stripe MX | Ingreso neto | Costo directo (100% min) | **Utilidad neta / mes (100% min)** | **Margen bruto** | **Utilidad neta / mes (SPEI 0%)** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Básico** *(provisional · 150 min · 1 línea)* | MXN 799 | −MXN 110 | −MXN 37 | MXN 652 | −MXN 316 | **MXN 336** | 52% | MXN 373 (54%) |
| **Profesional** *(provisional · 400 min · 1 línea)* | MXN 1,499 | −MXN 207 | −MXN 66 | MXN 1,226 | −MXN 635 | **MXN 591** | 48% | MXN 657 (51%) |
| **Básico** *(objetivo MX · 150 min · 1 línea)* | **MXN 999** | −MXN 138 | −MXN 45 | MXN 816 | −MXN 316 | **MXN 500** | **61%** | MXN 545 (63%) |
| **Profesional** *(objetivo MX · 400 min · 1 línea)* | **MXN 1,999** | −MXN 276 | −MXN 87 | MXN 1,636 | −MXN 635 | **MXN 1,002** | **61%** | MXN 1,089 (63%) |
| **Empresa / Hotel** *(objetivo MX · 900 min · 2 líneas)* | **MXN 3,999** | −MXN 552 | −MXN 170 | MXN 3,277 | −MXN 1,397 | **MXN 1,880** | **57%** | MXN 2,050 (60%) |

### Valor mensual realista y valor anual (12 meses) de 1 cliente

En la práctica, la mayoría de las PyMEs consume alrededor del 65% de sus minutos incluidos en un mes normal (con meses pico al 100% o pagando minutos extra rentables).

| Plan | Utilidad / mes (peor caso 100% uso) | Utilidad / mes (uso típico 65%) | **Utilidad neta anual / cliente (100% → 65%)** | **USD anuales / cliente** |
|---|---:|---:|---:|---:|
| **Básico** (MXN 799 provisional) | MXN 336 | MXN 403 | MXN 4,033 – MXN 4,836 | $202 – $243 / año |
| **Profesional** (MXN 1,499 provisional) | MXN 591 | MXN 770 | MXN 7,097 – MXN 9,240 | $356 – $464 / año |
| **Básico** (MXN 999 objetivo) | **MXN 500** | **MXN 567** | **MXN 6,001 – MXN 6,805** | **$301 – $341 / año** |
| **Profesional** (MXN 1,999 objetivo) | **MXN 1,002** | **MXN 1,180** | **MXN 12,019 – MXN 14,161** | **$603 – $711 / año** |
| **Empresa / Hotel** (MXN 3,999 objetivo) | **MXN 1,880** | **MXN 2,282** | **MXN 22,558 – MXN 27,380** | **$1,132 – $1,374 / año** |

### Ingresos adicionales de alto margen por cliente

- **Minutos extra (excedente):** Cobrados a `MXN 4.00` (Básico) / `MXN 3.50` (Profesional) / `MXN 3.00` (Empresa) IVA incluido (`MXN 3.45 / 3.02 / 2.59` sin IVA) frente a `MXN 1.28/min` de costo planeado (**51%–63% de margen** por minuto extra).
- **Complemento Asistente IA en portal (`ai_assistant`):** Apagado por defecto; ofrecerlo en **+MXN 199–299/mes** frente a un tope de costo de **≤MXN 9/mes** entrega **~95%+ de margen bruto**.
- **Posicionamiento en el mercado:** Los competidores en México ya cobran MXN 999 por 100 minutos (Vokey Starter) y MXN 1,290 por 200 minutos (Callbeat Basic). Subir de MXN 799 / 1,499 a **MXN 999 / 1,999** aumenta la utilidad por cliente en **+49% en Básico** y **+70% en Profesional** manteniéndonos muy competitivos.

---

## 5. Plan de flujo de efectivo por cartera: de 0 a 25 clientes de pago

Supone una mezcla conservadora de **60% Básico / 40% Profesional** (sin contar aún cuentas Empresa / Hotel), consumo al 100% a `$0.064/min`, comisiones de Stripe México y paso de servidor compartido (`$18/mes` ≈ MXN 359) a servidor dedicado de 4 GB (`$30/mes` ≈ MXN 598 entre 5 y 10 clientes; `$50/mes` ≈ MXN 997 con Resend Pro en 25 clientes). Las cifras muestran el **excedente operativo mensual antes de contabilidad/CFDI de Fase 2 y retiros de socios**.

### Escenario A — Precios provisionales actuales (MXN 799 / MXN 1,499)

| Clientes activos (mezcla) | Facturación bruta (IVA incl.) | Neto tras IVA y Stripe | Costos variables directos | Infraestructura fija | Excedente mensual (MXN) | Excedente mensual (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (piloto / pre-ingresos)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Equilibrio** | MXN 2,298 | MXN 1,878 | MXN 951 | MXN 359 | **+MXN 568** | **+$28** |
| **5 (3B / 2P)** | MXN 5,395 | MXN 4,408 | MXN 2,218 | MXN 598 | **+MXN 1,592** | **+$80** |
| **10 (6B / 4P)** | MXN 10,790 | MXN 8,816 | MXN 4,436 | MXN 598 | **+MXN 3,782** | **+$190** |
| **25 (15B / 10P)** | MXN 26,975 | MXN 22,040 | MXN 11,090 | MXN 997 | **+MXN 9,953** | **+$499** |

### Escenario B — Precios objetivo en México (MXN 999 / MXN 1,999)

| Clientes activos (mezcla) | Facturación bruta (IVA incl.) | Neto tras IVA y Stripe | Costos variables directos | Infraestructura fija | Excedente mensual (MXN) | Excedente mensual (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (piloto / pre-ingresos)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Equilibrio** | MXN 2,998 | MXN 2,452 | MXN 951 | MXN 359 | **+MXN 1,142** | **+$57** |
| **5 (3B / 2P)** | MXN 6,995 | MXN 5,720 | MXN 2,218 | MXN 598 | **+MXN 2,904** | **+$146** |
| **10 (6B / 4P)** | MXN 13,990 | MXN 11,440 | MXN 4,436 | MXN 598 | **+MXN 6,406** | **+$321** |
| **25 (15B / 10P)** | MXN 34,975 | MXN 28,600 | MXN 11,090 | MXN 997 | **+MXN 16,513** | **+$829** |

*Potencial adicional:* Cerrar solo **2 cuentas Empresa / Hotel** (`MXN 3,999/mes`) aporta **+MXN 3,760–4,564/mes** en utilidad neta por sí solas. Y si el costo real de OpenAI se mantiene cerca de `$0.039/min` en vez de `$0.064/min`, el excedente con 25 clientes suma **~MXN 3,125/mes (~+$157 USD/mes)** adicionales.

---

## 6. Compuertas de gasto (cuándo gastar qué)

Activar cada bloque de gasto únicamente al cumplir su hito de ingresos:

| Compuerta | Hito disparador | Gasto autorizado |
|---|---|---|
| **Compuerta 0 — Piloto y demos (ahora)** | Piloto de Fumifaster + demos de Hoteles Brisa Nopal | **$59–$156 de efectivo nuevo:** snapshots en Lightsail, número local MX en Twilio + expediente regulatorio, saldo OpenAI (`$5/día` y `$50/mes` tope), dominio `.com` |
| **Compuerta 1 — Equilibrio (1–2 clientes de pago)** | Primer cliente firmado facturando en vivo | Gasto fijo inicial (`$16–$21/mes`) cubierto; fijar precios comerciales (compuerta G1) en MXN 999 / MXN 1,999 / MXN 3,999 usando llamadas medidas |
| **Compuerta 2 — Separar y formalizar (3–5 clientes de pago)** | Ingresos mensuales recurrentes estables | Migrar a Lightsail dedicado de 4 GB (`$24/mes`), contratar facturación CFDI (`MXN 300–600/mes`) y contabilidad RESICO (`MXN 1,000–2,000/mes`) |
| **Compuerta 3 — Optimizar margen (10+ clientes de pago)** | Volumen de llamadas y retención probados | Migrar Twilio TwiML Bin → Elastic SIP Trunk (`−MXN 0.16/min`), lanzar complementos de pago `ai_assistant` / `scoring.ai_reviewer` y evaluar LLC en EE. UU. (`$125–$300` pago único) solo si se facturan clientes en EE. UU. |
