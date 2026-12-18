---
lang: es
translated_from: technical/infrastructure/README.md
source_hash: bfe43e36
index: false
---

# Infraestructura del agente de voz

**En una línea:** Twilio conecta la red telefónica pública con OpenAI por SIP; un backend ligero en Node.js controla las sesiones sin retransmitir audio.

**Arriba:** [Referencia técnica](../README.md) · [Mapa del proyecto](../../README.md).

**Estado (2026-12-17)** — Los servicios corren en Lightsail. El diagrama muestra la ruta prevista de llamadas. El destino del webhook en producción y la primera llamada completa siguen pendientes de verificación. Consulta la [evidencia de despliegue](deploy-plan.md).

## Conexiones del sistema

El diagrama separa el audio telefónico del control de aplicación en el servidor.

```mermaid
flowchart TD
    C[Llamante] <-->|Teléfono| T[Número Twilio y ruta SIP]
    T <-->|Señalización y medios SIP| O[OpenAI Realtime]
    O -->|Webhook firmado de llamada entrante| B[Backend TypeScript]
    B -->|Aceptación HTTPS con contexto del negocio| O
    B <-->|Eventos WebSocket sideband| O
    B <-->|Perfil publicado y eventos de llamada| D[(PostgreSQL)]
    D <-->|Trabajos y calificaciones| W[Worker de evaluación]
    D <-->|Llamadas y ajustes del negocio| P[Portal]
    P <-->|HTTPS y texto en vivo| N[Operador del negocio]
```

Se consultó la [guía original de SIP](https://developers.openai.com/api/docs/guides/voice-sip?api=realtime) el 2026-12-01. El audio viaja entre el operador telefónico y OpenAI. El agente maneja eventos de control y persiste texto y consumo. El worker y el portal comparten PostgreSQL.

## Responsabilidades de cada servicio

| Componente | Responsabilidad |
|---|---|
| Twilio y OpenAI Realtime | Enrutar la llamada por SIP y transportar el audio. El entorno sandbox usó un TwiML Bin. Confirmar la ruta real antes de elegir su modelo de costos. |
| Agente TypeScript | Verificar firmas, resolver el número marcado, aplicar restricciones de llamada, cargar el contexto publicado y capturar eventos. |
| PostgreSQL | Almacenar versiones de negocio, registros de acceso, texto de llamadas, consumo, trabajos e historial de auditoría. |
| Portal | Administrar incorporación, permisos, conocimiento, facturación, llamadas en vivo y seguimientos. Resend maneja el correo de inicio de sesión en producción. |
| Worker | Procesar trabajos posteriores a la llamada. Una revisión simulada verifica únicamente el flujo de trabajo. |

## Destino de hospedaje

El [registro de despliegue](deploy-plan.md) cubre la pila activa detrás de Traefik. Las cifras siguientes son supuestos de dimensionamiento previos al despliegue.

El primer hogar permanente es el host compartido de Lightsail, ampliado a 4 GB el 2026-12-16 para que quepa toda la pila. Detalles del host: [[SyncedProjects/budget/documentation/technical/architecture/production-architecture#Lightsail host (checked 2026-12-16)|Host Lightsail]].

La tabla siguiente enumera la memoria medida o estimada para cada pieza de la pila (Fedora, 2026-12-16).

| Pieza | Memoria | Base |
|---|---|---|
| Agente (puerto 3100 local) | alrededor de 45 MB | medida |
| Portal, compilación de producción | alrededor de 100 a 150 MB | estimación; 330 MB en modo dev Vite |
| Worker de evaluación | alrededor de 60 MB | estimación; llama a OpenAI, sin modelo local |
| Postgres 17 | alrededor de 40 a 130 MB | medida en reposo; base de datos 7.6 MB |

El puerto 3100 del host ya está publicado por `todo-app-web-1`, así que el agente debe quedar detrás del Traefik compartido en su propio nombre de host, no en un puerto publicado. Pasos y decisiones: [Plan de despliegue](deploy-plan.md).

## Establecimiento de llamadas

1. Twilio enruta el número asociado a la URI SIP del proyecto de OpenAI usando TLS.
2. OpenAI envía un evento `realtime.call.incoming` al webhook HTTPS del backend.
3. El backend valida la firma y el ID de llamada duplicado, resuelve el negocio y verifica la elegibilidad antes de aceptar con las instrucciones publicadas.
4. El backend abre un WebSocket sideband usando el ID de llamada y solicita un saludo.
5. El agente ejecuta herramientas habilitadas y persiste eventos de conversación. El portal transmite actualizaciones en vivo y el worker procesa las llamadas finalizadas.

Consulta [Opciones de IA](../ai/README.md) y [Costos](../../financials/README.md) para selección de proveedores y presupuesto.

## Seguridad y escalamiento

Usa un número de prueba y un proyecto de API dedicados, secretos en variables de entorno o gestor de secretos, validación de firma de webhook, cuerpos de solicitud acotados y tiempos límite. No registres audio, transcripciones, encabezados ni identidades de llamantes en los logs. Antes de pasar a uso real establece avisos de privacidad legales, retención, control de acceso, aprobación del propietario, respaldo ante fallos y límites de gasto. Antes de agregar un segundo inquilino, repite las [verificaciones de enrutamiento y aislamiento](../../operations/pilots/fumifaster/testing.md#technical-checks) con números separados. Nunca confíes en un ID de inquilino enviado por el llamante.

Referencias: [Twilio trunking](https://www.twilio.com/docs/sip-trunking), [OpenAI server controls](https://developers.openai.com/api/docs/guides/voice-server-controls?api=realtime), consultados el 2026-12-01.
