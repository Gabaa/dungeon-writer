# Dungeon Writer

A local-first workspace for sketching a dungeon layout, keying its rooms, and exporting a Markdown document.

## Run locally

```sh
npm install
npm run dev
```

The development server is for authoring and previewing the app. To create the portable, self-contained app:

```sh
npm run build
```

Open `dist/index.html` directly in a modern browser. It contains the app's styles and scripts and does not need a web server or network connection.

## Use

- Start a new dungeon in Freeform mode from the mode chooser. Guided mode is shown as coming soon; starting a new dungeon replaces the current one after confirmation if it contains authored content.
- Generate a connected layout with 5–24 rooms; each generated connection has a 2-in-6 chance of being Hidden and a 1-in-6 chance of being Blocked. Drag rooms to rearrange, add or delete rooms, and connect selected rooms. Set a connection as hidden to render it dashed, or blocked to draw a line across it.
- Select rooms to write a public description, then select words or phrases in it to create editable inline key terms. Their labels update as you edit them; deleting the full term removes its entry and can be undone from the description. Add examination or interaction details and nested hidden details to each key. Connection settings are edited by selecting a connection.
- The project is saved in browser local storage. Export a single Pandoc-friendly Markdown file with the dungeon map embedded as inline SVG; connection hidden/blocked settings are included. No image sidecar is created. Browsers that support the File System Access API offer a save dialog, and others download the file.
- To make a PDF with the map included, use Pandoc's HTML-based PDF engine:

  ```sh
  pandoc dungeon.md -o dungeon.pdf --pdf-engine=wkhtmltopdf
  ```

  This requires Pandoc and `wkhtmltopdf`. Pandoc's default LaTeX-based PDF output is not recommended for this export because it may omit the inline SVG.

Local storage is scoped to the browser and origin. For reliable persistence while developing, use the same local Vite URL. Export the Markdown file as a portable backup.

## Checks

```sh
npm test
npm run build
```

## Publish to GitHub Pages

Pushing to `main` runs the [Pages workflow](.github/workflows/publish-pages.yml). It runs the tests, builds the single-file app, and publishes `dist/` to the `pages` branch. GitHub Pages serves the root of that branch at <https://gabaa.github.io/dungeon-writer/>.