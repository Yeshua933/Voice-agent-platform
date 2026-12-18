---
lang: es
translated_from: business/README.md
source_hash: 0e1ab801
index: false
---

# Modelo de negocio del agente de voz

**En una línea:** Ejecutar un piloto controlado de bajo volumen en el negocio de fumigación de 7 años de mi hermano en Playa del Carmen (Fumifaster) y después expandirnos hacia sus relaciones actuales con hoteles y negocios locales en México y bilingües en Estados Unidos, con su esposa apoyando en marketing y operaciones.

**Arriba:** [Mapa del proyecto](../README.md).

**Estado (2026-12-17):** El equipo operativo está formado por Yeshua, su hermano y la esposa de su hermano. El sitio en vivo corre en `voice.whitetower.app`; los precios finales, porcentajes de participación y acuerdos legales formales siguen pendientes antes de cobrar a clientes de pago. Revisar antes de 2027-02-15.

## Fundadores y responsabilidades operativas

El equipo combina ingeniería de plataforma desde Estados Unidos con un negocio operando desde hace 7 años en Playa del Carmen y relaciones de confianza con hoteles. La tabla define el frente principal y el rol en el portal de cada persona.

| Persona | Ubicación | Rol | Responsabilidades principales | Acceso en el portal ([PR #71](../technical/production-readiness.md#business-partner-access)) |
|---|---|---|---|---|
| Yeshua | Estados Unidos | Socio técnico y dueño de la plataforma | Ingeniería, hosting en Lightsail, infraestructura OpenAI/Twilio/Resend, seguridad, controles de costos y aprobaciones finales | `Platform owner` (consola completa y aprobaciones) |
| Hermano | Playa del Carmen, México | Socio comercial y líder de ventas | Ventas locales aprovechando la reputación de 7 años de Fumifaster y su relación actual con hoteles, validación del piloto y operación con clientes en México | `Business Partner` en Console → Team (correo individual; rol opcional en el equipo de Fumifaster) |
| Esposa del hermano | Playa del Carmen, México | Soporte de marketing y operaciones | Videos y presentaciones de marketing, redes sociales, preparación de Knowledge/FAQs de clientes, revisión de transcripciones y gestión de seguimientos | `Business Partner` en Console → Team (correo individual, si apoya múltiples negocios) o rol exclusivo de Fumifaster en Settings → Team |

Los porcentajes de participación, compensación, gastos, propiedad intelectual, salida de socios y estructura legal/fiscal permanecen abiertos; documentar el acuerdo antes de aceptar clientes de pago.

## Estrategia de piloto y salida al mercado

Usa Fumifaster primero como un **piloto controlado de bajo volumen**, desviando solo una pequeña fracción de llamadas (como llamadas de prueba seleccionadas o llamadas no contestadas/fuera de horario) en lugar de exponer desde el día 1 toda la línea telefónica de 7 años. En paralelo, aprovecha la confianza ya construida con hoteles de Playa del Carmen y el recorrido ficticio de [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) para presentar el servicio a hoteles y dueños de negocios locales.

Prioriza negocios donde perder una llamada cuesta lo suficiente como para justificar una mensualidad. Fumifaster es el primer piloto; los siguientes segmentos son objetivos candidatos basados en relaciones locales existentes.

| Segmento | Flujo candidato | Ventaja comercial |
|---|---|---|
| Control de plagas y servicios a domicilio (Fumifaster primero) | Consultas de cotización y captura de devolución de llamada con volumen controlado | Negocio propio con 7 años operando en Playa del Carmen; prueba segura en el mundo real |
| Hoteles y hospitalidad boutique | Dudas 24/7 de huéspedes en español/inglés, amenidades, check-in, mascotas y desayuno | Mi hermano ya atiende hoteles en Playa del Carmen; demo de [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) lista |
| Operadores turísticos y renta de autos | Consultas de disponibilidad, atención bilingüe a turistas y prospectos para devolver llamada | Alto valor por llamada perdida y fuerte necesidad de inglés bajo pedido |
| Administradores de propiedades y bienes raíces | Calificar prospectos bilingües y registrar solicitudes de devolución de llamada | Ticket alto por cada consulta recuperada |
| Restaurantes con alto volumen telefónico | Horarios, ubicación, menú y consultas de grupos (integración con POS diferida) | Llamadas perdidas frecuentes en horas pico |
| Clínicas | Solo consultas administrativas de agenda (requiere controles de privacidad) | Alto valor por cita; mantener fuera de Fase 1 hasta verificar cumplimiento |

Evita negocios muy pequeños con poco tráfico telefónico a menos que la economía medida lo justifique. El socio comercial debe entrevistar a contactos en hoteles y negocios locales sobre volumen de llamadas, llamadas perdidas, clientes que hablan inglés, software actual y disposición de pago.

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
