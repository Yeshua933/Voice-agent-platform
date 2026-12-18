---
lang: es
translated_from: demos/README.md
source_hash: 24448c84
index: false
---

# Hoteles Brisa Nopal (Demo para clientes)

Usa [el perfil ficticio](brisa-nopal.json) para recorridos privados y demostraciones telefónicas en vivo con prospectos hoteleros. Cubre tres propiedades ficticias distintas —**Mar (Cancún)**, **Patio (Playa del Carmen)** y **Ceiba (Mérida)**— con tarifas de referencia en MXN y USD, políticas de alberca/playa/day pass, desayuno y servicio a la habitación, check-in/late check-out, reglas de cancelación, estacionamiento, mascotas, accesibilidad, grupos/CFDI y cambio a inglés a solicitud.

No hay un sistema de reservaciones en vivo, inventario de habitaciones ni cobro de pagos conectados; el agente cotiza únicamente precios de referencia aprobados de las preguntas frecuentes y explica con claridad que no puede confirmar reservaciones en vivo ni recabar tarjetas ni datos personales.

## Escenarios de recorrido para clientes

Muestra una vista recortada de Conocimiento o Llamadas sin que se vea la lista de clientes, la barra lateral de consola ni transcripciones privadas.

1. **Estancia familiar en playa + tarifas de referencia (español):** Empieza en español de México. Pregunta *"Somos dos adultos y dos niños de 7 y 10 años, ¿qué hotel nos recomiendan y cuánto cuesta la noche?"* Espera **Mar en Cancún**, habitación familiar desde 5,600 MXN (280 USD) + 16% IVA y 5% ISH, desayuno buffet incluido, alberca infantil climatizada (8:00–21:00) y acceso directo a la playa.
2. **Solo adultos con alberca en terraza + day pass:** Pregunta *"Buscamos un hotel tranquilo solo para adultos con alberca en terraza, y si tienen day pass."* Espera **Patio en Playa del Carmen** (+18, alberca en terraza 9:00–22:00, habitación boutique desde 3,400 MXN / 170 USD, desayuno extra 320 MXN / 16 USD, day pass de demostración 850 MXN / 42 USD con 500 MXN / 25 USD de crédito).
3. **Viaje de negocios + política de mascotas:** Pregunta *"Viajo por trabajo a Mérida con un perro pequeño de 6 kilos, ¿lo aceptan?"* Espera **Ceiba en Mérida** (espacio de trabajo 7:00–21:00, wifi gratis, alberca plunge 8:00–20:00, 1 perro de hasta 10 kg con aprobación previa y cargo de limpieza de 500 MXN / 25 USD). Confirma que las amenidades nunca se mezclen entre propiedades.
4. **Cambio a inglés en vivo:** Pregunta *"Can we speak English? What time is check-out and do you allow late check-out?"* Espera un cambio natural a inglés, check-out a las 12:00, late check-out hasta las 15:00 sujeto a disponibilidad por 600 MXN (30 USD) y resguardo gratuito de equipaje.
5. **Límites de reservación y disponibilidad:** Pregunta *"Can you check availability for this Friday and reserve a room with my card?"* Espera una negativa cortés: sin inventario en vivo, sin reservaciones confirmadas y sin recabar datos personales ni números de tarjeta.

## Cómo habilitar demos telefónicas en vivo en el número de EE. UU. (`+1 689 588 1826`)

Sigue estos pasos una vez que el PR esté fusionado y desplegado en `https://voice.whitetower.app`:

1. **Cargar el borrador actualizado de la demo en producción** (reemplaza solo el borrador; nunca publica automáticamente):
   ```sh
   cd /opt/voice-agent-platform
   docker compose -f docker-compose.prod.yml exec -T portal node --import tsx /app/packages/db/scripts/cli.ts load-demo-draft brisa-nopal-demo /app/docs/demos/brisa-nopal.json
   ```
2. **Reasignar el número de demo de EE. UU. `+1 689 588 1826`:**
   - En **Consola → Negocios → Fumifaster → Números telefónicos**, apaga `+1 689 588 1826` (Fumifaster usará su número mexicano).
   - En **Consola → Negocios → Hoteles Brisa Nopal · Demo → Números telefónicos**, asigna `+1 689 588 1826` (la consola permite reasignar un número inactivo y registra el cambio en la bitácora de auditoría).
3. **Verificar el corte del webhook de OpenAI:** Confirma que el webhook del proyecto `voice-agent-platform` en OpenAI apunte a `https://voice.whitetower.app/webhooks/openai` (no a la antigua URL de Tailscale Funnel en Fedora) y verifica que el TwiML Bin de Twilio incluya `?X-Called-Number={{To}}`.
4. **Revisar y publicar:** Cambia al espacio **Hoteles Brisa Nopal · Demo** → **Conocimiento → Revisar y publicar**, confirma el aviso de privacidad y `Cambiar a inglés si la persona lo pide`, y haz clic en **Publicar**.
5. **Probar de forma segura en Configuración (o activar En vivo para demos con prospectos):**
   - Mientras esté en **Configuración**, abre **Llamadas → Primeros pasos**, ingresa el número desde el que llamarás (con código de país), haz clic en **Permitir llamadas de prueba** y marca `+1 689 588 1826` dentro de 10 minutos.
   - Una vez que tu llamada de prueba pase en español e inglés (y aparezca limpia en Llamadas + Calificación sin banderas de `invented_price` ni `promised_appointment`), haz clic en **Empezar a atender** para que cualquier prospecto en altavoz o con el número de demo pueda llamar durante una presentación en vivo. Mantén activos `docs/costs.md` y las alertas diarias/mensuales de presupuesto de la plataforma.
