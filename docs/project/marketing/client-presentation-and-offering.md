---
aliases:
  - product offering
  - oferta de producto
  - client presentation
  - marketing video script
  - Hoteles Brisa Nopal demo pitch
  - que es y que resuelve
  - costos y valor
---

# Product offering, client presentation, and marketing guide

**One-line:** Present the platform as a 24/7 bilingual AI phone receptionist plus live control portal that recovers missed calls for less than 10% of a full-time salary, demonstrated privately through the fictional Hoteles Brisa Nopal walkthrough.

**Up:** [Marketing and sales](README.md) · [Project map](../README.md) · [Hoteles Brisa Nopal demo](../operations/pilots/README.md#hotel-chain-demonstration).

**Status (2026-12-17):** Active messaging draft aligned to deployed features through application PR #72 (`b8fa7ca`). Commercial MXN prices remain placeholders (gate G1); do not publish binding prices or promise unbuilt booking integrations. Review by 2027-02-15.

## What the product is and what problem it solves

**Qué es:** Una recepcionista telefónica con inteligencia artificial (IA) disponible 24/7 conectada a un **Portal de Control** en español e inglés. Atiende llamadas en voz natural (español mexicano y cambio automático a inglés si el cliente lo pide), responde preguntas usando únicamente información aprobada por el dueño del negocio y entrega cada llamada transcrita y organizada en tiempo real.

**Qué resuelve:** Negocios locales y turísticos en México y Estados Unidos pierden ventas todos los días por llamadas que nadie alcanza a contestar. La tabla resume cada problema concreto y cómo lo resuelve el producto hoy.

| Problema del cliente | Qué resuelve la plataforma hoy | Valor directo para el dueño |
|---|---|---|
| Llamadas perdidas cuando el equipo está ocupado o fuera de horario | Contesta al instante 24/7 mediante desvío condicional (solo cuando no contestan o está ocupado), sin cambiar el número actual del negocio | Recupera prospectos que de otro modo llamarían a la competencia |
| Turistas o clientes que hablan inglés y el personal no puede atender | Contesta en español mexicano y cambia a inglés bajo solicitud del cliente (`englishOnRequest`, PR #72) | Atiende mercado turístico y bilingüe sin contratar personal bilingüe extra |
| Preguntas repetitivas (horarios, servicios, ubicación, políticas, mascotas, desayuno) | Responde con los hechos aprobados en el módulo **Knowledge** (base de conocimiento editable en segundos) | Libera tiempo de recepción y evita respuestas contradictorias |
| Miedo a que una IA invente precios o prometa cosas falsas | Reglas estrictas en el prompt + calificación automática de llamadas que detecta precios inventados o citas no autorizadas | Control total de la marca y cero promesas falsas |
| No saber qué preguntan los clientes ni a quién devolver la llamada | Bandeja en vivo con transcripción, **Tablero de Seguimientos** y panel de **Preguntas sin respuesta** | Seguimiento ordenado de clientes interesados y mejora continua del guion |

## Verified capabilities versus roadmap boundaries

Keep every client conversation and marketing video strictly honest about what works in production today versus future phases ([Production readiness](../technical/production-readiness.md)).

- **Incluido y listo en la plataforma hoy:** Recepción telefónica 24/7 en español mexicano (con opción de cambio a inglés a pedido), conservación del número público actual vía desvío condicional, portal web en español e inglés, transcripción en vivo (sin grabar audio), editor de horarios/servicios/preguntas frecuentes con historial de versiones, panel de preguntas que la IA no supo contestar, tablero de seguimientos para devolver llamadas, control de minutos incluidos y tope de minutos extra sin cargos sorpresa.
- **No prometer todavía (fases futuras):** Reservaciones automáticas en sistemas de hotel (Property Management System [PMS]) o restaurantes (Point of Sale [POS]), cobros telefónicos, envío automático de WhatsApp/Short Message Service (SMS) o escritura automática en Customer Relationship Management (CRM). Hoy la IA informa con precisión y el equipo humano cierra la reserva o cotización desde el Tablero de Seguimientos.

## Why it works and cost versus value

**Por qué funciona mejor que las alternativas:** Un negocio no tiene que arriesgar su línea telefónica principal ni aprender software complicado. El dueño prueba el sistema con su información aprobada, activa el desvío solo para llamadas no contestadas y puede apagarlo en segundos si lo desea.

La tabla compara el costo mensual estimado contra alternativas reales en México (fuentes y detalle en [Financials](../financials/README.md)).

| Alternativa | Costo mensual aproximado (MXN) | Cobertura y límites |
|---|---|---|
| Recepcionista humana de tiempo completo (salario + prestaciones en México) | MXN 12,000–18,000/mes | 8 horas al día, 1 llamada a la vez, rotación de personal, bilingüe cuesta más |
| Conmutador virtual tradicional (menú "marque 1") | MXN 625+ IVA/mes | No responde dudas ni conversa; muchos clientes cuelgan |
| Agencias tradicionales de recepcionista IA en México | MXN 3,800–8,900+ IVA/mes + setup MXN 5,000–12,000 | Costo de entrada alto y contratos mínimos |
| **Nuestra plataforma (planes base de referencia, IVA incluido)** | **MXN 799–1,499/mes** (referencia sujeta a decisión G1; margen competitivo hasta MXN 999–2,499) | 24/7, múltiples llamadas simultáneas, español + inglés bajo pedido, portal en vivo, sin cambiar número |

**Argumento simple de retorno de inversión (ROI):** Si un negocio pierde apenas **1 o 2 clientes al mes** por no contestar el teléfono (una fumigación, una noche de hotel, una mesa de grupo, una renta de auto o una consulta), ese ingreso perdido ya supera varias veces la mensualidad completa del servicio.

## Incorporating the Hoteles Brisa Nopal demonstration

[Hoteles Brisa Nopal · Demo](../operations/pilots/README.md#hotel-chain-demonstration) (shipped in application PR #72, profile in `docs/demos/brisa-nopal.json`) is a fictional Mexican hotel chain with three properties designed specifically for private client walkthroughs and marketing clips.

The table below lists the three properties and the exact proof points to show during a demo.

| Propiedad ficticia | Pregunta de demostración | Qué demuestra al cliente |
|---|---|---|
| **Mar (Cancún)** | "Somos dos adultos y dos niños de 7 y 10 años, ¿cuál nos recomiendan y el desayuno viene incluido?" | Identifica la propiedad correcta (familiar, playa, alberca infantil, desayuno incluido) sin mezclar datos de otros hoteles |
| **Patio (Playa del Carmen)** | "Buscamos un viaje tranquilo solo para dos adultos con alberca en terraza" | Reconoce hotel solo adultos (+18), alberca en terraza y aclara que el desayuno se paga aparte |
| **Ceiba (Mérida)** | "Viajo por trabajo con un perro pequeño, ¿tienen wifi y aceptan mascotas?" | Confirma sala de trabajo (7:00–21:00) y política exacta (1 perro hasta 10 kg con autorización previa, sin inventar costo) |
| **Cambio a inglés y límites** | "Can we speak English?" seguido de "Can you book a room for tonight?" | Cambia a inglés de forma natural, mantiene los datos correctos y rechaza con cortesía hacer reservaciones, cobrar o pedir datos personales |

**Reglas obligatorias al usar el demo en videos o reuniones:**

1. Usar siempre una vista recortada de **Knowledge** o de la llamada de prueba donde nunca aparezcan la lista de clientes, el menú de consola, links de acceso ni transcripciones reales de otros negocios.
2. Etiquetar claramente cualquier grabación guionada o simulada como **"Simulación / Demostración ficticia"** hasta realizar y aprobar una grabación telefónica real en producción.
3. Antes de hacer una llamada real en vivo sobre el demo, asignar un número de prueba dedicado, aprobar el aviso de privacidad en el saludo, publicar la versión y autorizar el número llamante en Setup.

## Marketing video scripts and client presentation flow

Use these repeatable structures when producing short videos (Instagram Reels, TikTok, WhatsApp) or running 10-minute sales meetings with owners of hotels, restaurants, tour operators, and home-service businesses.

### Short marketing video outline (60 to 75 seconds)

1. **Gancho (0–8 seg):** "¿Cuántas llamadas perdiste esta semana mientras atendías clientes o después de las 7 de la noche? En turismo y servicios, si no contestas en 30 segundos, llaman al siguiente lugar en Google."
2. **Demostración con Hoteles Brisa Nopal (8–35 seg):** Mostrar clip corto (etiquetado como simulación si es grabado sin llamada real) donde alguien pregunta en español por un hotel familiar en Cancún, cambia a inglés (*"Can we speak English?"*) y recibe respuesta clara sin inventar tarifas.
3. **El portal en vivo (35–50 seg):** Mostrar la pantalla recortada donde el dueño ve la transcripción al instante, las preguntas frecuentes editables en 30 segundos y el tablero de seguimientos para devolver la llamada.
4. **Costo contra valor (50–62 seg):** "No cambias tu número actual: solo desvías cuando no puedes contestar. Cuesta menos de una décima parte de un sueldo de recepción y trabaja 24/7."
5. **Llamado a la acción (62–75 seg):** "Escríbenos 'DEMO' y te enseñamos cómo sonaría con la información real de tu negocio."

### Ten-minute live sales presentation flow

1. **Diagnóstico rápido (2 min):** Preguntar cuántas llamadas reciben al día, en qué horarios pierden llamadas, cuántos clientes hablan inglés y cuánto vale un cliente promedio.
2. **Recorrido de Hoteles Brisa Nopal o perfil del sector (4 min):** Mostrar cómo responde con precisión en español e inglés y cómo se niega a inventar precios o prometer reservas.
3. **Control total del dueño (2 min):** Enseñar el editor de Knowledge (cambiar un horario o agregar una pregunta frecuente toma menos de un minuto) y el Tablero de Seguimientos.
4. **Cero riesgo y cierre (2 min):** Explicar el desvío condicional desde su número actual (se apaga con `##002#`), mostrar el plan piloto o paquete mensual frente al costo de perder 1–2 clientes y agendar el onboarding.
