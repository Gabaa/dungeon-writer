# Dungeon Writer

A local-first workspace for sketching a dungeon layout, keying its rooms, and exporting Markdown or PDF.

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
- The project and export preferences are saved in browser local storage. Choose a map format (clean inline SVG by default, or an ASCII map in a fenced code block), room labels (number and name by default, number only, or name only), and whether to include each room's Connections text (included by default). These choices apply to both Markdown and PDF exports. The SVG uses dashed lines for Hidden connections and a crossbar for Blocked ones; the ASCII map uses `#` for room walls, dashed marks for Hidden connections, and `X` for Blocked ones. The PDF is generated in the browser from the same selected Markdown content, and no image sidecar is created. Browsers that support the File System Access API offer a save dialog for Markdown, and others download the file.

Local storage is scoped to the browser and origin. For reliable persistence while developing, use the same local Vite URL. Export the Markdown file as a portable backup.

## Checks

```sh
npm test
npm run build
```

## Publish to GitHub Pages

Pushing to `main` runs the [Pages workflow](.github/workflows/publish-pages.yml). It runs the tests, builds the single-file app, and publishes `dist/` to the `pages` branch. GitHub Pages serves the root of that branch at <https://gabaa.github.io/dungeon-writer/>.