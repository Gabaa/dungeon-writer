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
- The project is saved in browser local storage. Export a Pandoc-friendly Markdown file; browsers that support the File System Access API offer a save dialog, and others download the file.

Local storage is scoped to the browser and origin. For reliable persistence while developing, use the same local Vite URL. Export the Markdown file as a portable backup.

## Checks

```sh
npm test
npm run build
```

## Publish to GitHub Pages

Pushing to `main` runs the [Pages workflow](.github/workflows/publish-pages.yml). It runs the tests, builds the single-file app, and publishes `dist/` to the `pages` branch. In the repository's **Settings → Pages**, select **Deploy from a branch**, then choose `pages` and `/(root)`.