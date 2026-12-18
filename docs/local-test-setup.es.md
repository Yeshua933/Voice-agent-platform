---
lang: es
translated_from: local-test-setup.md
source_hash: db64ddae
index: false
reviewed: 2026-12-03
---

# Configuración local de pruebas telefónicas

Cómo ejecutar el agente de voz de Fumifaster en la computadora Fedora y alcanzarlo con una llamada telefónica real, usando LastPass para secretos, Tailscale Funnel para la URL pública y un número Twilio conectado mediante un TwiML Bin. Depende del [README del proyecto](../README.md); los precios están en [costs.md](costs.md).

**Estado (2026-12-03):** todos los pasos están **hechos y verificados**. La primera llamada real del 2026-12-03 pasó por Twilio, OpenAI, el agente, Postgres, el portal y el trabajo de evaluación; ver [Primera llamada real](#primera-llamada-real-2026-12-03). Ejecuta el agente desde el código actual (paso 4), no desde el checkout original del prototipo.

## Cómo fluye una llamada de prueba

El audio viaja directo entre Twilio y OpenAI; esta app solo recibe el webhook firmado, acepta la llamada y envía el saludo.

```mermaid
sequenceDiagram
    autonumber
    participant Caller as Teléfono llamante
    participant Twilio as Número Twilio
    participant OpenAI as OpenAI Realtime (SIP)
    participant Funnel as Tailscale Funnel
    participant App as Agente de voz (puerto 3100)
    Caller->>Twilio: Llama a +1 689 588 1826
    Twilio->>OpenAI: TwiML Bin marca sip:proj_…@sip.api.openai.com
    OpenAI->>Funnel: POST /webhooks/openai (firmado, realtime.call.incoming)
    Funnel->>App: Reenvía a 127.0.0.1:3100
    App->>App: Verifica firma con OPENAI_WEBHOOK_SECRET
    App->>OpenAI: Acepta llamada con instrucciones en español
    App->>OpenAI: WebSocket sideband: envía saludo
    OpenAI-->>Caller: Agente habla español (audio Twilio ⇄ OpenAI)
```

Fuente editable: [call-flow.mmd](call-flow.mmd). Los pasos 1–2 son configuración de Twilio; los pasos 3–8 están implementados en `apps/agent/src/server.ts`. Todo se ejercitó en la primera llamada real del 2026-12-03. No se muestra en el diagrama: el agente también guarda la llamada y cada línea de transcripción en Postgres, el portal las muestra en vivo y el worker califica la llamada al colgar.

## Cuentas e identificadores

Esta tabla lista los identificadores no secretos usados en la configuración. Los secretos viven únicamente en LastPass y `.env`.

| Concepto | Valor | Dónde vive |
|---|---|---|
| Proyecto OpenAI | `voice-agent-platform` (`proj_enxLaTYwHycKivYo8RXQWZNd`) | platform.openai.com → Settings → Project |
| Webhook OpenAI | `voice-agent-platform`, evento `realtime.call.incoming` | Project settings → Webhooks |
| URL pública del webhook | `https://fedora.tail9f0e17.ts.net/webhooks/openai` | Tailscale Funnel → `127.0.0.1:3100` |
| Dirección SIP para Twilio | `sip:proj_enxLaTYwHycKivYo8RXQWZNd@sip.api.openai.com;transport=tls` | TwiML Bin `voice-agent-openai-sip` |
| Número telefónico de prueba | +1 689 588 1826 (Orlando, local EE. UU., $1.15/mes) | Twilio → Phone Numbers; "A call comes in" → TwiML Bin `voice-agent-openai-sip` |
| Entradas en LastPass | `Voice Agent/OPENAI_API_KEY`, `Voice Agent/OPENAI_WEBHOOK_SECRET` (valor en el campo password) | Bóveda LastPass |
| Cuenta Twilio | Actualizada (de pago) el 2026-12-02; perfil individual; $20 prepagados. Recarga automática sin confirmar. | console.twilio.com → Billing |

## Prerrequisitos

- Node.js 22+ y npm.
- CLI de LastPass (`lpass`), con sesión iniciada: `lpass login --trust <tu-correo>`.
- Tailscale en esta computadora, con Funnel habilitado para el tailnet (hecho el 2026-12-02). Los comandos de Funnel requieren `sudo` salvo que hayas ejecutado `sudo tailscale set --operator=$USER`.
- Una llave API de OpenAI con acceso a `gpt-realtime-2.1-mini`. La llave actual **vence el 2027-01-01**.

## Pasos

1. **Guardar secretos en LastPass** (hecho). Cada comando solicita el valor de forma interactiva para no dejarlo en el historial de shell.

   ```bash
   lpass add --sync=now --password "Voice Agent/OPENAI_API_KEY"
   lpass add --sync=now --password "Voice Agent/OPENAI_WEBHOOK_SECRET"
   ```

   Esperado: `lpass ls "Voice Agent"` muestra exactamente esas dos entradas. El secreto del webhook comienza con `whsec_` y OpenAI solo lo muestra una vez.

2. **Instalar y probar** (hecho).

   ```bash
   npm install
   npm test
   ```

   Esperado: `# pass 3`, `# fail 0`.

3. **Generar `.env` desde LastPass** (hecho). Otra app usa el puerto 3000 en esta computadora, por lo que el agente usa el **3100**.

   ```bash
   umask 077 && {
     echo "OPENAI_API_KEY=$(lpass show --password 'Voice Agent/OPENAI_API_KEY')"
     echo "OPENAI_WEBHOOK_SECRET=$(lpass show --password 'Voice Agent/OPENAI_WEBHOOK_SECRET')"
     echo "OPENAI_REALTIME_MODEL=gpt-realtime-2.1-mini"
     echo "PORT=3100"
   } > .env
   ```

   Esperado: `.env` tiene permisos `-rw-------` y `git check-ignore .env` imprime `.env`.

4. **Iniciar la base de datos, el agente y el trabajo de evaluación** (hecho el 2026-12-03). Corren desde una terminal o sesión, **no como servicio**, así que vuelve a arrancarlos tras reiniciar. Usa un checkout del `main` actual. El checkout original en `~/Projects/Apps/voice-agent-platform` seguía en el primer prototipo el 2026-12-03; esa versión contesta llamadas pero no guarda nada en base de datos ni portal. En esta máquina el worktree `~/Projects/.worktrees/Voice-agent-platform` está actualizado; su `.env` necesita las tres líneas `OPENAI_*` del paso 3.

   ```bash
   cd ~/Projects/.worktrees/Voice-agent-platform
   npm run db:up
   PORT=3100 npm run dev -w apps/agent
   ```

   En una segunda terminal, para calificar y resumir llamadas:

   ```bash
   cd ~/Projects/.worktrees/Voice-agent-platform
   npm run worker
   ```

   Esperado: `Listening on port 3100` y `Scoring worker started (reviewer: fake-reviewer-v1)`. `curl localhost:3100/health` devuelve `{"status":"ok"}`. El portal (`npm run dev -w apps/portal`, `http://127.0.0.1:3300`) muestra llamadas en vivo.

5. **Abrir la URL pública con Tailscale Funnel** (hecho). La configuración sobrevive reinicios.

   ```bash
   sudo tailscale funnel --bg 3100
   tailscale funnel status
   ```

   Esperado: `https://fedora.tail9f0e17.ts.net (Funnel on)` → `proxy http://127.0.0.1:3100`. Una solicitud de prueba sin firma es rechazada, lo que prueba que la URL responde:

   ```bash
   curl -X POST https://fedora.tail9f0e17.ts.net/webhooks/openai -d '{}'
   ```

   Esperado: `Invalid webhook` (HTTP 400). Apágalo con `sudo tailscale funnel --bg 3100 off`.

6. **Obtener un número Twilio** (configurado el 2026-12-02). La cuenta se actualizó a pago, así que no hay aviso de prueba en inglés y cualquier teléfono puede llamar. Número: **+1 689 588 1826** (clave lada 689 de Orlando, $1.15/mes).

7. **Conectar el número a OpenAI** (hecho; encabezado agregado y verificado el 2026-12-03).
   - **TwiML Bin (en uso).** El TwiML Bin `voice-agent-openai-sip` contiene el XML siguiente y es el manejador "A call comes in" del número. Un TwiML Bin es un bloque pequeño de instrucciones hospedado por Twilio.

     ```xml
     <?xml version="1.0" encoding="UTF-8"?><Response><Dial><Sip>sip:proj_enxLaTYwHycKivYo8RXQWZNd@sip.api.openai.com;transport=tls?X-Called-Number={{To}}</Sip></Dial></Response>
     ```

     El agente elige el negocio según el número marcado. Con un TwiML Bin, el encabezado SIP `To` apunta a OpenAI y no al número de Twilio, por lo que `?X-Called-Number={{To}}` añade el número marcado como encabezado personalizado; Twilio rellena `{{To}}`. Si el log del agente muestra `Rejecting call rtc_…: unknown called number`, el encabezado no llegó.

     Al editar el bin, revisa el final del contenido: el editor de Twilio autocierra etiquetas al escribir, lo cual una vez dejó `</Response>>` y provocó "Your TwiML syntax is invalid". El editor muestra **Valid Voice TwiML** cuando es correcto.

   - La página de números muestra "Compliance required: Complete A2P registration". Eso aplica únicamente a mensajes SMS; el número figura como **Voice enabled** y las llamadas funcionan.

   - **Elastic SIP Trunk (planeado, sigue vigente).** La configuración de trunk del README: un trunk con esa dirección SIP como origination URI y el número adjunto. Úsalo después si el TwiML Bin resulta limitante.

8. **Hacer la llamada de prueba** (hecho el 2026-12-03). Con los pasos 4 y 5 activos, abre `http://127.0.0.1:3300/calls` con `owner@fumifaster.test`, llama al `+1 689 588 1826` y pregunta en español por servicios, horarios y un precio. Esperado: saludo en español de "el asistente virtual de Fumifaster"; rechaza inventar precios y remite al número publicado. El log muestra `Accepted call rtc_… for tenant fumifaster`, `greeting completed` y `ended`; la llamada aparece en vivo en el portal con su transcripción y el worker registra `Scored call …` segundos después de colgar.

## Primera llamada real (2026-12-03)

Primera llamada real con el código actual, en revisión `6ad2306` (portal P6) en Fedora, llamando desde un teléfono real al número de Twilio. Evidencia: logs del agente y worker, y filas en `calls`, `transcript_lines` y `score_jobs`.

| Parte | Esperado | Observado |
|---|---|---|
| Twilio → OpenAI → webhook | Llamada aceptada para Fumifaster | `Accepted call rtc_u0_… for tenant fumifaster`: llegó el encabezado `X-Called-Number` |
| Saludo | Saludo en español | `greeting completed`; "Hola, gracias por llamar a Fumifaster. Soy el asistente virtual…" |
| Transcripción | Ambos lados guardados en orden | 5 líneas (3 agente, 2 llamante), mostradas en vivo en el portal |
| Privacidad | Llamante guardado como últimos 4 dígitos | Guardado enmascarado |
| Pregunta de horario | Horario publicado | Dio lunes a sábado, 7:00–20:00, según horario publicado |
| Pregunta de precio | Rechaza inventar precio | Dijo no tener precios publicados y no los inventó; dio el teléfono del negocio |
| Fin de llamada | Llamada marcada terminada | Terminó tras 54 s |
| Evaluación | Calificación en segundos | Calificación 73 por el revisor simulado, ~0.2 s después de colgar |

Hallazgo en la llamada: el agente comenzaba cada respuesta con "Soy el asistente virtual de Fumifaster", lo que sonaba repetitivo. Las instrucciones deben indicar que solo se presente en el saludo.

## Solución de problemas

| Síntoma | Causa | Solución |
|---|---|---|
| `lpass show` dice "Could not find specified account(s)" | Entrada guardada con otro nombre | `lpass ls "Voice Agent"` y usar el nombre o ID listado |
| `lpass add` abre nano | Faltó la bandera `--password` y abre toda la entrada | Pegar el valor, luego Ctrl+X, Y, Enter |
| `EADDRINUSE :::3000` | Otra app usa el puerto 3000 | Configurar `PORT=3100` en `.env` |
| "Funnel is not enabled on your tailnet" | Funnel no habilitado en el admin de Tailscale | Abrir el enlace impreso y hacer clic en **Enable Funnel** |
| "Access denied: serve config denied" | Cambiar ajustes de Tailscale requiere root | `sudo tailscale set --operator=$USER` una vez |
| La lista de eventos de webhook en OpenAI solo muestra `safety.*` | Creado a nivel organización | Crearlo en **Project** settings → Webhooks |

## Plan de número en México (pausado)

Plan para un número local en México; en pausa al 2026-12-02.

- Twilio **no tenía números 998 (Cancún) ni 984 (Playa del Carmen)** disponibles. Un número móvil de Ciudad de México (55) cuesta $15/mes; los números locales de México figuran en $6.25/mes y requieren paquete regulatorio.
- **Plan preferido:** Fumifaster desvía su número 998 existente al número de Twilio para que los clientes conserven el número que conocen. Códigos comunes de operadores en México: `*21*<número>#` desvía todas las llamadas, `*67*<número>#` ocupado, `*61*<número>#` sin respuesta; `##002#` cancela todo desvío. Confirmar códigos con el operador antes de depender de ellos.

## Pendientes abiertos

- Evitar que el agente repita "Soy el asistente virtual de Fumifaster" en cada respuesta.
- Segunda mitad de puerta H1: grabación anonimizada de eventos de una llamada real para los fixtures de prueba. No capturada en la primera llamada.
- Revisar recarga automática y saldo prepagado restante en Twilio.
- Correr el agente como servicio para que sobreviva reinicios (hoy corre desde terminal).
- Número mexicano (984 Playa del Carmen o 998 Cancún) requiere cuenta Twilio actualizada y paquete regulatorio; ver [costs.md](costs.md).
- Reemplazar o renovar la llave de OpenAI antes del 2027-01-01.
