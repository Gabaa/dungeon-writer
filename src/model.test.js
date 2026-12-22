import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDungeon,
  DEFAULT_EXPORT_OPTIONS,
  EXPORT_OPTIONS_STORAGE_KEY,
  exportMarkdown,
  loadExportOptions,
  loadDungeon,
  normalizeExportOptions,
  reconcileRoomKeys,
  saveExportOptions,
  saveDungeon,
  STORAGE_KEY,
} from './model.js';

test('generated dungeon has requested room count and every room is connected', () => {
  const dungeon = createDungeon(12);
  assert.equal(dungeon.rooms.length, 12);
  assert.equal('premise' in dungeon, false);
  const seen = new Set([dungeon.rooms[0].id]);
  while (true) {
    const before = seen.size;
    for (const link of dungeon.connections) {
      if (seen.has(link.from)) seen.add(link.to);
      if (seen.has(link.to)) seen.add(link.from);
    }
    if (seen.size === before) break;
  }
  assert.equal(seen.size, dungeon.rooms.length);
});

test('generator clamps requested room count', () => {
  assert.equal(createDungeon(0).rooms.length, 1);
  assert.equal(createDungeon(80).rooms.length, 24);
});

test('generated connections randomize hidden and blocked flags independently', () => {
  const originalRandom = Math.random;
  const values = [0.1, 0.1, 0.1, 0.2, 0.3, 0.4, 0.25, 0.15, 0.34, 0.17];
  let index = 0;
  Math.random = () => values[index++] ?? 0.9;
  try {
    const dungeon = createDungeon(3);
    assert.deepEqual(dungeon.connections.map(({ hidden, blocked }) => ({ hidden, blocked })), [
      { hidden: true, blocked: true },
      { hidden: false, blocked: false },
    ]);
  } finally {
    Math.random = originalRandom;
  }
});

test('Markdown contains public prose and ordered object-oriented room keys', () => {
  const dungeon = createDungeon(2, 'The|Vault');
  dungeon.premise = 'Below the hill';
  dungeon.rooms[0].name = 'A|B';
  dungeon.rooms[0].description = 'First line\nSecond line';
  dungeon.rooms[0].descriptionHtml = 'First line<br>Second line beside the <span class="key-term" data-key-id="key-1">rusty key</span>';
  dungeon.rooms[0].description = 'First line\nSecond line beside the rusty key';
  dungeon.rooms[0].keys = [
    { id: 'key-2', label: 'silver bell', details: '', hidden: [], position: 80 },
    { id: 'key-1', label: 'rusty key', details: 'It opens the cellar.', hidden: ['The lock is trapped.'], position: 38 },
  ];
  const markdown = exportMarkdown(dungeon);
  assert.match(markdown, /^# The\\\|Vault/m);
  assert.match(markdown, /## 1\. A\\\|B/);
  assert.match(markdown, /## 1\. A\\\|B\n\nFirst line/);
  assert.match(markdown, /First line<br>\nSecond line/);
  assert.match(markdown, /beside the \*\*rusty key\*\*/);
  assert.match(markdown, /- \*\*Rusty key\*\*: It opens the cellar\.\n  - The lock is trapped\.\n- \*\*Silver bell\*\*/);
  assert.doesNotMatch(markdown, /Below the hill/);
});

test('Markdown includes connection flags for linked rooms', () => {
  const dungeon = createDungeon(2);
  const [first, second] = dungeon.rooms;
  dungeon.connections[0].hidden = true;
  dungeon.connections[0].blocked = true;
  first.keys = [{ id: 'key-1', label: 'Stone basin', details: '', hidden: ['Only visible at night'] }];
  const markdown = exportMarkdown(dungeon);
  assert.match(markdown, /Connections:\*\* 2 \(hidden, blocked\)/);
  assert.match(markdown, /- \*\*Stone basin\*\*\n  - Only visible at night/);
  assert.ok(markdown.includes(`## ${second.number}. ${second.name}`));
  assert.match(markdown, /Only visible at night\n\n## 2\./);
});

test('saved legacy room sections migrate into object keys without losing details', () => {
  const { keys, descriptionHtml, ...legacyRoom } = createDungeon(1).rooms[0];
  const saved = {
    title: 'Old dungeon',
    premise: 'Old premise',
    rooms: [{
      ...legacyRoom,
      objects: 'Rusty key\nSilver bell',
      creatures: 'A sleeping guard',
      discoveries: 'A map under the rug',
      notes: 'Only visible at night',
    }],
    connections: [],
  };
  const storage = { getItem: () => JSON.stringify(saved) };
  const loaded = loadDungeon(storage);
  const [room] = loaded.rooms;
  assert.deepEqual(room.keys.map(({ label }) => label), [
    'Rusty key', 'Silver bell', 'A sleeping guard', 'A map under the rug', 'Saved private notes',
  ]);
  assert.deepEqual(room.keys.at(-1).hidden, ['Only visible at night']);
  assert.equal('objects' in room, false);
  assert.equal('premise' in loaded, false);
});

test('deleting a keyed occurrence removes its entry even if the word appears elsewhere', () => {
  const description = 'A key hangs beside another key.';
  const key = {
    id: 'key-second',
    label: 'key',
    details: 'It opens the gate.',
    hidden: ['The gate is trapped.'],
    position: description.lastIndexOf('key'),
    anchored: true,
  };
  const room = { description, keys: [key] };
  reconcileRoomKeys(room, 'A key hangs beside another .', {});
  assert.deepEqual(room.keys, []);
  assert.equal(room.description, 'A key hangs beside another .');
});

test('editing text inside a keyed area updates its label until the area is empty', () => {
  const key = { id: 'key-hinge', label: 'rusty hinge', details: '', hidden: [], position: 2 };
  const room = { description: 'A rusty hinge swings loose.', keys: [key] };
  const partialDescription = 'A rusty hing swings loose.';
  reconcileRoomKeys(room, partialDescription, {
    [key.id]: { label: 'rusty hing', position: 2 },
  });
  assert.equal(room.keys[0].label, 'rusty hing');

  reconcileRoomKeys(room, 'A  swings loose.', {});
  assert.deepEqual(room.keys, []);
});

test('Markdown embeds a self-contained SVG map with escaped room labels', () => {
  const dungeon = createDungeon(2, 'The Vault');
  dungeon.connections[0].hidden = false;
  dungeon.connections[0].blocked = false;
  dungeon.rooms[0].x = 12;
  dungeon.rooms[0].y = 30;
  dungeon.rooms[1].x = 176;
  dungeon.rooms[1].y = 162;
  dungeon.rooms[0].name = `A & "secret" 'quote'`;
  const markdown = exportMarkdown(dungeon);
  const svg = markdown.slice(markdown.indexOf('<svg'), markdown.indexOf('</svg>') + '</svg>'.length);
  assert.match(markdown, /<svg\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<line\n\s+x1="\d+" y1="\d+" x2="\d+" y2="\d+"/);
  assert.doesNotMatch(svg, /stroke-dasharray|KEYED|UNKEYED|<circle/);
  assert.match(svg, /<tspan[^>]*>1\. A &amp; &quot;secret&quot; &apos;quote&apos;<\/tspan>/);
  assert.match(svg, /A &amp; &quot;secret&quot; &apos;quote&apos;/);
  assert.doesNotMatch(svg, /A & "secret"/);
  assert.match(markdown, /<div>\n<svg/);
  assert.match(svg, /\n  <g transform=[\s\S]*\n    <rect/);
  assert.doesNotMatch(svg, /<img[^>]+src=/);
});

test('Markdown map renders hidden connections dashed and blocked connections crossed', () => {
  const dungeon = createDungeon(2);
  dungeon.rooms[0].x = 12;
  dungeon.rooms[0].y = 30;
  dungeon.rooms[1].x = 176;
  dungeon.rooms[1].y = 162;
  dungeon.connections[0].hidden = true;
  dungeon.connections[0].blocked = true;

  const markdown = exportMarkdown(dungeon);
  const svg = markdown.slice(markdown.indexOf('<svg'), markdown.indexOf('</svg>') + '</svg>'.length);
  assert.match(svg, /stroke-dasharray="5 5"/);
  assert.equal((svg.match(/<line/g) ?? []).length, 2);
  assert.match(svg, /stroke="#77786e" stroke-width="2"/);
});

test('Markdown map remains valid for an empty dungeon', () => {
  const markdown = exportMarkdown({ title: 'Empty', rooms: [], connections: [] });
  assert.match(markdown, /<svg[^>]+viewBox="0 0 640 330"/);
  assert.match(markdown, />\s+No rooms yet\.\s+<\/text>/);
  assert.doesNotMatch(markdown, /NaN|undefined/);
});

test('ASCII export is fenced, preserves grid connections, and marks Hidden and Blocked', () => {
  const dungeon = createDungeon(2);
  dungeon.rooms[0].x = 100;
  dungeon.rooms[1].x = 264;
  dungeon.rooms[0].y = 80;
  dungeon.rooms[1].y = 80;
  dungeon.connections[0].hidden = true;
  dungeon.connections[0].blocked = true;

  const markdown = exportMarkdown(dungeon, { mapFormat: 'ascii', includeConnections: false });

  assert.match(markdown, /```\n\s+#+\s+#+[\s\S]*\.[X.]*[\s\S]*#+\s+#+/);
  assert.match(markdown, /#\s+1\. Room 1\s+#/);
  assert.match(markdown, /X/);
  assert.doesNotMatch(markdown, /<svg/);
  assert.doesNotMatch(markdown, /\*\*Connections:\*\*/);
  assert.match(markdown, /1\. Room 1/);
  assert.match(markdown, /2\. Room 2/);
});

test('ASCII export centers number-only room labels in their boxes', () => {
  const dungeon = createDungeon(2);
  dungeon.rooms[0].number = 1;
  dungeon.rooms[1].number = 12;
  dungeon.connections = [];

  const markdown = exportMarkdown(dungeon, { mapFormat: 'ascii', roomLabel: 'number' });
  const mapStart = markdown.indexOf('```\n') + 4;
  const map = markdown.slice(mapStart, markdown.indexOf('\n```', mapStart));
  const labels = new Map();

  for (const line of map.split('\n')) {
    for (const match of line.matchAll(/#\s*(\d+)\s*#/g)) {
      const content = match[0].slice(1, -1);
      const leftPadding = content.indexOf(match[1]);
      const rightPadding = content.length - leftPadding - match[1].length;
      labels.set(match[1], Math.abs(leftPadding - rightPadding));
    }
  }
  assert.deepEqual(labels.get('1'), 0);
  assert.equal(labels.get('12'), 1);
});

test('ASCII export keeps sparse grid columns in their original left-to-right order', () => {
  const dungeon = createDungeon(7);
  const positions = [
    [100, 80, 'LeftTop'],
    [428, 80, 'RightTop'],
    [100, 212, 'LeftMiddle'],
    [264, 212, 'CenterMiddle'],
    [428, 212, 'RightMiddle'],
    [100, 344, 'LeftBottom'],
    [428, 344, 'RightBottom'],
  ];
  dungeon.connections = [];
  dungeon.rooms.forEach((room, index) => {
    [room.x, room.y, room.name] = positions[index];
  });

  const markdown = exportMarkdown(dungeon, { mapFormat: 'ascii' });
  const mapStart = markdown.indexOf('```\n') + 4;
  const map = markdown.slice(mapStart, markdown.indexOf('\n```', mapStart));
  const labelPosition = (label) => {
    const line = map.split('\n').find((candidate) => candidate.includes(label));
    assert.ok(line, `Expected ${label} in the ASCII map.`);
    return line.indexOf(label);
  };

  assert.ok(labelPosition('1. LeftTop') < labelPosition('4. CenterMiddle'));
  assert.ok(labelPosition('4. CenterMiddle') < labelPosition('2. RightTop'));
});

test('ASCII export deterministically routes crossing links and rooms sharing a grid cell', () => {
  const dungeon = createDungeon(4);
  dungeon.rooms[0].name = 'A Very Long Ancient Archive Name That Needs Multiple Lines';
  dungeon.rooms[0].x = 100;
  dungeon.rooms[0].y = 80;
  dungeon.rooms[1].x = 100;
  dungeon.rooms[1].y = 80;
  dungeon.rooms[2].x = 264;
  dungeon.rooms[2].y = 80;
  dungeon.rooms[3].x = 264;
  dungeon.rooms[3].y = 212;
  dungeon.connections = [
    { id: 'a', from: dungeon.rooms[0].id, to: dungeon.rooms[3].id, hidden: true, blocked: false },
    { id: 'b', from: dungeon.rooms[1].id, to: dungeon.rooms[2].id, hidden: false, blocked: true },
    { id: 'c', from: dungeon.rooms[0].id, to: dungeon.rooms[1].id, hidden: false, blocked: false },
    { id: 'd', from: dungeon.rooms[2].id, to: dungeon.rooms[3].id, hidden: false, blocked: false },
  ];
  const options = { mapFormat: 'ascii' };
  const first = exportMarkdown(dungeon, options);
  const second = exportMarkdown(dungeon, options);
  const mapStart = first.indexOf('```\n') + 4;
  const map = first.slice(mapStart, first.indexOf('\n```', mapStart));
  assert.equal(first, second);
  for (const room of dungeon.rooms.slice(1)) assert.ok(map.includes(room.name));
  assert.match(map, /A Very Long Ancient/);
  assert.match(map, /Archive Name That Needs/);
  assert.match(map, /Multiple Lines/);
  assert.match(map, /[.:]/);
  assert.match(map, /X/);
});

test('map label and Connections export options apply independently', () => {
  const dungeon = createDungeon(2);
  dungeon.rooms[0].name = 'The Sunken Archive';
  const numberOnly = exportMarkdown(dungeon, {
    mapFormat: 'svg',
    roomLabel: 'number',
    includeConnections: false,
  });
  const nameOnly = exportMarkdown(dungeon, {
    mapFormat: 'ascii',
    roomLabel: 'name',
    includeConnections: false,
  });
  const asciiStart = nameOnly.indexOf('```\n') + 4;
  const asciiMap = nameOnly.slice(asciiStart, nameOnly.indexOf('\n```', asciiStart));

  assert.match(numberOnly, /<tspan[^>]*>1<\/tspan>/);
  assert.doesNotMatch(numberOnly, /<tspan[^>]*>The Sunken Archive<\/tspan>/);
  assert.doesNotMatch(numberOnly, /\*\*Connections:\*\*/);
  assert.match(asciiMap, /The Sunken Archive/);
  assert.doesNotMatch(asciiMap, /1\. The Sunken Archive/);
  assert.doesNotMatch(nameOnly, /\*\*Connections:\*\*/);
});

test('export settings default, validate, and persist separately from dungeon data', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  assert.deepEqual(loadExportOptions(storage), DEFAULT_EXPORT_OPTIONS);

  const saved = saveExportOptions({
    mapFormat: 'ascii',
    roomLabel: 'name',
    includeConnections: false,
  }, storage);

  assert.deepEqual(loadExportOptions(storage), saved);
  assert.ok(data.has(EXPORT_OPTIONS_STORAGE_KEY));
  assert.throws(() => normalizeExportOptions({ mapFormat: 'mermaid' }), /map format/i);
  assert.throws(() => normalizeExportOptions(null), /must be an object/i);
});

test('local persistence saves and reads the project model', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  const dungeon = createDungeon(3);
  saveDungeon(dungeon, storage);
  assert.deepEqual(loadDungeon(storage), dungeon);
  assert.ok(data.has(STORAGE_KEY));
});

test('loading older passage types migrates them to hidden and blocked flags', () => {
  const dungeon = createDungeon(2);
  const { hidden, blocked, ...legacyConnection } = dungeon.connections[0];
  dungeon.connections[0] = { ...legacyConnection, type: 'secret door', label: 'old label' };
  const storage = { getItem: () => JSON.stringify(dungeon) };

  const loaded = loadDungeon(storage);
  assert.deepEqual(loaded.connections[0], {
    id: dungeon.connections[0].id,
    from: dungeon.connections[0].from,
    to: dungeon.connections[0].to,
    hidden: true,
    blocked: false,
  });

  dungeon.connections[0] = { ...legacyConnection, type: 'locked door' };
  const lockedLoaded = loadDungeon({ getItem: () => JSON.stringify(dungeon) });
  assert.equal(lockedLoaded.connections[0].blocked, true);
});
