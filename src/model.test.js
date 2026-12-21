import test from 'node:test';
import assert from 'node:assert/strict';
import { createDungeon, exportMarkdown, loadDungeon, saveDungeon, STORAGE_KEY } from './model.js';

test('generated dungeon has requested room count and every room is connected', () => {
  const dungeon = createDungeon(12);
  assert.equal(dungeon.rooms.length, 12);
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

test('Markdown contains room keys and escapes table characters and newlines', () => {
  const dungeon = createDungeon(2, 'The|Vault');
  dungeon.premise = 'Below the hill';
  dungeon.rooms[0].name = 'A|B';
  dungeon.rooms[0].description = 'First line\nSecond line';
  dungeon.rooms[0].objects = 'Rusty key\nSilver bell';
  const markdown = exportMarkdown(dungeon);
  assert.match(markdown, /^# The\\\|Vault/m);
  assert.match(markdown, /## 1\. A\\\|B/);
  assert.match(markdown, /First line<br>\nSecond line/);
  assert.match(markdown, /- Rusty key\n- Silver bell/);
});

test('Markdown includes passage type, details, and GM notes for linked rooms', () => {
  const dungeon = createDungeon(2);
  const [first, second] = dungeon.rooms;
  dungeon.connections[0].type = 'locked door';
  dungeon.connections[0].label = 'requires the brass key';
  first.notes = 'Only visible at night';
  const markdown = exportMarkdown(dungeon);
  assert.match(markdown, /Connections:\*\* 2 \(locked door: requires the brass key\)/);
  assert.match(markdown, /> \*\*GM notes:\*\* Only visible at night/);
  assert.ok(markdown.includes(`## ${second.number}. ${second.name}`));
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
