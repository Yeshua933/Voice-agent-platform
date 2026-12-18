---
lang: es
translated_from: technical/architecture/agent-first-assistant.md
source_hash: d4072fa1
index: false
---

# Arquitectura del asistente agent-first con contexto de pantalla

**En una línea:** Copiloto bilingüe integrado para la Consola de Administración (`platform_owner` activo por defecto) y para negocios clientes (`ai_assistant` opcional), construido sobre el protocolo reutilizable de pocos tokens `@vap/agent-ui`.

**Arriba:** [Referencia técnica](../README.md) · [Mapa del proyecto](../../README.md) · [Estándar de apps agent-first](../../../../Templates/Agent-First%20App%20Standard.md).

**Estado (2026-12-18):** Implementado en `feat/agent-first-assistant` en `Yeshua933/Voice-agent-platform` (`packages/agent-ui` + `apps/portal` + migración `0032_ai_assistant_feature.sql`). La verificación de tipos, pruebas unitarias y compilación de producción pasan en local. Revisar antes de 2027-03-01.

## Política de acceso y despliegue

- **Dueño de la plataforma (`platform_owner`):** Activo por defecto en `/console/*` y al revisar cualquier negocio (`scope = "platform"`).
- **Negocios clientes:** **Apagado por defecto** mediante la migración `0032_ai_assistant_feature.sql` (`features.key = 'ai_assistant'`, `default_enabled = false`, `killable = true`). Se activa por negocio desde `Console → Features` (o se apaga globalmente con el interruptor de emergencia).
- **Otros roles de plataforma (`partner`, `developer`, `support`, `billing`):** Apagado por defecto en la Consola; visible al revisar un negocio solo si ese negocio tiene `ai_assistant` activado, estrictamente en modo solo lectura.
- Se valida en el servidor en `getShell`, `askAssistant` y `confirmAssistantAction` (`apps/portal/src/server/fns.ts`).

## Núcleo reutilizable vs. adaptación del portal

Este proyecto sirve como implementación de referencia del [Estándar de apps agent-first](../../../../Templates/Agent-First%20App%20Standard.md):

- **Núcleo reutilizable (`packages/agent-ui`):** Protocolo v1.0 independiente de la app (`ScreenContextSnapshot`, `compactScreenContext`, `resolveStandardAssistantAccess`), `TokenBudgetStore` intercambiable (`InMemoryDailyBudgetStore` hoy; Postgres o Redis al escalar) y motor genérico de pocos tokens `runAgentTurn` compatible con APIs tipo OpenAI.
- **Registro de contexto de pantalla (`apps/portal/src/lib/screen-catalog.ts`, `assistant-context.tsx`):** Metadatos estructurales automáticos para todas las rutas más hooks `useRegisterScreenContext()` en vivo en `/dashboard`, `/follow-ups`, `/console/features`, `/console/businesses` y `/console/docs`. El JSON serializado tiene un tope estricto de `1,800` caracteres (sin raspar HTML/DOM).
- **Herramientas del portal y acciones confirmadas (`apps/portal/src/server/assistant-tools.ts`):**
  - Herramientas de lectura (filtradas por rol, salida limitada a `1,100` caracteres): `get_screen_data`, `search_docs` (Centro de Ayuda para clientes, Docs Hub completo para el dueño) y `navigate_to`.
  - Propuestas de escritura (con confirmación obligatoria, revalidadas en `confirmAssistantAction`): `propose_dashboard_layout`, `propose_add_faq_draft` (solo borrador, nunca publica automáticamente), `propose_update_follow_up` y `propose_toggle_feature` (solo dueño de la plataforma, auditado en `admin_audit`).
  - Se respeta la compuerta D3: los roles de negocio nunca ven costos en USD de la plataforma ni recursos administrativos.
- **Panel desplegable (`apps/portal/src/components/assistant/assistant-drawer.tsx`):** Panel lateral derecho bilingüe (`en-US` / `es-MX`) que se abre desde el encabezado o con `Ctrl + .`, mostrando la pantalla activa, un inspector expandible del JSON compacto, accesos rápidos según pantalla, botones de navegación, tarjetas Aplicar/Descartar y telemetría de tokens por turno.

## Configuración de modelo y presupuesto de tokens

Configurable por variables de entorno (`.env.example`):

- `ASSISTANT_PROVIDER=auto` (`openai` si hay `OPENAI_API_KEY` o `ASSISTANT_API_KEY`; modo `local` sin tokens en caso contrario o con `ASSISTANT_PROVIDER=local`).
- `ASSISTANT_MODEL=gpt-4.1-nano` (ajustable a `gpt-5-nano`, `gpt-4o-mini` o cualquier servidor local/remoto compatible con OpenAI mediante `ASSISTANT_API_BASE`).
- `ASSISTANT_MAX_OUTPUT_TOKENS=380`, `ASSISTANT_DAILY_TOKEN_CAP=100000`, ventana deslizante de 6 mensajes y máximo 2 rondas de herramientas por turno.

## Relacionado

- [Estándar de apps agent-first](../../../../Templates/Agent-First%20App%20Standard.md)
- [Arquitectura del portal de transcripciones](transcript-portal.md)
- [Resumen de la plataforma](../../product/platform-overview.md)
