---
lang: es
translated_from: legal/privacy-and-call-consent.md
source_hash: 61b0875f
index: false
---

# Privacidad, consentimiento de llamadas y cumplimiento telefónico

**En una línea:** Exigir un aviso hablado de IA y privacidad al inicio de cada llamada en vivo, recopilar solo los datos mínimos para devolver llamadas y completar el registro telefónico y la revisión legal en México antes de escalar clientes de pago.

**Arriba:** [Legal y cumplimiento](README.md) · [Mapa del proyecto](../README.md).

**Estado (2026-12-17):** Checklist operativo preparado para el piloto de Fumifaster y demos iniciales de hoteles; es una guía operativa y no asesoría legal formal. Revisar el *Aviso de Privacidad* y el contrato con clientes con un abogado en México antes de cobrar a clientes externos. Revisar antes de 2027-02-15.

## Aviso hablado en llamadas en vivo (Compuerta H2)

Cada línea comercial en vivo debe informar con claridad en el saludo inicial (en español y en inglés cuando cambie de idioma) que:

1. Un asistente virtual con inteligencia artificial está atendiendo en nombre del negocio.
2. La llamada puede transcribirse o registrarse para que el negocio dé seguimiento con precisión.
3. Quien llama no debe compartir datos personales sensibles (números de tarjeta, CURP/RFC, identificaciones oficiales ni datos médicos) por teléfono.

No activar el desvío en vivo de ningún cliente hasta que el dueño del negocio apruebe el texto exacto del aviso hablado en el asistente de configuración ([SOP de onboarding de clientes](../operations/client-onboarding-sop.md)).

## Checklist de privacidad y telefonía en México

La tabla resume las áreas clave de cumplimiento para operar recepcionistas telefónicas con IA en México (y demos bilingües México/EE. UU.).

| Área | Requisito operativo | Estado actual |
|---|---|---|
| **LFPDPPP en México (*Aviso de Privacidad*)** | Cada negocio cliente actúa como responsable del tratamiento de los datos de quienes le llaman; publicar un aviso de privacidad claro que cubra transcripciones y datos de contacto para seguimiento. | Abierto — redactar y revisar con abogado antes de lanzar planes de pago |
| **Minimización de datos** | Guardar únicamente nombre de quien llama, teléfono de devolución y resumen breve de la consulta. Nunca copiar transcripciones sin filtrar ni datos personales de clientes en este Vault. | Aplicado operativamente; mantener el Vault libre de datos personales |
| **Sectores sensibles (clínicas/salud)** | Mantener flujos clínicos o médicos fuera de Fase 1 hasta verificar controles regulatorios y de privacidad. | Fuera de alcance en Fase 1 ([Modelo de negocio](../business/README.md)) |
| **Número local mexicano en Twilio** | Comprar un número local mexicano requiere un *Regulatory Bundle* aprobado por Twilio (identidad del negocio y comprobante de domicilio en México). | Pendiente de confirmación conjunta de ambos cofundadores ([Lanzamiento Fumifaster](../operations/pilots/fumifaster/go-live.md#get-the-mexican-number)) |
| **Contrato con clientes y facturación CFDI** | Definir alcance del servicio, expectativas de disponibilidad, cobro de excedentes y facturación CFDI / Stripe en México antes de cobrar a clientes de pago (Compuerta G2). | Abierto — obligatorio antes del primer cliente de pago ([Hoja de ruta](../ROADMAP.md)) |

## Relacionado

- [SOP de onboarding de clientes](../operations/client-onboarding-sop.md)
- [Preparación para producción](../technical/production-readiness.md)
- [Hoja de ruta](../ROADMAP.md)
