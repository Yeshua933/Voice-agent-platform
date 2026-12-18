---
lang: es
translated_from: product/platform-overview.md
source_hash: 7b152012
index: false
---

# Resumen de la plataforma y capacidades en vivo

**En una línea:** Una recepcionista telefónica con IA multi-negocio y un portal web que atiende llamadas cotidianas en español (con opción de inglés bajo pedido), registra transcripciones y canaliza devoluciones de llamada al equipo sin inventar datos.

**Arriba:** [Producto](README.md) · [Mapa del proyecto](../README.md).

**Estado (2026-12-17):** Desplegada en `voice.whitetower.app` hasta el PR #78. Las pruebas locales unitarias y E2E pasan, y tanto Fumifaster como la demo de Hoteles Brisa Nopal ya existen en producción; el tráfico telefónico controlado en producción sigue pendiente de la verificación final del webhook y aprobación del piloto ([Preparación para producción](../technical/production-readiness.md)). Revisar antes de 2027-02-15.

## Capacidades principales activas en el portal

La tabla lista cada capacidad construida y desplegada actualmente, junto con quién la utiliza.

| Capacidad | Qué hace | Usuarios principales |
|---|---|---|
| **Recepcionista telefónica con IA** | Contesta llamadas entrantes vía Twilio + OpenAI Realtime usando únicamente el perfil publicado de Knowledge del negocio, su saludo, horarios y aviso hablado de privacidad. | Personas que llaman |
| **Español primero con inglés bajo pedido** | Inicia en español mexicano y cambia con fluidez a inglés cuando quien llama lo solicita (opción activable en Setup y Knowledge). | Clientes en hospitalidad y negocios de servicios bilingües |
| **Dashboard configurable (`/dashboard`)** | Pantalla inicial por negocio con avisos de avance de onboarding, checklist de Primeros Pasos, indicadores de llamadas, llamadas recientes, seguimientos abiertos, preguntas sin respuesta, consumo de minutos y plantillas de diseño personalizables (`Standard`, `Hotel / Hospitality`, `Home services`). | Dueños de negocio, administradores, gerentes y socios |
| **Borradores y revisión técnica de Knowledge** | Edición separada de borrador vs. versión publicada para preguntas frecuentes, horarios, saludo y límites. Los cofundadores y socios proponen cambios en `Console -> Approvals` para que nada cambie en una línea en vivo sin revisión técnica antes de publicar. | Dueños de negocio, gerentes, cofundadores y admin técnico |
| **Llamadas, transcripciones y Seguimientos** | Historial buscable de llamadas con transcripciones, calificación automática de calidad, seguimiento de preguntas sin respuesta y Tablero de Seguimientos para que el equipo devuelva llamadas. | Equipo del negocio y cofundadores |
| **Centro de Ayuda para clientes (`/help`)** | Guías paso a paso en español mexicano e inglés estrictamente separadas de la documentación interna o financiera. | Clientes |
| **Asistente IA con contexto de pantalla** | Copiloto bilingüe desplegable que entiende la pantalla actual, el diseño de interfaz y los datos con modelos de pocos tokens y acciones con confirmación. Activo por defecto para el admin técnico (`platform_owner`); **apagado por defecto** para negocios clientes salvo que se active en `Console → Features` (`ai_assistant`). | Admin técnico (por defecto), negocios habilitados |
| **Autenticación basada en roles** | Acceso con correo y contraseña, recuperación propia de contraseña, enlace mágico de respaldo, roles por negocio (`owner`, `admin`, `manager`, `staff`, `viewer`) y roles de plataforma (`platform_owner`, `partner`, `support`, `developer`, `billing`). | Todos los usuarios del portal |

## Límites explícitos de Fase 1

No prometer ni vender los siguientes elementos en demos o propuestas comerciales hasta que pasen sus compuertas en la [Hoja de ruta](../ROADMAP.md):

- Escritura directa de reservaciones en PMS de hoteles, agendas en vivo o cobros telefónicos.
- Envío automático de seguimientos por WhatsApp o SMS (hoy los seguimientos los atiende una persona desde el portal).
- Toma de pedidos en POS de restaurantes o asesoría médica/clínica.
- Mostrar costos brutos de API o telefonía en USD a clientes o socios (solo consumo de minutos).

## Relacionado

- [Preparación para producción](../technical/production-readiness.md)
- [Presentación a clientes y oferta](../marketing/client-presentation-and-offering.md)
- [Demo Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration)
