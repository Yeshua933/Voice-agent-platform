---
lang: es
translated_from: design/naming-and-domains.md
source_hash: b0a3f0b3
index: false
---

# Selección de nombre comercial, tema visual y dominio

**En una línea:** Elegir un nombre comercial bilingüe, un tema visual y un dominio `.com` que funcionen de forma natural en México y Estados Unidos para migrar fuera del hostname interno `voice.whitetower.app` al lanzar comercialmente.

**Arriba:** [Diseño y marca](README.md) · [Mapa del proyecto](../README.md) · [Plan de despliegue](../technical/infrastructure/deploy-plan.md).

**Estado (2026-12-17):** Iniciativa abierta; todavía no se ha comprado ningún nombre comercial ni dominio. `voice.whitetower.app` sigue siendo el dominio técnico durante el piloto de Fumifaster. La disponibilidad de dominios y revisión de marcas están pendientes. Revisar antes de 2027-02-15.

## Requisitos de nombre para México y Estados Unidos

La marca comercial debe sonar seria y confiable para dueños de negocios locales, hoteles y restaurantes en México, y al mismo tiempo funcionar sin fricción para clientes bilingües o de habla inglesa en Estados Unidos sin necesidad de cambiar de nombre después.

- **Pronunciación bilingüe:** Fácil de pronunciar y deletrear por teléfono tanto en español mexicano como en inglés estadounidense (evitar `th`, ambigüedad `j`/`h`, `ll` o letras mudas incómodas).
- **Corto y recordable:** Idealmente 1 palabra (5–9 letras) o 2 palabras cortas que quepan bien en encabezados móviles, remitente de correo (`hola@` / `hello@`) y usuario de Instagram.
- **Sin doble sentido ni modismos incómodos:** Validar cada finalista en español mexicano, español latinoamericano general e inglés estadounidense.
- **Margen de crecimiento del producto:** Que no encasille a la empresa únicamente en "voz" si más adelante se suman WhatsApp, SMS u otros canales de mensajería.
- **Higiene legal y de dominio:** Dominio `.com` limpio (preferido) o `.ai` disponible a precio estándar de registro (~$12–$15 USD/año para `.com` en Cloudflare Registrar), redes sociales disponibles y sin conflictos evidentes de marca en México (IMPI) ni en Estados Unidos (USPTO).

## Lista corta de nombres candidatos bilingües

La tabla organiza los primeros nombres candidatos según su enfoque de posicionamiento. La disponibilidad de dominios y marcas aún no ha sido verificada.

| Enfoque | Nombres candidatos | Patrones de dominio por revisar | Por qué funciona en México + EE. UU. |
|---|---|---|---|
| **Voz y recepción inmediata** | **Vozia**, **Atendia**, **Contesta**, **Aloa**, **Vozly** | `vozia.com`, `atendia.com`, `aloa.ai`, `usecontesta.com` | Comunica de inmediato atención telefónica en español; vocales suaves fáciles de pronunciar en inglés |
| **Velocidad, claridad y conexión (voz + chat futuro)** | **Velora**, **Clarivo**, **Tonalia**, **Lineo**, **Nexora**, **Pulso** | `velora.ai`, `clarivo.com`, `tonalia.com`, `lineo.ai`, `getpulso.com` | Funciona igual de bien para hospitalidad/PyMEs en México y servicios en EE. UU.; no se limita solo a voz |
| **Hospitalidad cálida y recepción moderna** | **Kora Desk**, **Solis Desk**, **Brisa Desk**, **Aurea** | `koradesk.com`, `solisdesk.com`, `aurea.ai` | Tono cálido y confiable para hoteles, clínicas, restaurantes y servicios locales |
| **Separación de plataforma** | Mantener `voice.whitetower.app` interno; lanzar marca comercial en un `.com` nuevo | `app.<brand>.com` (portal), `<brand>.com` (sitio comercial), `hola@<brand>.com` (Resend) | Mantiene limpia y separada la infraestructura personal WhiteTower de Yeshua frente a la marca comercial operada con socios |

## Tema visual y dirección de marca

El portal desplegado ya cuenta con un tema neutro limpio en modo claro y oscuro (`Inter`, acento azul, componentes Radix UI) además de ajustes de logo y color de acento por negocio (`Settings → Branding`, iteración P11). La marca comercial debe construirse sobre esa base sin reescribir la interfaz.

La tabla define la dirección visual recomendada para el sitio comercial, presentaciones y valores por defecto del portal.

| Elemento del tema | Dirección recomendada | Justificación |
|---|---|---|
| **Tono de voz** | Cálido, práctico, cero exageraciones, transparente ("No inventa precios; tú tienes el control") | Los dueños de PyMEs en México y EE. UU. desconfían de promesas exageradas de IA; la claridad y el control cierran ventas |
| **Paleta de colores** | Azul marino/pizarra profundo como primario (`#0F172A` / `#1E293B`), superficies blancas y gris cálido limpias, acento verde azulado o cobalto (`#0D9488` o `#2563EB`), esmeralda para estado activo/en vivo | Alto contraste en escritorio y móvil de 375 px; transmite confianza para hoteles, clínicas y servicios (alineado con el portal claro/oscuro) |
| **Tipografía** | `Inter` o `Plus Jakarta Sans` para títulos e interfaz; números tabulares limpios para minutos, calificaciones y montos MXN/USD | Ya integrada en el portal; excelente legibilidad con acentos del español (`á, é, í, ó, ú, ñ`) y en inglés |
| **Estilo de fotografía y video** | Entornos locales reales (recepción de hotel, restaurante ocupado, técnico en campo) combinados con clips recortados y limpios del portal | Comunicación real y cercana en lugar de ilustraciones genéricas de robots brillantes |

## Checklist de ejecución para elegir y lanzar la marca

Recorrer estos pasos junto con ambos cofundadores y la líder de marketing y operaciones antes de imprimir materiales o comprar un dominio.

1. **Elegir los 5 favoritos:** Revisar la lista corta anterior (más ideas de la familia) y reducir a 5 finalistas que a los tres les guste decir en voz alta en español e inglés.
2. **Revisar dominios y redes:** Verificar disponibilidad de `.com` (y opcional `.mx` / `.ai`) en Cloudflare Registrar, así como usuarios en Instagram, TikTok, Facebook y LinkedIn.
3. **Búsqueda básica de marcas:** Consultar USPTO TESS (Estados Unidos) e IMPI Marcanet (México) en clases de software y telecomunicaciones (Clase 9 y Clase 42) para evitar conflictos evidentes.
4. **Cerrar nombre, logo y paleta:** Crear un kit ligero de marca (isotipo SVG, logotipo claro/oscuro, colores hex y favicon) en Figma o Canva.
5. **Comprar dominio y hacer cambio técnico:** Registrar el `.com` en Cloudflare, añadir el hostname en Traefik para `app.<brand>.com` (manteniendo o redirigiendo `voice.whitetower.app`), verificar `hola@<brand>.com` en Resend para correos de producción y publicar una página comercial bilingüe con la demo de Hoteles Brisa Nopal.
