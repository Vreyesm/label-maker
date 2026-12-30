# Labela

A browser-based label designer built with plain HTML, CSS and JavaScript. No backend, accounts or runtime dependencies. The interface is currently in Spanish.

**[Try the live demo on Cloudflare Pages](https://label-maker-1ag.pages.dev/)**

## Features

- Templates and custom label sizes (10–300 mm), with horizontal or vertical orientation.
- Text, images, shapes, EAN-13 and Code 39 barcodes.
- Editable tables with cell formatting and row/column controls.
- Drag, resize, rotate, alignment guides, text fitting and undo/redo.
- CSV fields, dates and configurable sequential numbers; batches of up to 500 labels.
- Browser printing, SVG export, JSON import/export and local design storage.
- Responsive layout and offline use after the first online visit.

## Run locally

Requires **Node.js 22+** and **Python 3** for these commands:

```sh
git clone https://github.com/Vreyesm/label-maker.git
cd label-maker
npm run build
python3 -m http.server 8080 --directory dist
```

Open **http://localhost:8080**. No `npm install` or API keys are needed to build or run the app.

The build validates the JavaScript, runs unit checks and generates `dist/sw.js` with a content-based cache revision. Run it again after changing app files.

## Adding images

Copy an image and choose **Pegar imagen** in the toolbar or under **Elementos**. If the browser blocks clipboard access, click the canvas and press Ctrl+V or ⌘V. You can also choose **＋ Imagen** to open a file or drop an image file onto the canvas. PNG, JPEG and WebP files up to 3 MB each are supported. Images start centered with their original proportions. Drag to move, resize or rotate them. JSON and SVG exports include the image data.

## Formatting text

Select a text box or a table cell, row or column to change its font and color in the toolbar.
Choose a color with the swatch or enter a six-digit hexadecimal code.
To use multiple fonts or colors in one text box, edit it on the canvas, highlight the characters to change and use the same toolbar controls. Press Ctrl+Enter or ⌘+Enter to finish editing.
Arial Black and Ink Free use the fonts installed on your device. The browser uses a fallback when either font is unavailable.

## Dynamic fields and printing

Use placeholders in text boxes or table cells:

| Field | Value |
| --- | --- |
| `{{product}}` | Value from a matching CSV column (use your own column names). |
| `{{numero}}` | Sequential number, starting at the configured value. |
| `{{fecha}}` / `{{fecha_iso}}` | Local date: DD/MM/YYYY or YYYY-MM-DD. |
| `{{hora}}` / `{{fecha_hora}}` | Local time or date and time. |

Set the counter start in **Impresión → Inicio del correlativo** (**Ajustes** on mobile). It advances per generated label, including copies: start 40 produces 0040, 0041, 0042. Each print batch starts at the configured value. Date/time fields refresh when printing, using one timestamp per batch.

Choose the printer, paper size and orientation in the system print dialog. Use **100% scale**, no margins, headers or footers. Set quantities in the app and leave **one copy** in the system dialog for sequential numbering. Test one label before printing a batch.

BarTender `.btw` files and direct ZPL/TSPL printing are not supported.

## Offline use and storage

Visit once with Internet and wait for the cloud/check icon (`Offline listo`). You can then reload or reopen the same URL in the same browser without Internet. Use **Actualizar** when offered to load a new version.

Designs, images and CSV data stay in your browser; there is no server-side storage. Clearing site data can remove saved designs and the offline copy. Export JSON backups to keep designs or move them between devices or domains. Offline support requires HTTPS or localhost.

## Deploy to Cloudflare Pages

Connect your fork through **Workers & Pages → Pages → Connect to Git**:

| Setting | Value |
| --- | --- |
| Framework preset | None |
| Build command | `npm run build` |
| Output directory | `dist` |
| Build Node.js version | 22 or newer |

Deploy from the repository root. No application secrets, database bindings or API keys are required. Git-connected Pages projects can deploy production and PR previews automatically.

## Development

Editor logic lives in `dist/app.js`; responsive panels in `dist/mobile.js`; offline support in `dist/offline.js` and `sw.template.js`.

```sh
npm test
```

Optional Chromium checks, also run in CI:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install --with-deps chromium
npm run build
node verify-layout.cjs
node verify-offline.cjs
```

Issues and pull requests are welcome. For bugs, include reproduction steps, browser details and a sample design when possible. Check desktop/mobile layouts and offline behavior for UI changes.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 [Vreyesm](https://github.com/Vreyesm).

You may use, modify and distribute the project, including commercially, provided you retain the copyright and license notices.
