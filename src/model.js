export const STORAGE_KEY = 'dungeon-writer.project.v1';
export const ROOM_SPACING_X = 164;
export const ROOM_SPACING_Y = 132;

const createId = () => `room-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createRoom(number, x, y) {
  return {
    id: createId(),
    number,
    name: `Room ${number}`,
    x,
    y,
    description: '',
    objects: '',
    creatures: '',
    discoveries: '',
    notes: '',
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
          type: 'open passage',
          label: '',
        });
      }
    }
  }

  return { title, premise: '', rooms, connections };
}

export function loadDungeon(storage = globalThis.localStorage) {
  const saved = storage.getItem(STORAGE_KEY);
  if (!saved) return null;
  const parsed = JSON.parse(saved);
  if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.rooms) || !Array.isArray(parsed.connections)) {
    throw new Error('Saved dungeon data is invalid.');
  }
  return parsed;
}

export function saveDungeon(dungeon, storage = globalThis.localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(dungeon));
}

export function markdownEscape(value) {
  return String(value ?? '').replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('\n', '<br>\n');
}

function listSection(title, content) {
  const items = String(content ?? '')
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!items.length) return '';
  return `\n**${title}**\n\n${items.map((item) => `- ${markdownEscape(item)}`).join('\n')}\n`;
}

export function exportMarkdown(dungeon) {
  const title = markdownEscape(dungeon.title || 'Untitled Dungeon');
  const premise = String(dungeon.premise ?? '').trim();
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
      return other ? `${other.number} (${markdownEscape(link.type)}${link.label ? `: ${markdownEscape(link.label)}` : ''})` : '';
    }).filter(Boolean);

    return [
      `## ${room.number}. ${markdownEscape(room.name || `Room ${room.number}`)}`,
      '',
      String(room.description ?? '').trim() ? markdownEscape(room.description.trim()) : '_Unkeyed._',
      entrances.length ? `\n**Connections:** ${entrances.join('; ')}` : '',
      listSection('Objects', room.objects),
      listSection('Creatures', room.creatures),
      listSection('Discoveries', room.discoveries),
      String(room.notes ?? '').trim() ? `\n> **GM notes:** ${markdownEscape(room.notes.trim())}\n` : '',
    ].filter(Boolean).join('\n');
  });

  return [
    `# ${title}`,
    '',
    premise ? markdownEscape(premise) : '',
    '',
    '## Map',
    '',
    '_See the editable map in Dungeon Writer._',
    '',
    ...roomSections,
    '',
  ].filter((line, index, all) => !(line === '' && all[index - 1] === '')).join('\n');
}
