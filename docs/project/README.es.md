---
lang: es
translated_from: README.md
source_hash: 1a8117f3
index: false
---

# Plataforma de agente de voz

**En una línea:** Construir una recepcionista telefónica con IA reutilizable en México, validando primero la conectividad de voz y el valor de negocio con Fumifaster en Playa del Carmen.

**Arriba:** [SyncedProjects](../README.md).

**Estado (2026-12-17)** — Lightsail está sirviendo la aplicación en `voice.whitetower.app`. Una llamada de prueba en español pasó; el desvío de llamadas de clientes permanece desactivado hasta la aprobación del piloto. Empieza en [Preparación para producción](technical/production-readiness.md) y en el [checklist de lanzamiento de Fumifaster](operations/pilots/fumifaster/go-live.md).

## Ficha del sistema

| Campo | Valor |
|---|---|
| **Clave del sistema** | `voice-agent-platform` ([Registro de sistemas](../../Vault/documentation/model/registry.md#systems)) |
| **Perfil** | `venture` ([Estándar de documentación de apps](../../Templates/App%20Documentation%20Standard.md)) |
| **URL en vivo** | `https://voice.whitetower.app` (documentación interna: `/console/docs`, `/help`) |
| **Repositorio de código** | `Yeshua933/Voice-agent-platform` |
| **Stack y hosting** | TanStack Start + Postgres 17 + OpenAI Realtime en Lightsail (`firefly-traefik`) |
| **Sincronización de docs** | `npm run docs:sync` en el repo + compilación automática en `docs-hub` |

## Empieza aquí

Usa estos centros de control raíz para consultar el trabajo actual, los hitos y los cambios publicados.

| Documento | Qué responde |
|---|---|
| **[Trabajo activo](ACTIVE.md)** | Prioridades inmediatas, siguientes acciones y bloqueos abiertos |
| **[Hoja de ruta](ROADMAP.md)** | Hitos de implementación por fases y criterios de salida para escalar |
| **[Backlog](BACKLOG.md)** | Trabajo acordado sin fecha asignada (worker de calificación en Go, cola de trabajos, calificación IA de pago) |
| **Historial de cambios** | Versiones publicadas en producción en `Yeshua933/Voice-agent-platform/CHANGELOG.md` |

## Dominios

Este proyecto sigue el [diseño de documentación de proyectos startup](../../Templates/Startup%20Project%20Layout.md) bajo el perfil `engineering` del Vault. Cada dominio es dueño de un solo tema y corresponde a un nivel de visibilidad en el portal en vivo (`/console/docs`).

| Dominio | Qué cubre | Visibilidad predeterminada | Empieza en |
|---|---|---|---|
| **`business/`** | Modelo de negocio, cofundadores y roles, segmentos objetivo, paquetes de servicio | Cofundadores | [Negocio](business/README.md) |
| **`product/`** | Capacidades actuales del producto, funciones del portal, límites de Fase 1 | Cofundadores | [Producto](product/README.md) |
| **`design/`** | Nombre comercial, dominios, tema visual, opciones de diseño UI/UX del portal | Cofundadores | [Diseño](design/README.md) |
| **`marketing/`** | Presentación para clientes, propuesta de valor, guiones de video, prospección | Cofundadores | [Marketing](marketing/README.md) |
| **`operations/`** | SOP de onboarding de clientes, demos en vivo (Hoteles Brisa Nopal), piloto Fumifaster, QA | Cofundadores | [Operaciones](operations/README.md) |
| **`legal/`** | Avisos hablados de IA/privacidad, LFPDPPP en México, expediente regulatorio Twilio, contratos | Cofundadores | [Legal](legal/README.md) |
| **`financials/`** | Costos de servidor, inversión inicial, economía unitaria del piloto | Admin técnico / Facturación | [Finanzas](financials/README.md) |
| **`technical/`** | Preparación para producción, arquitectura, infraestructura, plan de despliegue, opciones de IA, historial | Admin técnico / Desarrollador | [Técnico](technical/README.md) |

*(Las notas privadas de gobierno para fundadores viven en `private/` dentro de este Vault y se excluyen automáticamente al sincronizar hacia el repositorio de la app y el portal en vivo.)*

## Regla de sincronización en tres vías

Cuando cambie la documentación del proyecto, mantén las tres superficies sincronizadas en la misma tarea:

1. **Vault (Markdown canónico):** Redacta o actualiza las notas narrativas, comerciales, de diseño, marketing, operaciones, legales, financieras y técnicas aquí en `SyncedProjects/voice-agent-platform/` y abre un pull request listo en `Yeshua933/vault`.
2. **Repositorio de código (`docs/project/` y `docs/`):** Ejecuta `npm run docs:sync` dentro de `Voice-agent-platform` para reflejar los archivos Markdown no privados del Vault en `docs/project/` (`private/**` se excluye automáticamente), actualiza cualquier doc operativo del repo (`docs/*.md`, `docs/demos/*`, `docs/help/*`, `CHANGELOG.md`) y abre un pull request en `Yeshua933/Voice-agent-platform`.
3. **Portal en vivo (`/console/docs` y `/help`):** Al fusionar el pull request en `Voice-agent-platform`, se despliegan automáticamente los archivos sincronizados para que dueños, socios y clientes vean la documentación actualizada en HTML y Markdown en `https://voice.whitetower.app`.

Mantén el código de implementación en `Yeshua933/Voice-agent-platform` y nunca guardes credenciales, datos de personas que llaman ni transcripciones sin filtrar en este Vault. El negocio independiente de control de plagas en Florida se mantiene [separado](../fumigation-business/README.md). Sigue los [estándares de documentación](../../Vault/documentation/README.md).
