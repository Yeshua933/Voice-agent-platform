---
lang: es
translated_from: operations/pilots/README.md
source_hash: cd1d0050
index: false
---

# Pilotos y demostraciones del agente de voz

**En una línea:** Fumifaster es el primer piloto con cliente real. La cadena hotelera es una demostración ficticia independiente.

**Arriba:** [Operaciones](../README.md) · [Mapa del proyecto](../../README.md).

**Estado (2026-12-17)** — La primera llamada en sandbox pasó. El [lanzamiento de Fumifaster](fumifaster/go-live.md) sigue bloqueado antes de activar desvío de clientes reales.

Abre [Piloto Fumifaster](fumifaster/README.md) para alcance, contexto y pruebas. Mantén separados los datos aprobados de cada negocio y nunca guardes datos personales de clientes en el Vault.

## Demostración de cadena hotelera

**2026-12-17 (actualizado tras PR #73–#76)** — [Hoteles Brisa Nopal · Demo](https://voice.whitetower.app/console/businesses/brisa-nopal-demo) es un espacio privado en producción para presentaciones a clientes. La verificación en producción confirmó modo Setup, suscripción Piloto de cortesía, un dueño fundador, un **borrador cargado con 20 preguntas frecuentes** (vía `load-demo-draft`, cubriendo tarifas de referencia MXN/USD, albercas/playa/day pass, desayuno/room service, check-in/late check-out, cancelación, estacionamiento, mascotas, accesibilidad, grupos/CFDI e inglés bajo pedido) y un **Dashboard de Demo de Hotel** preconfigurado con 4 tarjetas de referencia rápida. El [perfil y guía de recorrido](https://github.com/Yeshua933/Voice-agent-platform/tree/main/docs/demos) contienen únicamente datos ficticios. Siguiente paso para llamadas telefónicas demo en vivo: desactivar `+1 689 588 1826` en Fumifaster, asignarlo a `brisa-nopal-demo`, publicar el borrador y ejecutar una llamada de prueba en español e inglés.

| Hotel | Pregunta de ejemplo | Distinción esperada |
|---|---|---|
| Mar · Cancún | Dos adultos y dos niños de 7 y 10 años | Habitación familiar y desayuno incluido |
| Patio · Playa del Carmen | Un viaje tranquilo para dos adultos | Solo adultos, alberca en terraza, desayuno aparte |
| Ceiba · Mérida | Viaje de trabajo con un perro pequeño | Área de trabajo, un perro de hasta 10 kg con autorización previa |

Inicia en español mexicano y después pide continuar en inglés. Knowledge → Agent y el asistente Setup ofrecen inglés bajo pedido para perfiles en español primero. El [PR #72](https://github.com/Yeshua933/Voice-agent-platform/pull/72) mantiene la opción apagada por defecto; el borrador de esta demo la habilita. Pide hacer una reservación y confirma que el asistente explique que no tiene inventario en vivo sin cobrar ni solicitar datos personales del huésped.

Usa el recorrido sin conexión y los clips guionados y etiquetados para presentaciones. No contienen llamadas reales ni imágenes de la consola administrativa. Nunca muestres la lista de clientes, enlaces de acceso ni transcripciones privadas. No existe todavía línea demo pública, integración de reservas, grabación de audio bilingüe en vivo ni publicación en redes. Antes de una llamada real, verifica el aviso hablado, usa un destino de prueba independiente, publica la versión aprobada, restringe números de prueba y revisa el cambio de idioma, la calidad de transcripción y las respuestas específicas por propiedad.
