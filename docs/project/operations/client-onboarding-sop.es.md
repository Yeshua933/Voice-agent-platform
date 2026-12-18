---
lang: es
translated_from: operations/client-onboarding-sop.md
source_hash: dd5cad4c
index: false
---

# SOP de onboarding de clientes

**En una línea:** Llevar un negocio nuevo desde el descubrimiento inicial hasta la atención controlada de llamadas en vivo en cinco etapas con compuertas, para que la recepcionista IA nunca conteste una línea real con datos sin verificar.

**Arriba:** [Operaciones](README.md) · [Mapa del proyecto](../README.md).

**Estado (2026-12-17):** Procedimiento operativo estándar alineado al asistente de configuración (Setup) del portal, al flujo `Console -> Approvals` y al checklist de Primeros Pasos en `/dashboard`; validar de punta a punta durante el piloto controlado de Fumifaster. Revisar antes de 2027-02-15.

## Etapa 1: Descubrimiento y levantamiento

1. Recopilar datos verificados directamente con el dueño del negocio: horarios, dirección/zona de cobertura, las 10–20 preguntas más frecuentes de sus clientes, límites de precios o cotizaciones, reglas de escalamiento y si sus clientes requieren inglés bajo pedido.
2. Confirmar con el cliente el texto exacto del aviso hablado de IA y privacidad ([Privacidad y consentimiento de llamadas](../legal/privacy-and-call-consent.md)).
3. Confirmar si el cliente arrancará con un **piloto controlado de bajo volumen** (llamadas seleccionadas o desvío únicamente cuando no contestan o fuera de horario) antes de desviar su línea principal.

## Etapa 2: Configuración del portal y borrador de Knowledge

1. Crear el negocio en `Console -> Businesses` (o enviar una propuesta de onboarding como socio en `Console -> Approvals`).
2. Invitar al dueño del cliente (y a su equipo) con correos individuales para que cada persona establezca su propia contraseña.
3. Capturar datos del negocio, preguntas frecuentes, saludo, horarios y límites en el asistente Setup / borrador de Knowledge, y elegir la plantilla del `/dashboard` del cliente (`Standard`, `Hotel / Hospitality` o `Home services`).
4. Revisar el borrador contra los límites de Fase 1: eliminar cualquier promesa de reservaciones automáticas, cobros o envíos por WhatsApp ([Resumen de la plataforma](../product/platform-overview.md)).

## Etapa 3: Línea telefónica y revisión técnica

1. Asignar un número verificado de Twilio (línea demo de EE. UU. o número local mexicano aprobado con expediente regulatorio).
2. El admin técnico (`platform_owner`) revisa y publica el borrador de Knowledge y confirma la asignación del número telefónico.
3. Mantener el negocio en modo `Setup` (que acepta llamadas únicamente del número de prueba autorizado durante 10 minutos) hasta que las pruebas pasen.

## Etapa 4: Llamadas de prueba controladas y salida a producción (Go Live)

1. Realizar al menos 5–10 llamadas de prueba realistas cubriendo preguntas normales, preguntas fuera de alcance, captura de devolución de llamada y (si está habilitado) el cambio de español a inglés.
2. Inspeccionar transcripciones, calificaciones de calidad y tarjetas en el Tablero de Seguimientos dentro de `/dashboard` y `/calls`.
3. Una vez que al menos una llamada de prueba completada pase sobre la versión publicada y el dueño del cliente dé su visto bueno, pasar el negocio a `Live` y activar el desvío para la porción de tráfico acordada.

## Etapa 5: Revisión de la primera semana

1. Revisar transcripciones y preguntas sin respuesta a las primeras 48 horas y nuevamente en el Día 7.
2. Agregar las preguntas faltantes como nuevo borrador, confirmar con el dueño del cliente y revisión técnica, y publicar.
3. Confirmar que el equipo del cliente esté cerrando seguimientos abiertos todos los días y sepa abrir `/help` para guías de autoservicio.

## Relacionado

- [Checklist de lanzamiento de Fumifaster](pilots/fumifaster/go-live.md)
- [Pruebas de Fumifaster](pilots/fumifaster/testing.md)
- [Privacidad y consentimiento de llamadas](../legal/privacy-and-call-consent.md)
