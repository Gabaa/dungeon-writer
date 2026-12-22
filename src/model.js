export const STORAGE_KEY = 'dungeon-writer.project.v1';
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

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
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

function exportMapSvg(dungeon) {
  if (!dungeon.rooms.length) {
    return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dungeon room layout" viewBox="0 0 640 330" width="640" height="330">
  <title>Dungeon room layout</title>
  <text x="320" y="165" text-anchor="middle" fill="#77786e" font-family="sans-serif" font-size="14">No rooms yet.</text>
</svg>`;
  }

  const minX = Math.min(...dungeon.rooms.map((room) => room.x));
  const minY = Math.min(...dungeon.rooms.map((room) => room.y));
  const maxX = Math.max(...dungeon.rooms.map((room) => room.x));
  const maxY = Math.max(...dungeon.rooms.map((room) => room.y));
  const offsetX = MAP_PADDING - minX;
  const offsetY = MAP_PADDING - minY;
  const width = Math.max(500, maxX - minX + MAP_ROOM_WIDTH + MAP_PADDING * 2);
  const height = Math.max(290, maxY - minY + MAP_ROOM_HEIGHT + MAP_PADDING * 2);
  const position = (room) => ({ x: room.x + offsetX, y: room.y + offsetY });

  const edges = dungeon.connections.map((link) => {
    const from = dungeon.rooms.find((room) => room.id === link.from);
    const to = dungeon.rooms.find((room) => room.id === link.to);
    if (!from || !to) return '';
    const a = position(from);
    const b = position(to);
    const statuses = [
      link.hidden ? 'hidden' : '',
      link.blocked ? 'blocked' : '',
    ].filter(Boolean);
    const label = `${from.name} to ${to.name}${statuses.length ? `, ${statuses.join(', ')}` : ''}`;
    const x1 = a.x + MAP_ROOM_WIDTH / 2;
    const y1 = a.y + MAP_ROOM_HEIGHT / 2;
    const x2 = b.x + MAP_ROOM_WIDTH / 2;
    const y2 = b.y + MAP_ROOM_HEIGHT / 2;
    const blocker = link.blocked ? connectionBlockerSegment(x1, y1, x2, y2) : null;
    return `<g role="img" aria-label="${escapeSvg(label)}">
  <title>${escapeSvg(label)}</title>
  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#c8c9bc" stroke-width="2"${link.hidden ? ' stroke-dasharray="4 5"' : ''}/>
  ${blocker ? `<line x1="${blocker.x1}" y1="${blocker.y1}" x2="${blocker.x2}" y2="${blocker.y2}" stroke="#c8c9bc" stroke-width="2"/>` : ''}
</g>`;
  }).join('');

  const nodes = dungeon.rooms.map((room) => {
    const p = position(room);
    const name = room.name || `Room ${room.number}`;
    const keyed = room.description.trim() || room.keys?.length;
    return `<g transform="translate(${p.x} ${p.y})" role="img" aria-label="${escapeSvg(`Room ${room.number}: ${name}`)}">
  <title>${escapeSvg(`Room ${room.number}: ${name}`)}</title>
  <rect width="${MAP_ROOM_WIDTH}" height="${MAP_ROOM_HEIGHT}" rx="12" fill="#fffefa" stroke="#dcded3" stroke-width="1.2"/>
  <circle cx="23" cy="24" r="13" fill="#edece4"/>
  <text x="23" y="28" text-anchor="middle" font-family="monospace" font-size="10" fill="#77786e">${escapeSvg(room.number)}</text>
  <text x="45" y="27" font-family="sans-serif" font-size="11" font-weight="600" fill="#33372f">${escapeSvg(truncate(name, 13))}</text>
  <text x="15" y="53" font-family="monospace" font-size="7" letter-spacing=".8" fill="#aaa99c">${keyed ? 'KEYED' : 'UNKEYED'}</text>
  <circle cx="111" cy="53" r="3" fill="#d4d1c5"/>
</g>`;
  }).join('');

  const grid = Array.from({ length: 10 }, (_, i) =>
    `<circle cx="${(i % 5) * 90 + 28}" cy="${Math.floor(i / 5) * 90 + 30}" r="1"/>`,
  ).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dungeon room layout" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="display:block;max-width:100%;height:auto">
  <title>${escapeSvg(dungeon.title || 'Dungeon')} map</title>
  <g fill="#e7e5dc">${grid}</g>
  ${edges}
  ${nodes}
</svg>`;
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

export function exportMarkdown(dungeon) {
  const title = markdownEscape(dungeon.title || 'Untitled Dungeon');
  const map = `<div>\n${exportMapSvg(dungeon)}\n</div>`;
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
      entrances.length ? `\n**Connections:** ${entrances.join('; ')}` : '',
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
