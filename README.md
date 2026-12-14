# Documentos PDF Studio — Motion Edition

Reconstrucción completa de la interfaz de **Documentos PDF** bajo una estética **Obsidian Editorial & Kinetic Blueprint** con **GSAP 3 + ScrollTrigger + Lenis**, conservando el 100 % de la lógica de negocio local del proyecto original (`pdf-lib`, `@pdf-lib/fontkit`, `pdf.js` y motor caligráfico procedural).

## Arquitectura desacoplada

- `index.html` — Contenedor del preloader coordinado, escenario vectorial ambiental, cortina de transición, launcher editorial scrollable y los 4 espacios de trabajo + modales.
- `css/`
  - `tokens.css` — Paleta Obsidian, tipografías (`Syne`, `Space Grotesk`, `Inter`, `JetBrains Mono`), controles base y soporte `prefers-reduced-motion`.
  - `motion.css` — Preloader, máscaras cinéticas, bordes/halos reactivos al cursor (`--mx`, `--my`), cortina `clip-path` y toasts animados.
  - `launcher.css` — Hero cinético, cuadrícula interactiva 4+1 con arrastrar y soltar directo, pipeline vinculado al scroll y bento técnico.
  - `workspaces.css` — Espacios de trabajo de **Anexos PDF**, **Unir PDF**, **Editar PDF** y **Foliar PDF** (lienzos de documento en blanco papel para paridad visual exacta).
  - `modals.css` — Modales glassmorphic de selección de páginas y creación de firma.
- `js/core/`
  - `pdf-shared.js` — Utilidades PDF puras sin DOM (`window.__PdfShared`) y bus de eventos desacoplado (`window.__PdfEvents`).
  - `font-engine.js` — Carga diferida de 17 familias / 68 variantes locales Base64 WOFF (`/fonts`) e incrustación con `@pdf-lib/fontkit`.
- `js/motion.js` — Motor de Motion Graphics independiente (`window.__PdfMotion`) con GSAP 3, ScrollTrigger, Lenis, micro-interacciones magnéticas, cortina de transición y reacciones a eventos de negocio.
- `js/modules/`
  - `anexos.js` — Rotulador de Anexos y router principal (`window.__AnexoPdfApp`).
  - `merge.js` — Unir PDF con cuadrícula, rotación, uniformado A4 y modal multipágina (`window.__MergePdfApp`).
  - `foliador.js` — Foliador judicial con trazos Catmull-Rom orgánicos (`window.__FoliadorPdfApp`).
  - `editor.js` — Editor PDF vectorial completo (`window.__EditorPdfApp`).
- `fonts/` — Catálogo `catalog.json`, `manifest.json` y 68 variantes `.woff.b64`.

## Ejecución local

Sirve la carpeta con cualquier servidor estático HTTP (por ejemplo `npx serve .` o `python -m http.server 8080`) para habilitar la carga de fuentes locales desde `./fonts/`.
