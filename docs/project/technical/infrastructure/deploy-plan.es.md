---
lang: es
translated_from: technical/infrastructure/deploy-plan.md
source_hash: f4e5befd
index: false
reviewed: 2026-12-17
---

# Plan de despliegue de la plataforma de voz (Lightsail, subdominio propio)

> **Resumen:** Ejecutar el agente, portal, worker de evaluación y Postgres como contenedores en el host compartido de Lightsail de 4 GB, detrás del Traefik compartido bajo un solo subdominio, y luego apuntar el webhook de OpenAI hacia él; Twilio no cambia.

**Arriba:** [Infraestructura](README.md) · [Lanzamiento de Fumifaster](../../operations/pilots/fumifaster/go-live.md). Datos del host: [[SyncedProjects/budget/documentation/technical/architecture/production-architecture#Lightsail host (checked 2026-12-16)|Host Lightsail]].

**Verificación de despliegue el 2026-12-17** — El [despliegue de aplicación](https://github.com/Yeshua933/Voice-agent-platform/actions/runs/50063992278) se completó y la imagen en ejecución coincidió con `26a683d`. En `voice.whitetower.app`, `/health` y `/sign-in` respondieron 200. Las solicitudes sin sesión a `/setup` y `/console/onboarding` devolvieron 307 hacia inicio de sesión. Verificaciones previas observaron la misma protección en `/calls` y respuesta 200 en `/sign-up` con pruebas no disponibles. Health solo comprueba que el agente esté vivo. [Verificación de producción](../production-readiness.md) enumera los controles restantes.

**Estado (2026-12-16)** — El agente, portal, worker y base de datos de producción estaban corriendo en Lightsail. Las páginas públicas de salud e inicio de sesión devolvieron HTTP 200. Resend entregó el correo de acceso del fundador. La facturación sigue usando el proveedor simulado. Revisa la [preparación del piloto](../../operations/pilots/fumifaster/go-live.md) antes de desviar llamadas. El cambio del webhook de voz y una llamada real no se verificaron en esta revisión. El plan original siguiente fue revisado contra `71070a5`, el host en vivo y DNS público el 2026-12-16.

## Primer propietario de plataforma

El 2026-12-16 el operador ejecutó la configuración única de propietario dentro del contenedor del portal en producción. Una consulta en base de datos confirmó un propietario de plataforma y una entrada de auditoría. El comando invalidó enlaces de inicio de sesión anteriores para ese buzón. Una comprobación posterior confirmó que el buzón del fundador quedó verificado. El comando de inicialización no envía correo.

El [PR #66 de la aplicación](https://github.com/Yeshua933/Voice-agent-platform/pull/66) contiene el [procedimiento de inicialización en servidor](https://github.com/Yeshua933/Voice-agent-platform/blob/7de16e11e7f1e3848b5b6834b4bee172eed17830/docs/deploy.md#first-platform-owner). Después de ese despliegue, solo un registro de staff otorga acceso a la consola. El portal ignora `PLATFORM_ADMIN_EMAILS`. Administra personal adicional desde la consola. No vuelvas a ejecutar la configuración del primer propietario en esta instalación.

## Distribución objetivo

El diagrama muestra las rutas públicas previstas. La primera llamada sandbox usó Fedora detrás de Tailscale Funnel. Confirma a qué webhook apunta OpenAI actualmente antes de cambiar el enrutamiento.

```mermaid
flowchart LR
  caller["Llamante"] --> twilio["Número Twilio\n(sin cambios)"]
  twilio --> openai["OpenAI Realtime SIP"]
  openai -->|"webhook firmado\nPOST /webhooks/openai"| traefik
  owner["Propietario del negocio\nnavegador"] -->|"HTTPS"| traefik
  subgraph host["Host Lightsail 4 GB (compartido)"]
    traefik["Traefik compartido\nvoice.whitetower.app"]
    traefik -->|"/webhooks/openai, /health"| agent["agent\n(planeado)"]
    traefik -->|"todo lo demás"| portal["portal\n(planeado)"]
    agent --> pg[("Postgres 17\nsolo interno\n(planeado)")]
    portal --> pg
    worker["worker de evaluación\n(planeado)"] --> pg
  end
  agent -.->|"WebSocket sideband"| openai
```

*Conclusión: un solo subdominio, dos rutas por prefijo. Solo cambia la URL del webhook de OpenAI en el corte; Twilio sigue marcando a la dirección SIP de OpenAI.* El diagrama aún no está renderizado a imagen; Obsidian renderiza el bloque.

## Decisiones para Yeshua

Las siguientes decisiones y pasos corresponden al plan de despliegue original. Usa las verificaciones fechadas arriba para el estado de ejecución. No repitas el aprovisionamiento inicial ni sobrescribas datos existentes en producción.

Estas decisiones requieren respuesta antes o durante el trabajo. La recomendación aparece primero.

| Decisión | Recomendación | Alternativa |
|---|---|---|
| Nombre de host | `voice.whitetower.app`: gratis, la zona ya está en Cloudflare y Traefik ya emite certificados para ella | Comprar un dominio de producto ahora; la nota de licenciamiento indica que cada emprendimiento es dueño de su dominio de marca, así que puede esperar hasta definir marca |
| Registro DNS | Registro A `voice` → 44.197.34.173, solo DNS (nube gris), igual que los otros registros | El proxy de Cloudflare (nube naranja) rompería el reto TLS de Traefik y ocultaría las IP origen |
| Base de datos | Base de datos nueva de producción; volver a configurar Fumifaster desde el portal | Copiar la base de desarrollo de Fedora (contiene usuarios de prueba y semilla; no recomendado) |
| Respaldos | Activar snapshots automáticos de Lightsail (estimado: unos dólares al mes) más un `pg_dump` nocturno guardado en el host | Solo `pg_dump` |

## Pasos

Los pasos corren en orden. Los marcados como **requiere OK** cambian algo fuera del repositorio.

1. **Repositorio (un PR).** Agregar un `Dockerfile` que compile una sola imagen para agente, portal y worker; agregar `docker-compose.prod.yml` con los tres servicios y `postgres:17` en red interna con volumen y límites de memoria; agregar etiquetas de Traefik en `firefly-iii_firefly-network` para `voice.whitetower.app` (rutas arriba, certresolver `letsencrypt`); agregar paso de migración; agregar workflow de GitHub Actions que publique en GHCR y despliegue mediante runner autohospedado, siguiendo el patrón de la app todo. El agente no debe publicar el puerto 3100: `todo-app-web-1` ya lo ocupa.
2. **Configuración del servidor.** Crear `/opt/voice-agent-platform` con un `.env` de producción construido desde LastPass (nuevos `BETTER_AUTH_SECRET`, nuevas contraseñas de base de datos, `PORTAL_URL=https://voice.whitetower.app`, `SCORING_REVIEWER=fake`, `BILLING_PROVIDER=fake`, `MAIL_PROVIDER=outbox`). Registrar un runner de GitHub para el repositorio. El `.env` nunca va a git ni al vault.
3. **DNS (requiere OK).** Agregar el registro A en Cloudflare. Resultado esperado: `dig +short voice.whitetower.app` devuelve `44.197.34.173`.
4. **Despliegue y prueba de humo.** Resultados esperados: `https://voice.whitetower.app/health` responde 200, carga la página de acceso del portal, el log del worker muestra sondeo activo y la memoria libre del host supera 1 GB.
5. **Corte (requiere OK).** En el proyecto de OpenAI `voice-agent-platform`, cambiar la URL del webhook desde la dirección de Funnel a `https://voice.whitetower.app/webhooks/openai`; si OpenAI genera un nuevo secreto de firma, colocarlo en el `.env` del servidor y en LastPass. Hacer una llamada de prueba al `+1 689 588 1826`. Reversión: apuntar el webhook de vuelta a la URL de Funnel y arrancar el agente en Fedora.
6. **Operaciones.** Activar respaldos y luego actualizar [lanzamiento](../../operations/pilots/fumifaster/go-live.md), `docs/local-test-setup.md` y la bitácora de costos.

## Riesgos y verificaciones

- **WAF CrowdSec.** El Traefik compartido ejecuta middleware de CrowdSec en cada punto de entrada. Falla abierto, pero sus reglas podrían marcar los POST del webhook de OpenAI. Revisa el log de CrowdSec durante la llamada de prueba; agrega una exclusión para `/webhooks/openai` si hace falta.
- **Latencia del webhook.** OpenAI espera a que el agente acepte la llamada. La memoria era el riesgo en el plan de 2 GB; en 4 GB quedaron cerca de 1.8 GB libres después de 7 horas (2026-12-16).
- **Host compartido.** Un mal despliegue puede afectar budget y todo. Los límites de memoria en cada contenedor acotan ese impacto.

## Fuera de alcance aquí

El número mexicano, los hechos confirmados por el propietario y el aviso de privacidad se rastrean en [lanzamiento](../../operations/pilots/fumifaster/go-live.md), no aquí.
