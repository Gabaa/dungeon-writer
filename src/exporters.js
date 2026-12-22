import { marked } from 'marked';
import { exportMarkdown } from './model.js';

function exportFilename(dungeon, extension) {
  const base = (dungeon.title || 'dungeon')
    .trim()
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'dungeon';
  return `${base}.${extension}`;
}

export function renderMarkdownHtml(markdown) {
  const mapStart = markdown.indexOf('<div>\n<svg');
  if (mapStart === -1) return marked.parse(markdown);

  const svgStart = mapStart + '<div>\n'.length;
  const svgEnd = markdown.indexOf('</svg>', svgStart);
  if (svgEnd === -1) throw new Error('The dungeon map in the Markdown export is invalid.');

  const svgMarkup = markdown.slice(svgStart, svgEnd + '</svg>'.length);
  let placeholder = 'DUNGEON_WRITER_PDF_MAP_PLACEHOLDER';
  while (markdown.includes(placeholder)) placeholder += '_';
  const withoutSvg = markdown.slice(0, svgStart) + placeholder + markdown.slice(svgEnd + '</svg>'.length);
  const html = marked.parse(withoutSvg);
  if (!html.includes(placeholder)) throw new Error('Could not preserve the dungeon map for PDF export.');
  return html.replace(placeholder, svgMarkup);
}

export class MarkdownExporter {
  export(dungeon, options) {
    return {
      filename: exportFilename(dungeon, 'md'),
      blob: new Blob([exportMarkdown(dungeon, options)], { type: 'text/markdown;charset=utf-8' }),
    };
  }
}

async function rasterizeSvg(svg) {
  const width = Number(svg.getAttribute('width'));
  const height = Number(svg.getAttribute('height'));
  if (!width || !height) throw new Error('The dungeon map has invalid dimensions.');

  const svgSource = svg.cloneNode(true);
  svgSource.removeAttribute('style');
  const sourceUrl = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svgSource)], { type: 'image/svg+xml;charset=utf-8' }),
  );
  try {
    const image = new Image();
    image.src = sourceUrl;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the dungeon map for PDF export.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const raster = document.createElement('img');
    raster.src = canvas.toDataURL('image/png');
    raster.width = width;
    raster.height = height;
    raster.alt = svg.getAttribute('aria-label') || 'Dungeon map';
    raster.className = 'pdf-map-image';
    svg.replaceWith(raster);
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

function groupRoomSections(documentNode) {
  const isRoomHeading = (element) => element.matches('h2') && /^\d+\./.test(element.textContent.trim());
  const headings = [...documentNode.querySelectorAll('h2')].filter(isRoomHeading);

  for (const heading of headings) {
    const section = document.createElement('section');
    section.className = 'pdf-room';
    heading.before(section);

    let sibling = section.nextElementSibling;
    while (sibling && (sibling === heading || !isRoomHeading(sibling))) {
      const next = sibling.nextElementSibling;
      section.append(sibling);
      sibling = next;
    }
  }
}

function fitPreformattedBlocks(documentNode) {
  for (const block of documentNode.querySelectorAll('pre')) {
    const availableWidth = block.clientWidth;
    const contentWidth = block.scrollWidth;
    if (!availableWidth || contentWidth <= availableWidth) continue;

    const fontSize = Number.parseFloat(getComputedStyle(block).fontSize);
    if (!Number.isFinite(fontSize)) continue;
    block.style.fontSize = `${Math.max(4, fontSize * availableWidth / contentWidth)}px`;
  }
}

async function renderMarkdownPdf(markdown) {
  const [{ default: DOMPurify }, { default: html2pdf }] = await Promise.all([
    import('dompurify'),
    import('html2pdf.js'),
  ]);
  const documentNode = document.createElement('article');
  documentNode.className = 'pdf-export-document';
  documentNode.innerHTML = DOMPurify.sanitize(renderMarkdownHtml(markdown), {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: ['img', 'image', 'iframe', 'video', 'audio'],
  });
  groupRoomSections(documentNode);
  await Promise.all([...documentNode.querySelectorAll('svg')].map(rasterizeSvg));
  document.body.append(documentNode);
  fitPreformattedBlocks(documentNode);

  try {
    return await html2pdf()
      .set({
        margin: [14, 16, 16, 16],
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, backgroundColor: '#fffefa' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: {
          mode: ['css', 'legacy'],
          avoid: ['h1', 'h2', 'h3', 'p', 'li', '.pdf-room', '.pdf-map-image'],
        },
      })
      .from(documentNode)
      .outputPdf('blob');
  } finally {
    documentNode.remove();
  }
}

export class PdfExporter {
  constructor(renderPdf = renderMarkdownPdf) {
    this.renderPdf = renderPdf;
  }

  async export(dungeon, options) {
    const markdown = exportMarkdown(dungeon, options);
    return {
      filename: exportFilename(dungeon, 'pdf'),
      blob: await this.renderPdf(markdown),
    };
  }
}
