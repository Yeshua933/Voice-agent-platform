---
lang: es
translated_from: financials/startup-investment-and-server-costs.md
source_hash: 12bd4ee8
index: false
---

# Inversión inicial, costos de servidor y presupuesto de lanzamiento en México

**En una línea:** Lanzar la recepcionista de voz en México con el despliegue activo en Lightsail requiere alrededor de $95–$170 dólares estadounidenses (USD) (MXN 1,900–3,400) de inversión inicial en efectivo y $20–$36 USD/mes (MXN 400–720/mes) en costos fijos de servidor y número telefónico antes del consumo por minuto de llamadas.

**Arriba:** [Finanzas](README.md) · [Mapa del proyecto](../README.md) · [Plan de despliegue](../technical/infrastructure/deploy-plan.md).

**Estado (2026-12-17):** Presupuesto de planeación anclado al servidor Lightsail de 4 GB en producción actualizado el 2026-12-16 y precios de lista verificados el 2026-12-15. La conversión usa 1 USD = MXN 19.93 (tasa media de mercado del 2026-12-16 de [Finanzas](README.md)). Reemplazar estimaciones por facturas medidas tras las primeras 10–20 llamadas reales en producción. Revisar antes del 2027-02-15.

## Costos de servidor y hospedaje

La aplicación en producción (agente, portal, worker de evaluación y PostgreSQL 17) corre en Amazon Web Services (AWS) Lightsail detrás de Traefik en `voice.whitetower.app`. Las mediciones locales mostraron aproximadamente 400 MB de memoria de acceso aleatorio (RAM) usada en reposo entre los cuatro contenedores, por lo que un solo servidor compartido atiende a varios clientes pequeños en México o EE. UU. antes de requerir una actualización.

La tabla siguiente compara el costo actual del servidor compartido frente a opciones de servidor dedicado conforme crezca el volumen de clientes.

| Etapa de hospedaje | Especificación del servidor | USD mensuales | MXN mensuales (aprox.) | Capacidad y notas |
|---|---|---:|---:|---|
| Host compartido hoy (`firefly-iii-production-4gb`, actualizado el 2026-12-16) | 4 GB RAM, 2 vCPU, 80 GB SSD ($24 host completo; $12 incrementales sobre el host previo de 2 GB) | $12 incrementales ($24 host completo) | MXN 239 (MXN 478 completo) | Activo hoy; ~1.8–2.1 GB de RAM libre; compartido con Budget, Todo y sitios de consultoría |
| Servidor inicial dedicado (al separar el hospedaje del negocio) | Instancia Lightsail de 2 GB RAM, 2 vCPU, 60 GB SSD | $12 | MXN 239 | Suficiente para ~5–15 clientes locales pequeños al separarse de apps personales |
| Servidor dedicado de crecimiento | Instancia Lightsail de 4 GB RAM, 2 vCPU, 80 GB SSD | $24 | MXN 478 | Margen cómodo para ~20–50+ clientes pequeños con Postgres y worker |
| Snapshots automáticos de Lightsail (respaldos) | Snapshots diarios automáticos de disco | $2–$4 | MXN 40–80 | Recomendado antes de enrutar llamadas de clientes de pago; combinar con `pg_dump` nocturno |

## Inversión inicial en efectivo (inversion inicial)

Como la plataforma de software ya está construida y desplegada, el desembolso inicial cubre únicamente infraestructura, números telefónicos, saldo para llamadas de prueba y configuración de marca. El trabajo de socios y la constitución formal posterior quedan excluidos.

La siguiente tabla detalla la inversión inicial estimada para los meses 0–1 con el fin de lanzar Fumifaster y vender los primeros clientes de pago en México.

| Concepto | USD estimados | MXN estimados | Momento y estado |
|---|---:|---:|---|
| Parte del servidor Lightsail (Mes 1 + snapshots) | $14–$16 | MXN 280–320 | Activo desde el 2026-12-16 ($12 parte incremental + snapshots) |
| Saldo prepagado de Twilio (actualización inicial) | $20 | MXN 399 | Ya fondeado el 2026-12-02 (número de prueba de EE. UU. $1.15/mes activo) |
| Número local de México en Twilio + colchón de minutos | $20–$30 | MXN 399–598 | Pendiente de aprobación: número local $6.25/mes + saldo de llamadas |
| Colchón de crédito OpenAI Realtime API (piloto + 20 pruebas + demos de hotel) | $25–$50 | MXN 498–997 | Pendiente configurar límite de gasto ($5/día, tope $50/mes); rotar llave antes del 2027-01-01 |
| Nuevo dominio de marca (`.com` en Cloudflare Registrar; `.mx` opcional) | $12–$55 | MXN 239–1,096 | Pendiente [Nombre, marca y dominios](../design/naming-and-domains.md) (~$12/año `.com`; sumar ~$40/año si se compra `.mx`) |
| Correo transaccional (Resend) | $0 | MXN 0 | El plan gratuito cubre hasta 3,000 correos/mes (100/día); verificado el 2026-12-16 |
| Herramientas básicas de diseño / edición de video | $0–$20 | MXN 0–399 | Opcional (Canva/CapCut nivel gratuito o inicial) |
| **Inversión inicial total (lanzamiento bootstrap)** | **$91–$191** | **MXN 1,815–3,810** | Cubre lanzamiento en producción, piloto Fumifaster y primeras demos comerciales |

## Gasto fijo mensual frente a costos variables por cliente

Separar los costos fijos de plataforma de los costos variables por cliente muestra qué tan rápido alcanza el punto de equilibrio el negocio. Las tarifas por minuto y referencias de competidores pertenecen a [Finanzas](README.md).

La tabla siguiente resume el gasto fijo mensual de la plataforma (sin importar el número de clientes) y el costo variable por cliente mexicano activo.

| Categoría de costo | Componentes | USD mensuales | MXN mensuales |
|---|---|---:|---:|
| Gasto fijo de plataforma (bootstrap) | Incremento Lightsail compartido ($12) + snapshots ($3) + número demo EE. UU. ($1.15) + Resend ($0) + dominio amortizado ($1–$4) | $17–$20 | MXN 340–400 |
| Gasto fijo de plataforma (servidor dedicado 4 GB) | Lightsail dedicado 4 GB ($24) + snapshots ($4) + número demo ($1.15) + dominio ($4) + Resend Pro si hace falta ($0–$20) | $33–$53 | MXN 660–1,056 |
| Costo variable por cliente mexicano (150 min/mes, Básico) | Número local México ($6.25) + 150 min × $0.064 tarifa de planeación ($9.60) | $15.85 | MXN 316 |
| Costo variable por cliente mexicano (400 min/mes, Profesional) | Número local México ($6.25) + 400 min × $0.064 tarifa de planeación ($25.60) | $31.85 | MXN 635 |

Cambiar del enrutamiento por TwiML Bin ($0.0140/min) a un trunk Elastic Session Initiation Protocol (SIP) ($0.0060/min) reduce el costo de llamada en México de $0.064/min (MXN 1.28/min) a $0.056/min (MXN 1.12/min). El consumo real de OpenAI en la primera llamada de 54 segundos midió cerca de $0.025/min, muy por debajo del supuesto de planeación de $0.05/min.

## Punto de equilibrio y costos operativos de Fase 2 en México

Usando los precios provisionales de planes en [Finanzas](README.md) (después del 16% de Impuesto al Valor Agregado [IVA] y comisiones de Stripe México de 3.6% + MXN 3 + IVA):

- **Punto de equilibrio de costos fijos:** Con una contribución neta aproximada de MXN 336/mes en Básico (MXN 799) o MXN 591/mes en Profesional (MXN 1,499), **1 a 2 clientes de pago** cubren todo el servidor compartido y el gasto fijo de plataforma.
- **Con 10 clientes mexicanos de pago (mezcla promedio de MXN 1,200/mes IVA incluido):** La facturación bruta es ~MXN 12,000/mes (~$602 USD); después de IVA, Stripe, números telefónicos, minutos y un servidor dedicado de $24, la contribución neta antes de retiros de socios es de aproximadamente **MXN 4,500–5,500/mes** (mayor si el precio de entrada sube hacia MXN 999–1,999/mes, donde ya operan competidores como Vokey y Callbeat).
- **Costos diferidos de formalización en Fase 2 (no gastar antes de tener 3–5 clientes de pago):** Software mexicano de facturación Comprobante Fiscal Digital por Internet (CFDI) (~MXN 300–600/mes), soporte contable en Régimen Simplificado de Confianza (RESICO) (~MXN 1,000–2,000/mes) y constitución opcional de una Limited Liability Company (LLC) en EE. UU. ($125–$300 pago único) si se expande la facturación a EE. UU.
