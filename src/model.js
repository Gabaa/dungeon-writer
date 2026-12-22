export const STORAGE_KEY = 'dungeon-writer.project.v1';
export const EXPORT_OPTIONS_STORAGE_KEY = 'dungeon-writer.export-options.v1';
export const DEFAULT_EXPORT_OPTIONS = Object.freeze({
  mapFormat: 'svg',
  roomLabel: 'number-name',
  includeConnections: true,
});
export const ROOM_SPACING_X = 164;
export const ROOM_SPACING_Y = 132;
export const MAP_ROOM_WIDTH = 128;
export const MAP_ROOM_HEIGHT = 68;
export const MAP_PADDING = 55;

const createId = () => `room-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createRoom(number, x, y) {
  return {
    id: createId(),
    number,
    name: `Room ${number}`,
    x,
    y,
    description: '',
    descriptionHtml: '',
    keys: [],
  };
}

export function createDungeon(count = 7, title = 'Untitled Dungeon') {
  const safeCount = Math.max(1, Math.min(24, Math.round(Number(count) || 1)));
  const width = Math.ceil(Math.sqrt(safeCount));
  const height = Math.ceil(safeCount / width);
  const cells = Array.from({ length: width * height }, (_, i) => ({
    col: i % width,
    row: Math.floor(i / width),
  }));
  const roomCells = [cells.splice(Math.floor(Math.random() * cells.length), 1)[0]];

  while (roomCells.length < safeCount) {
    const frontier = cells.filter((cell) =>
      roomCells.some((room) => Math.abs(room.col - cell.col) + Math.abs(room.row - cell.row) === 1),
    );
    const next = frontier[Math.floor(Math.random() * frontier.length)];
    roomCells.push(next);
    cells.splice(cells.indexOf(next), 1);
  }

  const rooms = roomCells.map((cell, index) =>
    createRoom(index + 1, 100 + cell.col * ROOM_SPACING_X, 80 + cell.row * ROOM_SPACING_Y),
  );
  const connections = [];
  for (let i = 0; i < rooms.length; i += 1) {
    for (let j = i + 1; j < rooms.length; j += 1) {
      const a = roomCells[i];
      const b = roomCells[j];
      if (Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1) {
        connections.push({
          id: `link-${rooms[i].id}-${rooms[j].id}`,
          from: rooms[i].id,
          to: rooms[j].id,
          hidden: Math.random() < 2 / 6,
          blocked: Math.random() < 1 / 6,
        });
      }
    }
  }

  return { title, rooms, connections };
}

export function loadDungeon(storage = globalThis.localStorage) {
  const saved = storage.getItem(STORAGE_KEY);
  if (!saved) return null;
  const parsed = JSON.parse(saved);
  if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.rooms) || !Array.isArray(parsed.connections)) {
    throw new Error('Saved dungeon data is invalid.');
  }
  parsed.rooms = parsed.rooms.map((room) => {
    const keys = [];
    if (Array.isArray(room.keys)) {
      keys.push(...room.keys.map((key) => ({
        ...key,
        id: String(key.id ?? createId()),
        label: String(key.label ?? ''),
        details: String(key.details ?? ''),
        hidden: Array.isArray(key.hidden) ? key.hidden.map((item) => String(item ?? '')) : [],
        position: Number.isFinite(key.position) ? key.position : String(room.description ?? '').indexOf(String(key.label ?? '')),
        anchored: Boolean(key.anchored),
      })));
    } else {
      for (const field of ['objects', 'creatures', 'discoveries']) {
        for (const item of String(room[field] ?? '').split('\n').map((line) => line.trim()).filter(Boolean)) {
          keys.push({ id: createId(), label: item, details: '', hidden: [], position: -1 });
        }
      }
      const oldNotes = String(room.notes ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
      if (oldNotes.length) {
        keys.push({ id: createId(), label: 'Saved private notes', details: '', hidden: oldNotes, position: -1 });
      }
    }
    const { objects, creatures, discoveries, notes, ...savedRoom } = room;
    return {
      ...savedRoom,
      description: String(room.description ?? ''),
      descriptionHtml: String(room.descriptionHtml ?? ''),
      keys,
    };
  });
  parsed.connections = parsed.connections.map((connection) => {
    const { type, label, ...savedConnection } = connection;
    return {
      ...savedConnection,
      hidden: connection.hidden === true || (connection.hidden == null && type === 'secret door'),
      blocked: connection.blocked === true ||
        (connection.blocked == null && ['blocked', 'locked door'].includes(type)),
    };
  });
  delete parsed.premise;
  return parsed;
}

export function saveDungeon(dungeon, storage = globalThis.localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(dungeon));
}

export function normalizeExportOptions(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Export settings must be an object.');
  }
  const normalized = {
    mapFormat: options.mapFormat === undefined ? DEFAULT_EXPORT_OPTIONS.mapFormat : options.mapFormat,
    roomLabel: options.roomLabel === undefined ? DEFAULT_EXPORT_OPTIONS.roomLabel : options.roomLabel,
    includeConnections: options.includeConnections === undefined
      ? DEFAULT_EXPORT_OPTIONS.includeConnections
      : options.includeConnections,
  };
  if (!['svg', 'ascii'].includes(normalized.mapFormat)) throw new Error('The map format must be SVG or ASCII.');
  if (!['number-name', 'number', 'name'].includes(normalized.roomLabel)) {
    throw new Error('The room label setting is invalid.');
  }
  if (typeof normalized.includeConnections !== 'boolean') {
    throw new Error('The Connections setting must be on or off.');
  }
  return normalized;
}

export function loadExportOptions(storage = globalThis.localStorage) {
  const saved = storage.getItem(EXPORT_OPTIONS_STORAGE_KEY);
  return saved === null ? { ...DEFAULT_EXPORT_OPTIONS } : normalizeExportOptions(JSON.parse(saved));
}

export function saveExportOptions(options, storage = globalThis.localStorage) {
  const normalized = normalizeExportOptions(options);
  storage.setItem(EXPORT_OPTIONS_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function reconcileRoomKeys(room, nextDescription, keyRanges = {}) {
  const retained = [];
  for (const key of room.keys) {
    const range = keyRanges[key.id];
    if (range) {
      const label = range.label.trim();
      if (!label) continue;
      key.label = label;
      key.position = range.position + range.label.indexOf(label);
      key.anchored = true;
      retained.push(key);
    } else if (!key.anchored) {
      retained.push(key);
    }
  }
  room.keys = retained;
  room.description = nextDescription;
}

export function markdownEscape(value) {
  return String(value ?? '').replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('\n', '<br>\n');
}

function escapeSvg(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[char]);
}

export function connectionBlockerSegment(x1, y1, x2, y2, length = 14) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distance = Math.hypot(dx, dy);
  if (!distance) return null;
  const halfLength = length / 2;
  const midpointX = (x1 + x2) / 2;
  const midpointY = (y1 + y2) / 2;
  const offsetX = (dy / distance) * halfLength;
  const offsetY = (-dx / distance) * halfLength;
  return {
    x1: midpointX - offsetX,
    y1: midpointY - offsetY,
    x2: midpointX + offsetX,
    y2: midpointY + offsetY,
  };
}

function roomMapLabel(room, roomLabel) {
  const name = String(room.name || `Room ${room.number}`);
  if (roomLabel === 'number') return String(room.number);
  if (roomLabel === 'name') return name;
  return `${room.number}. ${name}`;
}

function wrapMapLabel(label, maxLength = 24) {
  const lines = [];
  for (const paragraph of String(label).split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      let remaining = word;
      while (remaining.length) {
        const available = maxLength - line.length - (line ? 1 : 0);
        if (remaining.length <= available) {
          line += `${line ? ' ' : ''}${remaining}`;
          remaining = '';
        } else if (line) {
          lines.push(line);
          line = '';
        } else {
          lines.push(remaining.slice(0, maxLength));
          remaining = remaining.slice(maxLength);
        }
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [''];
}

function mapLayout(dungeon, options, format) {
  const svg = format === 'svg';
  const horizontalGap = svg ? 64 : 8;
  const verticalGap = svg ? 40 : 4;
  const stackGap = svg ? 12 : 2;
  const padding = svg ? 36 : 0;
  const nodes = dungeon.rooms.map((room) => {
    const lines = wrapMapLabel(roomMapLabel(room, options.roomLabel));
    const maxLineLength = Math.max(...lines.map((line) => line.length));
    const asciiWidth = Math.max(7, maxLineLength + 4);
    return {
      room,
      lines,
      col: 0,
      row: 0,
      width: svg ? Math.max(116, maxLineLength * 8 + 28) : asciiWidth + (asciiWidth % 2 === 0 ? 1 : 0),
      height: svg ? Math.max(50, lines.length * 17 + 20) : lines.length + 4,
    };
  });
  if (!nodes.length) {
    return {
      nodes,
      width: svg ? 640 : 0,
      height: svg ? 330 : 0,
    };
  }

  const minX = Math.min(...nodes.map(({ room }) => Number(room.x) || 0));
  const minY = Math.min(...nodes.map(({ room }) => Number(room.y) || 0));
  for (const node of nodes) {
    node.col = Math.round(((Number(node.room.x) || 0) - minX) / ROOM_SPACING_X);
    node.row = Math.round(((Number(node.room.y) || 0) - minY) / ROOM_SPACING_Y);
  }
  nodes.sort((a, b) => a.row - b.row || a.col - b.col ||
    a.room.number - b.room.number || String(a.room.id).localeCompare(String(b.room.id)));

  const cols = [...new Set(nodes.map(({ col }) => col))].sort((a, b) => a - b);
  const rows = [...new Set(nodes.map(({ row }) => row))].sort((a, b) => a - b);
  const columnWidths = new Map(cols.map((col) => [
    col,
    Math.max(...nodes.filter((node) => node.col === col).map(({ width }) => width)),
  ]));
  const rowHeights = new Map(rows.map((row) => {
    const cells = new Map();
    for (const node of nodes.filter((item) => item.row === row)) {
      if (!cells.has(node.col)) cells.set(node.col, []);
      cells.get(node.col).push(node);
    }
    const maxCellHeight = Math.max(...[...cells.values()].map((cell) =>
      cell.reduce((height, node) => height + node.height, 0) + stackGap * (cell.length - 1),
    ));
    return [row, maxCellHeight];
  }));
  const columnOffsets = new Map();
  const rowOffsets = new Map();
  let x = padding;
  for (const col of cols) {
    columnOffsets.set(col, x);
    x += columnWidths.get(col) + horizontalGap;
  }
  let y = padding;
  for (const row of rows) {
    rowOffsets.set(row, y);
    y += rowHeights.get(row) + verticalGap;
  }
  for (const node of nodes) {
    const cell = nodes.filter((item) => item.row === node.row && item.col === node.col);
    const cellHeight = cell.reduce((height, item) => height + item.height, 0) + stackGap * (cell.length - 1);
    const cellTop = rowOffsets.get(node.row) + (rowHeights.get(node.row) - cellHeight) / 2;
    const index = cell.indexOf(node);
    node.x = Math.floor(columnOffsets.get(node.col) + (columnWidths.get(node.col) - node.width) / 2);
    node.y = Math.floor(cellTop + cell.slice(0, index).reduce((height, item) => height + item.height + stackGap, 0));
  }

  return {
    nodes,
    width: Math.max(svg ? 500 : 0, x - horizontalGap + padding),
    height: Math.max(svg ? 290 : 0, y - verticalGap + padding),
  };
}

function exportMapSvg(dungeon, options) {
  if (!dungeon.rooms.length) {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dungeon room layout" viewBox="0 0 640 330" width="640" height="330">',
      '  <title>Dungeon room layout</title>',
      '  <text x="320" y="165" text-anchor="middle" fill="#77786e" font-family="sans-serif" font-size="14">',
      '    No rooms yet.',
      '  </text>',
      '</svg>',
    ].join('\n');
  }

  const layout = mapLayout(dungeon, options, 'svg');
  const nodeById = new Map(layout.nodes.map((node) => [node.room.id, node]));
  const edges = dungeon.connections.map((link) => {
    const from = nodeById.get(link.from);
    const to = nodeById.get(link.to);
    if (!from || !to) return '';
    const statuses = [
      link.hidden ? 'hidden' : '',
      link.blocked ? 'blocked' : '',
    ].filter(Boolean);
    const fromName = from.room.name || `Room ${from.room.number}`;
    const toName = to.room.name || `Room ${to.room.number}`;
    const label = `${fromName} to ${toName}${statuses.length ? `, ${statuses.join(', ')}` : ''}`;
    const x1 = from.x + from.width / 2;
    const y1 = from.y + from.height / 2;
    const x2 = to.x + to.width / 2;
    const y2 = to.y + to.height / 2;
    const blocker = link.blocked ? connectionBlockerSegment(x1, y1, x2, y2) : null;
    return [
      `  <g role="img" aria-label="${escapeSvg(label)}">`,
      `    <title>${escapeSvg(label)}</title>`,
      '    <line',
      `      x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`,
      `      stroke="#77786e" stroke-width="2"${link.hidden ? ' stroke-dasharray="5 5"' : ''}`,
      '    />',
      ...(blocker ? [
        '    <line',
        `      x1="${blocker.x1}" y1="${blocker.y1}" x2="${blocker.x2}" y2="${blocker.y2}"`,
        '      stroke="#77786e" stroke-width="2"',
        '    />',
      ] : []),
      '  </g>',
    ].join('\n');
  }).join('\n');

  const nodes = layout.nodes.map((node) => {
    const labelStart = (node.height - (node.lines.length - 1) * 17) / 2 + 5;
    const name = node.room.name || `Room ${node.room.number}`;
    return [
      `  <g transform="translate(${node.x} ${node.y})" role="img" aria-label="${escapeSvg(`Room ${node.room.number}: ${name}`)}">`,
      `    <title>${escapeSvg(`Room ${node.room.number}: ${name}`)}</title>`,
      `    <rect width="${node.width}" height="${node.height}" rx="5" fill="#fffefa" stroke="#77786e" stroke-width="1.2"/>`,
      `    <text x="${node.width / 2}" y="${labelStart}" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#242923">`,
      ...node.lines.map((line, index) =>
        `      <tspan x="${node.width / 2}" dy="${index ? 17 : 0}">${escapeSvg(line)}</tspan>`,
      ),
      '    </text>',
      '  </g>',
    ].join('\n');
  }).join('\n');

  return [
    '<svg',
    '  xmlns="http://www.w3.org/2000/svg"',
    '  role="img" aria-label="Dungeon room layout"',
    `  viewBox="0 0 ${layout.width} ${layout.height}"`,
    `  width="${layout.width}" height="${layout.height}"`,
    '  style="display:block;max-width:100%;height:auto"',
    '>',
    `  <title>${escapeSvg(dungeon.title || 'Dungeon')} map</title>`,
    ...(edges ? [edges] : []),
    nodes,
    '</svg>',
  ].join('\n');
}

function asciiPorts(node, offset) {
  const middleX = node.x + offset + Math.floor(node.width / 2);
  const upperY = node.y + offset + 1;
  const lowerY = node.y + offset + node.lines.length + 2;
  const leftX = node.x + offset;
  const rightX = node.x + offset + node.width - 1;
  const topY = node.y + offset;
  const bottomY = node.y + offset + node.height - 1;
  return [
    { x: middleX, y: topY },
    { x: middleX, y: bottomY },
    { x: leftX, y: upperY },
    { x: leftX, y: lowerY },
    { x: rightX, y: upperY },
    { x: rightX, y: lowerY },
  ];
}

function findAsciiPath(starts, targets, width, height, blocked, occupied, avoidOccupied) {
  const size = width * height;
  const previous = new Int32Array(size);
  previous.fill(-2);
  const queue = new Int32Array(size);
  const targetSet = new Set(targets.map(({ x, y }) => y * width + x));
  let readIndex = 0;
  let writeIndex = 0;
  for (const { x, y } of starts) {
    const start = y * width + x;
    if (previous[start] !== -2) continue;
    previous[start] = -1;
    queue[writeIndex++] = start;
  }

  while (readIndex < writeIndex) {
    const current = queue[readIndex++];
    if (targetSet.has(current)) {
      const path = [];
      for (let point = current; point !== -1; point = previous[point]) {
        path.push(point);
      }
      return path.reverse();
    }
    const x = current % width;
    const y = Math.floor(current / width);
    for (const [nextX, nextY] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) {
      if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
      const next = nextY * width + nextX;
      if (previous[next] !== -2 || (blocked.has(next) && !targetSet.has(next))) continue;
      if (avoidOccupied && occupied.has(next) && !targetSet.has(next)) continue;
      previous[next] = current;
      queue[writeIndex++] = next;
    }
  }
  return null;
}

function exportMapAscii(dungeon, options) {
  const layout = mapLayout(dungeon, options, 'ascii');
  if (!layout.nodes.length) return 'No rooms yet.';

  const margin = 3;
  const width = layout.width + margin * 2;
  const height = layout.height + margin * 2;
  const canvas = Array.from({ length: height }, () => Array(width).fill(' '));
  const blocked = new Set();
  const nodes = new Map(layout.nodes.map((node) => [node.room.id, node]));

  for (const node of layout.nodes) {
    const left = node.x + margin;
    const top = node.y + margin;
    const right = left + node.width - 1;
    const bottom = top + node.height - 1;
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) blocked.add(y * width + x);
    }
    canvas[top][left] = '#';
    canvas[top][right] = '#';
    canvas[bottom][left] = '#';
    canvas[bottom][right] = '#';
    for (let x = left + 1; x < right; x += 1) {
      canvas[top][x] = '#';
      canvas[bottom][x] = '#';
    }
    for (let y = top + 1; y < bottom; y += 1) {
      canvas[y][left] = '#';
      canvas[y][right] = '#';
    }
    node.lines.forEach((line, index) => {
      const row = top + 2 + index;
      const labelLeft = options.roomLabel === 'number'
        ? left + 1 + Math.floor((node.width - 2 - line.length) / 2)
        : left + 2;
      for (let offset = 0; offset < line.length; offset += 1) {
        canvas[row][labelLeft + offset] = line[offset];
      }
    });
  }

  const occupied = new Set();
  const paths = [];
  for (const link of dungeon.connections) {
    const from = nodes.get(link.from);
    const to = nodes.get(link.to);
    if (!from || !to || from === to) continue;
    const starts = asciiPorts(from, margin);
    const targets = asciiPorts(to, margin);
    const path = findAsciiPath(starts, targets, width, height, blocked, occupied, true) ??
      findAsciiPath(starts, targets, width, height, blocked, occupied, false);
    if (!path) throw new Error(`Could not route the connection between rooms ${from.room.number} and ${to.room.number}.`);
    path.forEach((point) => occupied.add(point));
    paths.push({ link, path });
  }

  const edgeCells = new Map();
  const blockedPoints = new Set();
  for (const { link, path } of paths) {
    path.forEach((point, index) => {
      const directions = new Set();
      const x = point % width;
      const y = Math.floor(point / width);
      for (const neighborIndex of [index - 1, index + 1]) {
        if (neighborIndex < 0 || neighborIndex >= path.length) continue;
        const neighbor = path[neighborIndex];
        const neighborX = neighbor % width;
        const neighborY = Math.floor(neighbor / width);
        directions.add(neighborX === x ? (neighborY < y ? 'up' : 'down') : (neighborX < x ? 'left' : 'right'));
      }
      const edgeCell = edgeCells.get(point) ?? { directions: new Set(), onlyHidden: true };
      directions.forEach((direction) => edgeCell.directions.add(direction));
      edgeCell.onlyHidden &&= Boolean(link.hidden);
      edgeCells.set(point, edgeCell);
    });
    if (link.blocked) blockedPoints.add(path[Math.floor(path.length / 2)]);
  }
  for (const [point, edgeCell] of edgeCells) {
    const x = point % width;
    const y = Math.floor(point / width);
    if (blockedPoints.has(point)) {
      canvas[y][x] = 'X';
      continue;
    }
    const horizontal = edgeCell.directions.has('left') || edgeCell.directions.has('right');
    const vertical = edgeCell.directions.has('up') || edgeCell.directions.has('down');
    canvas[y][x] = horizontal && vertical
      ? '+'
      : horizontal
        ? (edgeCell.onlyHidden ? '.' : '-')
        : (edgeCell.onlyHidden ? ':' : '|');
  }

  const lines = canvas.map((row) => row.join('').replace(/\s+$/g, ''));
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines.at(-1)) lines.pop();
  return lines.join('\n');
}

function decodeHtmlEntities(value) {
  return value.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ({
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
  })[entity]);
}

function descriptionTextEscape(value) {
  return String(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('*', '\\*')
    .replaceAll('\n', '<br>\n');
}

function descriptionMarkdown(room) {
  if (!room.descriptionHtml) return markdownEscape(String(room.description ?? '').trim());
  const tags = String(room.descriptionHtml).matchAll(
    /<span\b[^>]*data-key-id="[^"]+"[^>]*>|<\/span\s*>|<\/?(?:strong|b)\b[^>]*>|<\/?(?:div|p)\b[^>]*>|<br\s*\/?>|&(?:amp|lt|gt|quot|#39);|<[^>]*>|[^<]+/gi,
  );
  let markdown = '';
  let boldDepth = 0;
  let keyTermDepth = 0;
  for (const [token] of tags) {
    if (/^<span\b[^>]*data-key-id=/i.test(token)) {
      if (keyTermDepth++ === 0) markdown += '**';
    } else if (/^<\/span\s*>$/i.test(token) && keyTermDepth > 0) {
      if (--keyTermDepth === 0) markdown += '**';
    } else if (/^<(?:strong|b)\b/i.test(token)) {
      if (boldDepth++ === 0) markdown += '**';
    } else if (/^<\/(?:strong|b)\s*>/i.test(token)) {
      if (boldDepth > 0 && --boldDepth === 0) markdown += '**';
    } else if (/^<\/(?:div|p)\s*>/i.test(token) || /^<br\s*\/?>$/i.test(token)) {
      markdown += '<br>\n';
    } else if (!/^<[^>]*>$/.test(token)) {
      const text = decodeHtmlEntities(token);
      markdown += descriptionTextEscape(text);
    }
  }
  return markdown.replace(/\n{3,}/g, '\n\n').trim().replace(/(?:<br>\s*)+$/g, '');
}

function capitalizeFirst(value) {
  const text = String(value ?? '');
  return text ? `${text[0].toUpperCase()}${text.slice(1)}` : text;
}

function keySection(keys) {
  if (!Array.isArray(keys) || !keys.length) return '';
  const ordered = [...keys].sort((a, b) => {
    const aPosition = Number.isFinite(a.position) && a.position >= 0 ? a.position : Number.MAX_SAFE_INTEGER;
    const bPosition = Number.isFinite(b.position) && b.position >= 0 ? b.position : Number.MAX_SAFE_INTEGER;
    return aPosition - bPosition;
  });
  return `\n${ordered.map((key) => {
    const details = String(key.details ?? '').trim();
    const bullet = `- **${markdownEscape(capitalizeFirst(key.label))}**${details ? `: ${markdownEscape(details)}` : ''}`;
    const hidden = (Array.isArray(key.hidden) ? key.hidden : [])
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)
      .map((item) => `  - ${markdownEscape(item)}`);
    return [bullet, ...hidden].join('\n');
  }).join('\n')}\n`;
}

export function exportMarkdown(dungeon, exportOptions) {
  const options = normalizeExportOptions(exportOptions);
  const title = markdownEscape(dungeon.title || 'Untitled Dungeon');
  const map = options.mapFormat === 'svg'
    ? `<div>\n${exportMapSvg(dungeon, options)}\n</div>`
    : (() => {
      const ascii = exportMapAscii(dungeon, options);
      const longestBacktickRun = Math.max(0, ...[...ascii.matchAll(/`+/g)].map(([run]) => run.length));
      const fence = '`'.repeat(Math.max(3, longestBacktickRun + 1));
      return `${fence}\n${ascii}\n${fence}`;
    })();
  const rooms = [...dungeon.rooms].sort((a, b) => a.number - b.number);
  const connections = new Map(dungeon.rooms.map((room) => [room.id, []]));
  for (const link of dungeon.connections) {
    connections.get(link.from)?.push(link);
    connections.get(link.to)?.push(link);
  }

  const roomSections = rooms.map((room) => {
    const links = connections.get(room.id) ?? [];
    const entrances = links.map((link) => {
      const otherId = link.from === room.id ? link.to : link.from;
      const other = dungeon.rooms.find((candidate) => candidate.id === otherId);
      const statuses = [
        link.hidden ? 'hidden' : '',
        link.blocked ? 'blocked' : '',
      ].filter(Boolean);
      return other ? `${other.number}${statuses.length ? ` (${statuses.map(markdownEscape).join(', ')})` : ''}` : '';
    }).filter(Boolean);

    return [
      `## ${room.number}. ${markdownEscape(room.name || `Room ${room.number}`)}\n`,
      '',
      descriptionMarkdown(room) || '_Unkeyed._',
      options.includeConnections && entrances.length ? `\n**Connections:** ${entrances.join('; ')}` : '',
      keySection(room.keys),
    ].filter(Boolean).join('\n').trimEnd();
  });

  return [
    `# ${title}`,
    '',
    '## Map',
    '',
    map,
    '',
    roomSections.join('\n\n'),
    '',
  ].filter((line, index, all) => !(line === '' && all[index - 1] === '')).join('\n');
}
