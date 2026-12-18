---
lang: es
translated_from: business/README.md
source_hash: ab1350af
index: false
---

# Modelo de negocio del agente de voz

**En una línea:** Ejecutar un piloto controlado de bajo volumen en Fumifaster (el negocio de fumigación de 7 años operado en Playa del Carmen por nuestro cofundador en México) y después expandirnos hacia sus relaciones actuales con hoteles y negocios locales en México y bilingües en Estados Unidos, con soporte dedicado de marketing y operaciones.

**Arriba:** [Mapa del proyecto](../README.md).

**Estado (2026-12-18):** Sociedad cofundadora equitativa 50/50 que combina ingeniería desde Estados Unidos con operación comercial en Playa del Carmen y soporte dedicado de marketing/operaciones. El sitio en vivo corre en `voice.whitetower.app`; los precios finales y acuerdos formales legales/fiscales se documentarán antes de cobrar a clientes de pago. Revisar antes de 2027-02-15.

## Cofundadores y responsabilidades operativas

Los dos cofundadores comparten **propiedad equitativa 50/50** del negocio, combinando ingeniería de plataforma desde Estados Unidos con un negocio operando desde hace 7 años en Playa del Carmen y relaciones de confianza con hoteles. La tabla define el frente operativo y el nivel de acceso técnico en el portal para cada persona.

| Persona | Ubicación | Rol | Responsabilidades principales | Acceso técnico en el portal ([PR #71](../technical/production-readiness.md#business-partner-access)) |
|---|---|---|---|---|
| **Yeshua** | Estados Unidos | **Cofundador — Tecnología y Producto** | Ingeniería, hosting en Lightsail, infraestructura OpenAI/Twilio/Resend, seguridad, controles de costos y revisiones técnicas de producción | `Admin técnico` (rol de sistema `platform_owner` — resguardo de servidores y despliegues, no propiedad única del negocio) |
| **Cofundador en Playa del Carmen** | Playa del Carmen, México | **Cofundador — Dirección Comercial y Operaciones México** | Estrategia comercial, ventas locales aprovechando la reputación de 7 años de Fumifaster y sus relaciones actuales con hoteles, validación del piloto y operación con clientes en México | `Cofundador / Socio` (rol `partner` en Console → Team; rol opcional en el equipo de Fumifaster) |
| **Líder de Marketing y Operaciones** | Playa del Carmen, México | **Marketing y Operaciones** | Videos y presentaciones de marketing, redes sociales, preparación de Knowledge/FAQs de clientes, revisión de transcripciones y gestión de seguimientos | `Cofundador / Socio` (rol `partner` si apoya múltiples negocios) o rol exclusivo de Fumifaster en Settings → Team |

Los dos cofundadores son socios **50/50** del negocio; la estructura formal legal/fiscal, compensación, gastos, propiedad intelectual y reglas de salida se documentarán por escrito antes de aceptar clientes de pago.

## Estrategia de piloto y salida al mercado

Usa Fumifaster primero como un **piloto controlado de bajo volumen**, desviando solo una pequeña fracción de llamadas (como llamadas de prueba seleccionadas o llamadas no contestadas/fuera de horario) en lugar de exponer desde el día 1 toda la línea telefónica de 7 años. En paralelo, aprovecha la confianza ya construida con hoteles de Playa del Carmen y el recorrido ficticio de [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) para presentar el servicio a hoteles y dueños de negocios locales.

Prioriza negocios donde perder una llamada cuesta lo suficiente como para justificar una mensualidad. Fumifaster es el primer piloto; los siguientes segmentos son objetivos candidatos basados en relaciones locales existentes.

| Segmento | Flujo candidato | Ventaja comercial |
|---|---|---|
| Control de plagas y servicios a domicilio (Fumifaster primero) | Consultas de cotización y captura de devolución de llamada con volumen controlado | Negocio propio con 7 años operando en Playa del Carmen; prueba segura en el mundo real |
| Hoteles y hospitalidad boutique | Dudas 24/7 de huéspedes en español/inglés, amenidades, check-in, mascotas y desayuno | Relaciones existentes y de confianza atendiendo hoteles en Playa del Carmen; demo de [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) lista |
| Operadores turísticos y renta de autos | Consultas de disponibilidad, atención bilingüe a turistas y prospectos para devolver llamada | Alto valor por llamada perdida y fuerte necesidad de inglés bajo pedido |
| Administradores de propiedades y bienes raíces | Calificar prospectos bilingües y registrar solicitudes de devolución de llamada | Ticket alto por cada consulta recuperada |
| Restaurantes con alto volumen telefónico | Horarios, ubicación, menú y consultas de grupos (integración con POS diferida) | Llamadas perdidas frecuentes en horas pico |
| Clínicas | Solo consultas administrativas de agenda (requiere controles de privacidad) | Alto valor por cita; mantener fuera de Fase 1 hasta verificar cumplimiento |

Evita negocios muy pequeños con poco tráfico telefónico a menos que la economía medida lo justifique. El cofundador comercial lidera entrevistas de descubrimiento con contactos en hoteles y negocios locales sobre volumen de llamadas, llamadas perdidas, clientes que hablan inglés, software actual y disposición de pago.

## Paquetes de servicio propuestos

Son hipótesis de alcance, no ofertas publicadas ni precios finales en pesos mexicanos (MXN).

| Paquete | Alcance |
|---|---|
| Básico | Recepcionista IA, preguntas frecuentes aprobadas, español primero con opción de inglés bajo pedido, portal en vivo y Tablero de Seguimientos, minutos incluidos |
| Profesional | Básico más mayor bolsa de minutos e integraciones futuras de calendario o mensajería una vez verificadas |
| Avanzado | Profesional más flujos personalizados y configuraciones multipropiedad; se cotiza aparte |

No vender reservaciones automáticas, WhatsApp ni integraciones con PMS/POS hasta verificar esas fases ([Preparación para producción](../technical/production-readiness.md)). Las cuotas de alta, mensualidades y minutos excedentes dependen de [Finanzas](../financials/README.md) y [Costos de servidor e inversión inicial](../financials/startup-investment-and-server-costs.md).

## Dominios comerciales relacionados

La tabla dirige a cada dominio comercial, de marca y de producto dentro de este proyecto.

| Tema | Nota dueña |
|---|---|
| Cómo elegir los precios de paquetes, niveles, excedentes y complementos | [Cómo elegir los precios correctos de los paquetes](choosing-package-prices.md) |
| Comparativa de competidores de recepcionistas IA en México y Estados Unidos | [Competencia en México y Estados Unidos](competition-mexico-and-us.md) |
| Oferta de producto, costo contra valor, guiones de video y guía de presentación de Hoteles Brisa Nopal | [Presentación a clientes y oferta](../marketing/client-presentation-and-offering.md) |
| Selección de nombre bilingüe para México y Estados Unidos, tema visual y dominio | [Nombre, marca y dominios](../design/naming-and-domains.md) |
| Capacidades actuales en producción y límites de Fase 1 | [Resumen de la plataforma](../product/platform-overview.md) |
| Costos de servidor, inversión inicial y presupuesto de arranque en México | [Inversión inicial, costos de servidor y presupuesto México](../financials/startup-investment-and-server-costs.md) |
