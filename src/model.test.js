import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDungeon,
  exportMarkdown,
  loadDungeon,
  reconcileRoomKeys,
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

test('Markdown includes passage type and details for linked rooms', () => {
  const dungeon = createDungeon(2);
  const [first, second] = dungeon.rooms;
  dungeon.connections[0].type = 'locked door';
  dungeon.connections[0].label = 'requires the brass key';
  first.keys = [{ id: 'key-1', label: 'Stone basin', details: '', hidden: ['Only visible at night'] }];
  const markdown = exportMarkdown(dungeon);
  assert.match(markdown, /Connections:\*\* 2 \(locked door: requires the brass key\)/);
  assert.match(markdown, /- \*\*Stone basin\*\*\n  - Only visible at night/);
  assert.ok(markdown.includes(`## ${second.number}. ${second.name}`));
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
  dungeon.rooms[0].x = 12;
  dungeon.rooms[0].y = 30;
  dungeon.rooms[1].x = 176;
  dungeon.rooms[1].y = 162;
  dungeon.rooms[0].name = `A & "secret" 'quote'`;
  const markdown = exportMarkdown(dungeon);
  const svg = markdown.slice(markdown.indexOf('<svg'), markdown.indexOf('</svg>') + '</svg>'.length);
  assert.match(markdown, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(markdown, /<line x1="119" y1="89" x2="283" y2="221" stroke="#c8c9bc"/);
  assert.match(svg, /A &amp; &quot;secret&quot; &apos;quote&apos;/);
  assert.doesNotMatch(svg, /A & "secret"/);
  assert.match(markdown, /<div>\n<svg/);
  assert.doesNotMatch(svg, /<img[^>]+src=/);
});

test('Markdown map remains valid for an empty dungeon', () => {
  const markdown = exportMarkdown({ title: 'Empty', rooms: [], connections: [] });
  assert.match(markdown, /<svg[^>]+viewBox="0 0 640 330"/);
  assert.match(markdown, />No rooms yet\.<\/text>/);
  assert.doesNotMatch(markdown, /NaN|undefined/);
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
