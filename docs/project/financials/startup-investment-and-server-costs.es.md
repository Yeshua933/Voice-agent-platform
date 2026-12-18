---
lang: es
translated_from: financials/startup-investment-and-server-costs.md
source_hash: 03f06d8d
index: false
---

# Inversión restante para lanzar, costos fijos y ganancias por cliente

**En una línea:** La plataforma ya está construida y funcionando —solo faltan **$57–$132 USD (MXN 1,136–2,631)** en **3 conceptos** para lanzar en México, más **$16–$21 USD/mes (MXN 322–428/mes)** de servidor fijo que **1 solo cliente de pago** ya cubre.

**Arriba:** [Finanzas](README.md) · [Mapa del proyecto](../README.md) · [Plan de despliegue](../technical/infrastructure/deploy-plan.md).

**Estado (2026-12-18):** Presupuesto de arranque y plan de ingresos en lenguaje sencillo, anclado al servidor Lightsail de 4 GB en producción (`voice.whitetower.app`), precios revisados el 2026-12-15 y tipo de cambio `1 USD = MXN 19.93` (tasa media de mercado del 2026-12-16 en [Finanzas](README.md)). Reemplazar las tarifas conservadoras de voz (`$0.064/min`) con facturas reales tras las primeras 10–20 llamadas en vivo. Revisar antes del 2027-02-15.

## Resumen rápido

- **Lo que ya está pagado y activo (`$32 USD` / `MXN 638`):** Servidor corriendo + saldo inicial en Twilio. Esto ya no se vuelve a pagar.
- **Lo que falta invertir para lanzar (solo 3 cosas):** **`$57–$132 USD` (`MXN 1,136–2,631`)** en total —aproximadamente **`$29–$66 USD` (`MXN 568–1,316`) cada uno** si lo dividimos 50/50.
- **Gasto fijo mensual para mantenernos en línea:** **`$16–$21 USD/mes` (`MXN 322–428/mes`)** —se cubre por completo en cuanto cerremos **1 cliente de pago**.
- **Ganancia neta por cada cliente de pago:** **`MXN 500–2,282/mes`** (`MXN 6,000–27,380/año`) ya libres después de IVA, comisiones de tarjeta, número telefónico y minutos de IA.

---

## 1. Costos para lanzar: lo que falta invertir (solo 3 cosas)

Como la plataforma, el portal y la recepcionista con IA ya están construidos y en línea, estos son los **únicos 3 gastos pendientes** para arrancar el piloto real con Fumifaster y presentar el servicio a hoteles locales:

| Qué nos falta | USD estimados | MXN estimados | Estado y siguiente paso |
|---|---:|---:|---|
| **Número local de México en Twilio (`$6.25/mes`) + saldo de minutos** | $20–$30 | MXN 399–598 | Pendiente de aprobación + expediente regulatorio de México (sin cuota extra en Twilio; revisión ~1–5 días hábiles) |
| **Colchón de crédito en OpenAI Realtime API** (piloto Fumifaster + 20 pruebas + demos de hotel) | $25–$50 | MXN 498–997 | Configurar límites de gasto (`$5/día`, tope `$50/mes`); rotar llave antes del 2027-01-01 |
| **Dominio de marca** (`.com` en Cloudflare Registrar; `.mx` opcional) | $12–$52 | MXN 239–1,036 | Pendiente [Nombre, marca y dominios](../design/naming-and-domains.md) (`~$12/año` el `.com`; `+$40/año` si sumamos `.mx`) |
| **Total restante para lanzar** | **$57–$132** | **MXN 1,136–2,631** | **Arranque austero (solo `.com`): `$57 USD` (MXN 1,136)** |

*Si lo dividimos 50/50:* **`~$29–$66 USD` (`MXN 568–1,316`) por persona** —con `$29 USD` (`MXN 568`) cada uno cubrimos el lanzamiento austero.

*(Ya pagado y activo — **$32 USD / MXN 638** en total, sin desembolso nuevo: servidor Lightsail de 4 GB Mes 1 `$12` activo desde el 2026-12-16 + saldo inicial prepagado en Twilio `$20` fondeado el 2026-12-02 con número demo de EE. UU. `$1.15/mes`. El correo automático en Resend cuesta `$0` en el plan gratuito hasta 3,000 correos/mes.)*

---

## 2. Costos fijos mensuales (para mantener la plataforma andando)

Estos gastos son fijos ya sea que tengamos 1 cliente o 10. Arrancamos en el servidor compartido económico y solo subimos a un servidor dedicado cuando los clientes de pago ya lo cubran sobradamente:

| Etapa | Qué incluye | USD / mes | MXN / mes | Cuándo usarla |
|---|---|---:|---:|---|
| **Hoy — Arranque económico** | Parte del servidor compartido 4 GB (`$12`) + respaldos diarios (`$2–$4`) + número demo EE. UU. (`$1.15`) + Resend gratis (`$0`) + dominio (`$1–$4.33/mes` amortizado) | **$16–$21** | **MXN 322–428** | Piloto y primeros 1–4 clientes de pago |
| **Crecimiento — Servidor dedicado** | Lightsail dedicado de 4 GB (`$24`) + respaldos diarios (`$3–$4`) + número demo (`$1.15`) + dominio (`$1–$4.33`) + Resend Pro si hace falta (`$0–$20`) | **$29–$53** | **MXN 581–1,066** | Recomendado a partir de 3–5+ clientes de pago (aguanta ~20–50+ clientes pequeños) |

*(Los gastos de formalización solo se activan con 3–5+ clientes de pago: software de facturación CFDI `MXN 300–600/mes` y contabilidad RESICO `MXN 1,000–2,000/mes`.)*

---

## 3. Costo directo por cada cliente nuevo (solo se paga al cerrar un cliente)

Cada cliente nuevo únicamente agrega su propio número mexicano y los minutos que realmente usen sus llamadas:

| Concepto | Costo (USD) | Costo (MXN) | Notas |
|---|---:|---:|---|
| Número telefónico local de México (`+52`) | $6.25 / mes | MXN 125 / mes | Usar siempre número local en Twilio (no móvil de `$15`) |
| Minuto de llamada — **tarifa conservadora de planeación** | $0.064 / min | MXN 1.28 / min | `$0.014` Twilio + `$0.050` colchón OpenAI (`$0.056/min` con Elastic SIP Trunk) |
| Minuto de llamada — **primera llamada real medida** | $0.039 / min | MXN 0.78 / min | La llamada real de prueba salió ~39% más barata que nuestro colchón |

*(Cualquier cargo de desvío en la línea Telmex/Telcel/Izzi del cliente lo paga el cliente. El asistente IA del portal `ai_assistant` viene apagado por defecto y tiene un tope de ≤MXN 9/mes; la evaluación por reglas de llamadas es gratis.)*

---

## 4. Cuánto ganamos por cada cliente de pago (al mes y al año)

Estos cálculos usan nuestros **planes comerciales recomendados para México** (ver [Cómo elegir los precios correctos de los paquetes](../business/choosing-package-prices.md)) con **IVA del 16% incluido**, la tarifa conservadora de `$0.064/min` y comisiones de tarjeta Stripe México (`3.6% + MXN 3 + IVA`):

| Plan | Precio al cliente (IVA incl.) | Libre tras IVA y Stripe | Costo directo (100% min) | **Ganancia neta / mes (peor caso 100% min)** | **Ganancia neta / mes (uso típico 65% min)** | **Ganancia anual / cliente** |
|---|---:|---:|---:|---:|---:|---:|
| **Básico** *(150 min · 1 línea)* | **MXN 999** | MXN 816 | −MXN 316 | **MXN 500** *(61%)* | **MXN 567** | **MXN 6,001–6,805** (`$301–$341`) |
| **Profesional** *(400 min · 1 línea)* | **MXN 1,999** | MXN 1,636 | −MXN 635 | **MXN 1,002** *(61%)* | **MXN 1,180** | **MXN 12,019–14,161** (`$603–$711`) |
| **Empresa / Hotel** *(900 min · 2 líneas)* | **MXN 3,999** | MXN 3,277 | −MXN 1,397 | **MXN 1,880** *(57%)* | **MXN 2,282** | **MXN 22,558–27,380** (`$1,132–$1,374`) |

- **Pagos por transferencia SPEI** ahorran la comisión de Stripe y suman **+MXN 45 a +MXN 170/mes** de ganancia extra por cliente.
- **Minutos extra** (`MXN 3.00–4.00/min` IVA incl.) dejan **51%–63% de margen**; el complemento opcional de **Asistente IA en portal** (`+MXN 199–299/mes`) deja **~95%+ de margen**.
- *(Nota: los precios provisionales actuales en el código de MXN 799 / 1,499 dejan MXN 336 / 591 de ganancia neta al mes; pasar a MXN 999 / 1,999 sube la ganancia entre +49% y +70% manteniéndonos igual o más económicos que la competencia en México.)*

---

## 5. Proyección de crecimiento: de 0 a 25 clientes de pago

Suponiendo una mezcla sencilla de **60% Básico (`MXN 999`) / 40% Profesional (`MXN 1,999`)**, peor caso de 100% de minutos consumidos, comisiones Stripe y cambio a servidor dedicado a partir de 5 clientes (antes de contabilidad/CFDI de Fase 2 y retiros de socios):

| Clientes activos | Facturación mensual (IVA incl.) | Libre tras IVA y Stripe | Costo directo clientes | Servidor fijo | **Ganancia mensual (MXN)** | **Ganancia mensual (USD)** |
|---|---:|---:|---:|---:|---:|---:|
| **0 (piloto)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Equilibrio** | MXN 2,998 | MXN 2,452 | MXN 951 | MXN 359 | **+MXN 1,142** | **+$57** |
| **5 (3B / 2P)** | MXN 6,995 | MXN 5,720 | MXN 2,218 | MXN 598 | **+MXN 2,904** | **+$146** |
| **10 (6B / 4P)** | MXN 13,990 | MXN 11,440 | MXN 4,436 | MXN 598 | **+MXN 6,406** | **+$321** |
| **25 (15B / 10P)** | MXN 34,975 | MXN 28,600 | MXN 11,090 | MXN 997 | **+MXN 16,513** | **+$829** |

*Potencial extra:* Cerrar solo **2 hoteles en plan Empresa (`MXN 3,999/mes`)** suma **+MXN 3,760–4,564/mes** de ganancia neta por sí solos. Y si el costo real de OpenAI se mantiene cerca de los `$0.039/min` medidos, la ganancia con 25 clientes sube otros **~MXN 3,125/mes (~+$157 USD/mes)**.

---

## 6. Reglas simples de gasto (cuándo gastar qué)

Solo liberamos el siguiente gasto cuando los ingresos ya lo respaldan:

| Etapa | Hito | Gasto que se libera |
|---|---|---|
| **Ahora — Piloto y demos** | Piloto Fumifaster + demos de Hoteles Brisa Nopal | **`$57–$132` (`MXN 1,136–2,631`)** para los 3 pendientes: número local MX + saldo Twilio, crédito OpenAI y dominio de marca |
| **1–2 clientes de pago** | Primeros clientes facturando en vivo | El gasto fijo mensual (`MXN 322–428/mes`) ya queda cubierto; confirmar precios comerciales con llamadas reales |
| **3–5 clientes de pago** | Ingresos recurrentes estables | Cambiar a servidor dedicado de 4 GB (`$24/mes`), sumar facturación CFDI (`MXN 300–600/mes`) y contabilidad RESICO (`MXN 1,000–2,000/mes`) |
| **10+ clientes de pago** | Volumen y retención comprobados | Migrar Twilio a Elastic SIP Trunk (`−MXN 0.16/min`), ofrecer complementos IA de pago y evaluar LLC en EE. UU. (`$125–$300` pago único) solo si facturamos clientes en EE. UU. |
