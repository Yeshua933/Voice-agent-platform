---
lang: es
translated_from: deploy.md
source_hash: 125c0aa2
index: false
---

# Despliegue en el host Lightsail

Cómo ejecutar el agente, portal, worker de evaluación y Postgres en producción en el host compartido de Lightsail (4 GB RAM, 2 vCPU) en `voice.whitetower.app`. El plan completo de despliegue, dimensionamiento del host y checklist de corte viven en la nota del Vault `SyncedProjects/voice-agent-platform/technical/infrastructure/deploy-plan.md` (sincronizada localmente en `docs/project/technical/infrastructure/deploy-plan.md`).

**Verificado el 2026-12-17** — Producción está desplegada en Lightsail hasta el [PR #79](https://github.com/Yeshua933/Voice-agent-platform/pull/79) (`Business Partner` + aprobaciones, `Cambiar a inglés si la persona lo pide`, demo de 20 preguntas frecuentes `Hoteles Brisa Nopal` + `load-demo-draft`, `/dashboard` configurable, `/console/docs` + `/help` + estructura por dominios de startup, acceso con correo + contraseña en producción con `/reset-password` y entrega real de correos vía Resend). `/health`, `/sign-in` y `/reset-password` públicos devuelven `200`; `/dashboard`, `/console/docs` y `/help` protegidos redirigen solicitudes sin sesión (`307`). El corte del webhook de OpenAI en producción y una llamada telefónica real en producción siguen pendientes de cierre final.

**Verificación local previa** — Probado en local ejecutando la imagen en Podman: corrieron las migraciones, `/health` respondió 200, el portal sirvió `/sign-in` y el worker arrancó con el revisor simulado. Memoria en reposo: agente ~115 MB, portal ~145 MB, worker ~95 MB, Postgres ~45 MB.

## Qué se ejecuta

Los archivos y la función de cada uno:

| Archivo | Propósito |
|---|---|
| `Dockerfile` | Una sola imagen para agente, portal y worker. El portal se compila; el resto corre mediante `tsx`, igual que en desarrollo. |
| `deploy/docker-compose.prod.yml` | `postgres` (solo interno), un `migrate` de una sola ejecución, `agent`, `portal` y `worker`, con límites de memoria y etiquetas de Traefik |
| `deploy/deploy.sh` | Descarga una imagen, reinicia la pila y espera a `/health` del agente |
| `.github/workflows/deploy.yml` | Construye la imagen en GitHub y la sube a GHCR; despliega desde el runner autohospedado únicamente cuando la variable de repositorio `DEPLOY_ENABLED` es `true` |

Traefik enruta `voice.whitetower.app/webhooks/openai` y `/health` al agente y todo lo demás al portal. Ningún contenedor publica puerto en el host, porque `todo-app-web-1` ya ocupa el 3100.

## Configuración inicial en el host

Prerrequisitos: acceso SSH al host, el Traefik compartido corriendo en `firefly-iii_firefly-network` y los secretos en LastPass.

1. `sudo mkdir -p /opt/voice-agent-platform && sudo chown ubuntu: /opt/voice-agent-platform`
2. Crear `/opt/voice-agent-platform/.env` (permisos 600) desde `.env.example` con valores de producción: nuevos `POSTGRES_PASSWORD`, `POSTGRES_RUNTIME_PASSWORD` y `BETTER_AUTH_SECRET`, `PORTAL_URL=https://voice.whitetower.app`, la llave y secreto de webhook de OpenAI, `SCORING_REVIEWER=fake`, `BILLING_PROVIDER=fake`, `MAIL_PROVIDER=outbox` (o `MAIL_PROVIDER=resend` con `RESEND_API_KEY` y `MAIL_FROM`, una vez verificado el dominio emisor en Resend). Dejar `SEED_OWNER_PASSWORD` vacío: producción no se siembra. Nunca subir este archivo a git.
3. Registrar un runner de GitHub Actions para este repositorio con etiquetas `linux, x64, voice-prod` y luego configurar la variable de repositorio `DEPLOY_ENABLED=true`.
4. Desplegar manualmente una vez: `deploy/deploy.sh ghcr.io/yeshua933/voice-agent-platform:<sha>`. Resultado esperado: `Agent healthy: …`.

## Primer propietario de plataforma

Tras las migraciones, ejecuta esto una sola vez en el host con el correo exacto del propietario previsto. Usa una dirección nueva sin cuenta previa en el portal. Revisa la ortografía antes de presionar Enter.

```sh
cd /opt/voice-agent-platform
docker compose -f docker-compose.prod.yml exec -T portal node --import tsx /app/packages/db/scripts/cli.ts bootstrap-owner founder@example.com
```

El comando crea un acceso sin verificar, el rol de propietario y una entrada de auditoría en una sola transacción. Rechaza cuentas existentes, propietarios existentes o una inicialización previa. Invalida enlaces anteriores para ese correo y no envía correo. Solicita un enlace nuevo en [Iniciar sesión](https://voice.whitetower.app/sign-in) y confirma que abre la consola de negocios. Agrega más personal de plataforma desde la consola.

En actualizaciones, verifica propietarios existentes antes de correr el comando. Los registros de staff existentes siguen vigentes. Elimina la variable obsoleta `PLATFORM_ADMIN_EMAILS` del entorno del host. Iniciar sesión ya no crea ni restaura roles de staff. Si un acceso existente necesita promoción y no hay propietario, revísalo en el servidor antes de cualquier recuperación manual.

## Reversión (rollback)

Ejecuta `deploy/deploy.sh` con la etiqueta de imagen previa (guardada en `/opt/voice-agent-platform/.deployed-image` antes del cambio). El volumen de base de datos `voice-agent-platform_pgdata` sobrevive reinicios y redespliegues.

## Probar un negocio en Configuración

En el portal del negocio, abre Llamadas → Primeros pasos. Se requieren propietario verificado, horarios y servicios publicados, aviso de privacidad en el saludo, plan listo y número activo. Ingresa el teléfono desde el que llamarás con código de país y elige **Permitir llamadas de prueba**. Marca al número asignado dentro de diez minutos con el identificador de llamada activo. Un registro nuevo reemplaza al llamante anterior. El portal y el agente deben compartir el mismo `BETTER_AUTH_SECRET`. Solo se almacena un hash con llave del número de prueba para esta validación.

La validación depende del identificador de llamada que presenta el operador telefónico. Es un filtro de enrutamiento, no prueba de identidad. Si un desvío cambia el identificador de llamada, prueba primero el número directo. Para la repetición local en consola usa el llamante de prueba `+15555550199`. Tras publicar una versión nueva durante Configuración, completa una nueva llamada de prueba en esa versión. Confirma el paso de equipo y elige **Empezar a atender** solo cuando el negocio apruebe las respuestas y el desvío esté listo. Los negocios ya en vivo conservan su enrutamiento actual.

## Recuperar un piloto importado

Una migración marcó negocios antiguos como activos (Live). Revisa el tablero de incorporación antes de desviar llamadas. Para un negocio importado en vivo sin llamadas registradas, un propietario de plataforma puede elegir **Pasar a configuración** en Consola → Incorporación. Confirmar esta acción bloquea llamadas ordinarias hasta que el negocio vuelva a pasar a En vivo.

Si la organización tiene cero miembros, abre Consola → Negocios → el negocio → Usuarios y roles. Ingresa un correo verificado del portal, revisa la dirección y el negocio, y elige **Asignar propietario**. Esto otorga acceso únicamente al negocio. Ambas acciones de recuperación quedan auditadas. Usa la configuración normal de equipo para organizaciones que ya tienen miembros.

## Cargar o actualizar un borrador de demo en producción

Para actualizar el borrador de Conocimiento y la configuración predeterminada del Panel de un negocio demo desde un perfil JSON en el repositorio sin publicar automáticamente:

```sh
cd /opt/voice-agent-platform
docker compose -f docker-compose.prod.yml exec -T portal node --import tsx /app/packages/db/scripts/cli.ts load-demo-draft brisa-nopal-demo /app/docs/demos/brisa-nopal.json
```

Revisa y publica el borrador desde el portal antes de probar llamadas.

## Configuración de contraseña para usuarios invitados

Producción habilita acceso con correo + contraseña para cuentas invitadas o aprovisionadas manteniendo desactivado el autorregistro público. Tras invitar a un socio o propietario de cliente en Consola → Equipo o Configuración → Equipo:

1. Pueden hacer clic en **¿Crear o cambiar contraseña?** en `https://voice.whitetower.app/sign-in` para recibir un enlace de Resend hacia `/reset-password`.
2. O iniciar sesión una vez con enlace mágico y abrir **Menú de cuenta → Crear o cambiar contraseña** para definir su contraseña directamente dentro del portal.
