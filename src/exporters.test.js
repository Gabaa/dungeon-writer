import test from 'node:test';
import assert from 'node:assert/strict';
import { MarkdownExporter, PdfExporter, renderMarkdownHtml } from './exporters.js';
import { createDungeon, exportMarkdown } from './model.js';

test('PDF Markdown rendering preserves the complete inline SVG map', () => {
  const markdown = exportMarkdown(createDungeon(7));
  const svgStart = markdown.indexOf('<svg');
  const svgEnd = markdown.indexOf('</svg>', svgStart) + '</svg>'.length;
  const rendered = renderMarkdownHtml(markdown);
  const renderedSvgStart = rendered.indexOf('<svg');
  const renderedSvgEnd = rendered.indexOf('</svg>', renderedSvgStart) + '</svg>'.length;

  assert.equal(rendered.slice(renderedSvgStart, renderedSvgEnd), markdown.slice(svgStart, svgEnd));
});

test('Markdown exporter returns the existing document as a downloadable Markdown file', async () => {
  const dungeon = createDungeon(1, 'The|Vault');
  const file = new MarkdownExporter().export(dungeon);

  assert.equal(file.filename, 'the-vault.md');
  assert.equal(file.blob.type, 'text/markdown;charset=utf-8');
  assert.equal(await file.blob.text(), exportMarkdown(dungeon));
});

test('Markdown exporter applies map, label, and Connections options', async () => {
  const dungeon = createDungeon(1);
  dungeon.rooms[0].name = 'Vault';
  const file = new MarkdownExporter().export(dungeon, {
    mapFormat: 'ascii',
    roomLabel: 'name',
    includeConnections: false,
  });
  const markdown = await file.blob.text();
  const mapStart = markdown.indexOf('```\n') + 4;
  const map = markdown.slice(mapStart, markdown.indexOf('\n```', mapStart));

  assert.match(markdown, /```\n\s+#+/);
  assert.match(map, /Vault/);
  assert.doesNotMatch(map, /<svg|1\. Vault/);
  assert.doesNotMatch(markdown, /\*\*Connections:\*\*/);
  assert.match(renderMarkdownHtml(markdown), /<pre><code>[\s\S]*Vault/);
});

test('PDF exporter passes generated Markdown to the browser PDF renderer', async () => {
  const dungeon = createDungeon(1, 'The Vault');
  let source;
  const expectedBlob = new Blob(['pdf'], { type: 'application/pdf' });
  const exporter = new PdfExporter(async (markdown) => {
    source = markdown;
    return expectedBlob;
  });

  const file = await exporter.export(dungeon);

  assert.equal(source, exportMarkdown(dungeon));
  assert.match(source, /<svg\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.equal(file.filename, 'the-vault.pdf');
  assert.equal(file.blob, expectedBlob);
});

test('PDF exporter passes the same selected Markdown options to its renderer', async () => {
  const dungeon = createDungeon(1, 'The Vault');
  let source;
  const options = { mapFormat: 'ascii', roomLabel: 'number', includeConnections: false };
  const exporter = new PdfExporter(async (markdown) => {
    source = markdown;
    return new Blob(['pdf'], { type: 'application/pdf' });
  });

  await exporter.export(dungeon, options);

  assert.equal(source, exportMarkdown(dungeon, options));
  assert.match(source, /```\n\s+#+/);
  assert.doesNotMatch(source, /\*\*Connections:\*\*/);
});
