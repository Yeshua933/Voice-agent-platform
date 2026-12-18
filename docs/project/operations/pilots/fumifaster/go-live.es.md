---
lang: es
translated_from: operations/pilots/fumifaster/go-live.md
source_hash: 62f0311d
index: false
reviewed: 2026-12-17
---

# Estado de lanzamiento y checklist de onboarding de Fumifaster

**En una línea:** Dónde se encuentra la oferta en México rumbo a su primer cliente en vivo, y el checklist para llevar a Fumifaster del número de prueba de EE. UU. actual a llamadas reales desde su propio número 998.

**Arriba:** [Piloto Fumifaster](README.md) · [Fases](../../../ROADMAP.md) · [Trabajo activo](../../../ACTIVE.md).

**Revisión en producción (2026-12-16)** — La migración inicial había marcado a Fumifaster como Live. Al revisar, el negocio tenía perfil publicado, un número activo y suscripción Piloto de cortesía, pero sin miembros en el equipo, sin aviso de privacidad en el saludo y sin llamadas completadas en producción. El fundador verificado de la plataforma tiene un rol separado del dueño del negocio. Mantener el desvío de clientes apagado hasta aprobar el checklist.

La [nota de despliegue](../../../technical/infrastructure/deploy-plan.md) registra hosting y acceso del fundador. [PR #67](https://github.com/Yeshua933/Voice-agent-platform/pull/67) mantiene junta la creación del negocio y su dueño. [PR #68](https://github.com/Yeshua933/Voice-agent-platform/pull/68) restringe llamadas durante Setup. [PR #69](https://github.com/Yeshua933/Voice-agent-platform/pull/69) agrega las acciones de recuperación. Las pruebas en Chrome usaron llamadas y cobros simulados.

**Revisión (2026-12-17)** — Los horarios publicados aún decían “pendiente de confirmar”. Un número activo no demuestra enrutamiento mexicano. [PR #70](https://github.com/Yeshua933/Voice-agent-platform/pull/70) protege ediciones de Setup al cambiar entre negocios. Ver [cobertura funcional y resultados de pruebas](../../../technical/production-readiness.md).

**Recuperación en producción (2026-12-17)** — Con aprobación de ambos cambios, se confirmó que el registro importado en Live tenía cero llamadas y equipo vacío. Una transacción en base de datos movió el negocio a Setup y asignó al fundador verificado como primer dueño del negocio (`owner`), con auditoría registrada para cada acción. Ningún ajuste de telefonía cambió. Aún faltan una sesión limpia de dueño y una llamada controlada.

## Dónde está el plan

La tabla mapea cada fase de la [hoja de ruta](../../../ROADMAP.md) con lo que existe hoy.

| Fase | Estado | Evidencia o brecha |
|---|---|---|
| 0 Descubrimiento | **Pendiente** | Contexto del sitio público redactado; el dueño aún no confirma servicios, horarios, zona de cobertura ni reglas de cotización |
| 1 Conectividad | **Verificada 2026-12-03** | Primera llamada en español al número de prueba de EE. UU. `+1 689 588 1826` pasó de punta a punta (Twilio, OpenAI, agente, base de datos, portal, calificación) |
| 2 Conocimiento del negocio | **Implementada, no verificada** | Editor de Knowledge, temas de preguntas, plantillas de respuesta y calificación post-llamada están construidos. Solo hay 1 llamada real; la prueba de salida pide 20 llamadas sintéticas ([pruebas](testing.md)) |
| 3 Acciones de negocio | **No iniciada** | Aún no hay herramienta de captura automática de prospectos. Las llamadas que requieren devolución se envían manualmente o por calificación al Tablero de Seguimientos |
| 4 Piloto en vivo | **Bloqueada** | Checklist de lanzamiento, códigos de desvío y botón Go Live están listos (iteración B12). Ver la siguiente sección |
| Facturación y onboarding (B0–B15) | **Implementada en modo prueba** | Planes, consumo, Stripe simulado, pantallas en español, asistente y registro. El cobro real está apagado hasta definir legal/fiscal (compuerta G2) y precios (compuerta G1) |

## Qué bloquea las llamadas reales

Confirmar cada punto antes de desviar llamadas de clientes.

1. **Enrutamiento en producción.** Confirmar que el webhook de OpenAI apunte a Lightsail, verificar respaldos y completar una llamada controlada de punta a punta. Responsable: cofundador técnico.
2. **Número mexicano.** Twilio no tenía números 998 ni 984 disponibles el 2026-12-02. Comprar uno cuesta dinero y requiere expediente regulatorio, por lo que espera confirmación conjunta de ambos cofundadores. Ver [Obtener el número mexicano](#obtener-el-número-mexicano).
3. **Datos confirmados del negocio.** El dueño de Fumifaster confirma servicios, horarios, cobertura y reglas de cotización. Responsable: cofundador comercial.
4. **Aviso de privacidad (compuerta H2).** Publicar un *aviso de privacidad* y activar "Aviso de privacidad en el saludo" para informar que la llamada se transcribe. Responsable: ambos cofundadores.
5. **Llamadas de prueba.** Ejecutar los 20 [escenarios de prueba](testing.md) en el servidor desplegado y registrar resultados.
6. **Límites de gasto.** Fijar el presupuesto del proyecto en OpenAI y revisar saldo/recarga automática en Twilio (checklist Cost guard en consola). Rotar la llave de OpenAI antes del 2027-01-01.

Cobrar dinero es una compuerta separada: acuerdo entre socios, entidad que cobra y facturación CFDI (compuerta G2). Fumifaster puede salir en el plan gratuito **Piloto** antes de eso.

## Obtener el número mexicano

**Decisión de enrutamiento (2026-12-17)** — Los clientes siguen llamando a la línea mexicana habitual del negocio. Tras aprobación, las llamadas no contestadas se desvían hacia un número mexicano de IA dedicado para Fumifaster. El mismo servicio puede atender muchos negocios; cada negocio necesita su propio destino porque el agente selecciona el perfil publicado según el número llamado.

El [Cofundador / Socio](../../../technical/production-readiness.md#business-partner-access) selecciona Fumifaster en Todos los negocios e ingresa la línea pública de contacto en Setup. El admin técnico (`platform_owner`) asigna por separado el nuevo destino IA tras la compra y aprovisionamiento.

```mermaid
flowchart LR
    C[Cliente marca al 998 de Fumifaster] --> F{La línea de Fumifaster desvía}
    F -->|Sin respuesta u ocupada| T[Número Twilio México de la plataforma]
    F -->|Contesta el dueño| O[Equipo Fumifaster]
    T --> A[Agente OpenAI Realtime]
    A --> P[Portal: Llamadas y Seguimientos]
```

*Flujo planeado. Un cliente marca al 998 de Fumifaster; si nadie contesta o está ocupado, se desvía al número Twilio mexicano de la plataforma, que conecta al agente IA y registra la llamada en el portal.*

Elige el tipo de número con esta tabla (precios de lista Twilio consultados el 2026-12-15):

| Opción | Mensualidad | Recepción | Notas |
|---|---:|---:|---|
| Número local de México (cualquier lada disponible) | $6.25 USD | $0.0100/min (Programmable Voice), $0.0060/min (Elastic SIP trunk) | **Recomendado.** El cliente nunca lo ve; solo es el destino del desvío |
| Número móvil de México (ej. 55) | $15.00 USD | Igual | Disponible el 2026-12-02; cuesta $8.75 USD más al mes |
| Número 800 sin costo en México | $30.00 USD | $0.2161/min | Innecesario para desvío |
| Mantener el número de prueba de EE. UU. | $1.15 USD | — | Desviar de México a EE. UU. genera llamada internacional; no usar para clientes |

Pasos:

1. Ambos cofundadores confirman el gasto.
2. Revisar en la consola de Twilio qué números locales mexicanos hay en inventario y qué pide el expediente regulatorio (comprobante de domicilio e identificación). Registrar requisitos aquí sin guardar documentos en el Vault.
3. Comprar el número y apuntarlo a OpenAI. La ruta actual usa TwiML Bin con `?X-Called-Number={{To}}`. Un Elastic SIP trunk cuesta menos por minuto ($0.0060 frente a $0.0140) y conviene activarlo antes de escalar; ajustar `PHONE_RATE_SKU`.
4. Registrar la compra en `docs/costs.md` del repositorio de código.
5. En la consola del portal, asignar el número a Fumifaster (página del negocio → Phone numbers).
6. Tras pruebas y aprobación, Fumifaster activa el desvío en su línea. Códigos móviles típicos en México: `**61*<numero>#` si no contesta, `**67*<numero>#` si está ocupado, `**21*<numero>#` para todas las llamadas y `##002#` para cancelar. En línea fija se configura con el operador (Telmex u otro). Confirmar códigos y posibles cargos de desvío con el operador.

Resultado esperado: una llamada sin contestar al 998 de Fumifaster aparece en la página de Llamadas del portal en segundos y marca como completa la casilla "llamada de prueba".

## Checklist de onboarding del primer cliente

El checklist de Primeros Pasos del portal (iteración B10) marca automáticamente la mayoría de estos puntos; el resto se valida fuera del portal.

**Antes del onboarding (plataforma)**

- [x] Servicios en Lightsail desplegados y verificaciones públicas de salud e inicio de sesión aprobadas.
- [ ] Verificar un respaldo reciente, restaurarlo en ambiente aislado y probar reinicio/recuperación ([verificaciones técnicas](testing.md#verificaciones-técnicas)).
- [ ] Presupuesto del proyecto OpenAI configurado; saldo y recarga automática en Twilio revisados; alertas de gasto activas (compuerta G8: USD 5/día, USD 50/mes).
- [ ] Número mexicano comprado, enrutado a OpenAI y registrado en `docs/costs.md`.
- [x] Resend entregó correo de inicio de sesión al fundador. Verificar destinatario real del negocio antes de enviar avisos a clientes.

**Con el cliente (lidera cofundador comercial, apoya cofundador técnico)**

- [ ] Explicar el piloto: plan Piloto gratuito, qué hará y qué no hará el agente (sin inventar precios ni agendar citas) y cómo apagar el desvío.
- [ ] Obtener acuerdo por escrito del piloto y de la transcripción de llamadas.
- [x] Pasar el negocio importado a Setup (confirmado el 2026-12-17 en [Onboarding](https://voice.whitetower.app/console/onboarding)).
- [x] Asignar al fundador verificado como primer dueño del negocio (confirmado el 2026-12-17 en [Fumifaster](https://voice.whitetower.app/console/businesses/fumifaster) → **Users and roles**).
- [ ] El dueño inicia sesión y completa el asistente Setup: datos del negocio, horarios y servicios, preguntas frecuentes (plantillas de control de plagas), idioma/estilo y saludo con aviso de privacidad.
- [ ] El dueño confirma cada dato que dirá el agente y reemplaza cualquier dato desactualizado del sitio web.
- [ ] Agregar un colaborador para devoluciones de llamada o marcar "Trabajo solo".
- [ ] Asignar el número mexicano y confirmar instrucciones de desvío y reversión con el operador.

**Probar y después salir en vivo**

- [ ] En Calls → **Getting started**, capturar el número desde el cual llamarás con código de país, presionar **Allow test calls** y llamar al número asignado dentro de los siguientes 10 minutos.
- [ ] Completar una llamada sobre la versión publicada vigente y confirmar que aparece en Calls. Si cambia el perfil durante Setup, volver a publicar y repetir la prueba.
- [ ] Ejecutar los [escenarios de prueba](testing.md): cero precios inventados, cero citas inventadas y cero garantías de seguridad química sin aprobar.
- [ ] El dueño revisa al menos tres llamadas en el portal y aprueba las respuestas.
- [ ] Ensayar la cancelación del desvío con el operador y confirmar que las llamadas vuelvan a timbrar en la línea original.
- [ ] Tras aprobación del dueño y validaciones externas, presionar **Go live** desde Setup y confirmar el registro de auditoría antes de activar el desvío acordado.

**Primeras dos semanas**

- [ ] Revisar llamadas y la pestaña de Preguntas sin respuesta dos veces por semana y convertir huecos en respuestas aprobadas.
- [ ] Comparar minutos y costo por llamada contra el [modelo financiero](../../../financials/README.md) y actualizar con cifras medidas.
- [ ] Preguntar al dueño cuántas llamadas se recuperaron, si pagaría por el servicio y a qué precio.

Relacionado: [costo por cliente frente a los planes](../../../financials/README.md#cost-per-client-against-the-plans).
