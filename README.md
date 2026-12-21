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

- Generate a connected layout with 5–24 rooms, drag rooms to rearrange, add or delete rooms, and connect selected rooms.
- Select rooms to add a description, objects/features, creatures, discoveries, and GM notes. Passage type and details are edited by selecting a connection.
- The project is saved in browser local storage. Export a single Pandoc-friendly Markdown file with the dungeon map embedded as inline SVG; no image sidecar is created. Browsers that support the File System Access API offer a save dialog, and others download the file.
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