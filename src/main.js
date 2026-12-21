import './style.css';
import {
  createDungeon,
  createRoom,
  exportMarkdown,
  loadDungeon,
  MAP_PADDING,
  MAP_ROOM_HEIGHT,
  MAP_ROOM_WIDTH,
  ROOM_SPACING_X,
  ROOM_SPACING_Y,
  saveDungeon,
} from './model.js';

const app = document.querySelector('#app');
const fields = ['description', 'objects', 'creatures', 'discoveries', 'notes'];
const labels = {
  description: ['Room description', 'What is immediately apparent?'],
  objects: ['Objects & features', 'One object or feature per line.'],
  creatures: ['Creatures & actors', 'Who or what is here? One per line.'],
  discoveries: ['Discoveries & clues', 'What can be learned or changed?'],
  notes: ['GM notes', 'Private reminders, consequences, or hidden details.'],
};

let dungeon;
let selectedRoomId = null;
let selectedConnectionId = null;
let connectMode = false;
let connectFromId = null;
let saveTimer;

try {
  dungeon = loadDungeon() ?? createDungeon(7);
} catch (error) {
  dungeon = createDungeon(7);
  window.setTimeout(() => showStatus(`Couldn't load your saved dungeon: ${error.message}`, 'error'), 0);
}
selectedRoomId = dungeon.rooms[0]?.id ?? null;

app.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#" aria-label="Dungeon Writer home"><span class="brand-mark">D</span> dungeon writer</a>
    <div class="top-actions">
      <span class="save-state" id="save-state"><span class="save-dot"></span> Saved in this browser</span>
      <button class="about-button" id="about-button" type="button">About</button>
      <button class="button button-quiet" id="export-button" type="button"><span aria-hidden="true">↓</span> Export Markdown</button>
    </div>
  </header>
  <main>
    <section class="intro">
      <div class="eyebrow"><span class="eyebrow-line"></span> A WORKSPACE FOR YOUR NEXT DESCENT</div>
      <input id="dungeon-title" class="dungeon-title" aria-label="Dungeon title" maxlength="100" />
      <p class="intro-copy">Shape the place. Give every room something worth finding.</p>
    </section>
    <div class="workspace">
      <section class="map-panel" aria-label="Dungeon map editor">
        <div class="panel-heading">
          <div><span class="section-index">01</span><h2>Layout</h2></div>
          <div class="map-actions">
            <label class="sr-only" for="room-count">Room count</label>
            <select id="room-count" aria-label="Room count">
              <option value="5">5 rooms</option>
              <option value="7">7 rooms</option>
              <option value="9">9 rooms</option>
              <option value="12">12 rooms</option>
              <option value="16">16 rooms</option>
              <option value="20">20 rooms</option>
              <option value="24">24 rooms</option>
            </select>
            <button class="icon-button" id="generate-button" type="button" title="Generate a new layout" aria-label="Generate a new layout">⟳</button>
          </div>
        </div>
        <div class="map-help"><span class="legend-dot"></span> Select a room to key it <span class="help-separator">·</span> Drag to rearrange <span class="help-separator">·</span> Connect mode links rooms</div>
        <div class="map-wrap" id="map-wrap">
          <svg id="map" role="img" aria-label="Dungeon room layout" tabindex="0"></svg>
          <div class="empty-map" id="empty-map" hidden>No rooms yet. Add one to begin.</div>
        </div>
        <div class="map-footer">
          <button class="text-button" id="add-room" type="button"><span>＋</span> Add room</button>
          <button class="text-button" id="connect-button" type="button"><span class="connect-icon">⟷</span> Connect rooms</button>
          <span class="map-count" id="map-count"></span>
        </div>
      </section>
      <aside class="editor-panel" aria-label="Room key editor">
        <div class="panel-heading editor-heading">
          <div><span class="section-index">02</span><h2 id="editor-title">Room key</h2></div>
          <button class="icon-button delete-button" id="delete-room" type="button" title="Delete selected room" aria-label="Delete selected room">×</button>
        </div>
        <div id="room-editor"></div>
      </aside>
    </div>
    <section class="bottom-notes">
      <label for="dungeon-premise"><span class="section-index">03</span>Dungeon premise</label>
      <textarea id="dungeon-premise" rows="2" placeholder="A sentence or two to orient your players."></textarea>
    </section>
    <footer><span>Make it strange. Make it yours.</span><span class="starter-label">Your work is stored in this browser.</span></footer>
  </main>
  <dialog class="about-dialog" id="about-dialog" aria-labelledby="about-title">
    <div class="about-dialog-heading">
      <div>
        <span class="section-index">ABOUT THIS TOOL</span>
        <h2 id="about-title">Dungeon Writer</h2>
      </div>
      <form method="dialog"><button class="icon-button" type="submit" aria-label="Close About dialog">×</button></form>
    </div>
    <p class="about-copy">A local-first workspace for sketching dungeon layouts, keying rooms, and exporting your notes. The ideas below helped inspire it; this list will grow as the tool does.</p>
    <h3 class="about-subheading">Dungeon-making inspirations</h3>
    <ul class="inspiration-list">
      <li><a href="https://newschoolrevolution.com/the-keys-to-my-heart/" target="_blank" rel="noopener noreferrer"><span>The Keys to My Heart</span><small>New School Revolution ↗</small></a></li>
      <li><a href="https://hilanderrpgs.bearblog.dev/zlda-dungeons/" target="_blank" rel="noopener noreferrer"><span>ZLDA Dungeons</span><small>Highlander RPGs ↗</small></a></li>
      <li><a href="https://patchworkpaladin.com/2026/12/20/pseudocode-dungeons/" target="_blank" rel="noopener noreferrer"><span>Pseudocode Dungeons</span><small>Patchwork Paladin ↗</small></a></li>
    </ul>
  </dialog>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
`;

const titleInput = document.querySelector('#dungeon-title');
const premiseInput = document.querySelector('#dungeon-premise');
const roomEditor = document.querySelector('#room-editor');
const map = document.querySelector('#map');
const status = document.querySelector('#save-state');
const aboutDialog = document.querySelector('#about-dialog');

document.querySelector('#about-button').addEventListener('click', () => aboutDialog.showModal());

function showStatus(message, kind = '') {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.className = `toast visible ${kind}`;
  clearTimeout(showStatus.timer);
  showStatus.timer = window.setTimeout(() => toast.classList.remove('visible'), 3500);
}

function persist() {
  status.innerHTML = '<span class="save-dot saving-dot"></span> Saving…';
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      saveDungeon(dungeon);
      status.innerHTML = '<span class="save-dot"></span> Saved in this browser';
    } catch (error) {
      status.innerHTML = '<span class="save-dot error-dot"></span> Not saved';
      showStatus(`Couldn't save your work: ${error.message}`, 'error');
    }
  }, 250);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function renderEditor() {
  roomEditor.oninput = null;
  roomEditor.onchange = null;
  const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
  if (!room) {
    roomEditor.innerHTML = '<p class="editor-empty">Select a room on the map or add a new one to start keying.</p>';
    document.querySelector('#editor-title').textContent = 'Room key';
    document.querySelector('#delete-room').disabled = true;
    return;
  }

  document.querySelector('#editor-title').textContent = `Room ${room.number}`;
  document.querySelector('#delete-room').disabled = false;
  roomEditor.innerHTML = `
    <label class="field-label" for="room-name">Name</label>
    <input class="text-input room-name" id="room-name" maxlength="80" value="${escapeHtml(room.name)}" />
    ${fields.map((field) => `
      <label class="field-label field-label-spaced" for="room-${field}">${labels[field][0]}</label>
      <span class="field-hint">${labels[field][1]}</span>
      <textarea class="text-area" id="room-${field}" rows="${field === 'description' || field === 'notes' ? 3 : 2}" placeholder="${field === 'description' ? 'An empty room is still an invitation…' : ''}">${escapeHtml(room[field])}</textarea>
    `).join('')}
  `;
}

function renderMap() {
  if (!dungeon.rooms.length) {
    map.setAttribute('viewBox', '0 0 640 330');
    map.innerHTML = '';
    document.querySelector('#empty-map').hidden = false;
    document.querySelector('#map-count').textContent = '0 rooms';
    return;
  }
  document.querySelector('#empty-map').hidden = true;

  const minX = Math.min(...dungeon.rooms.map((room) => room.x));
  const minY = Math.min(...dungeon.rooms.map((room) => room.y));
  const maxX = Math.max(...dungeon.rooms.map((room) => room.x));
  const maxY = Math.max(...dungeon.rooms.map((room) => room.y));
  const offsetX = MAP_PADDING - minX;
  const offsetY = MAP_PADDING - minY;
  const width = Math.max(500, maxX - minX + MAP_ROOM_WIDTH + MAP_PADDING * 2);
  const height = Math.max(290, maxY - minY + MAP_ROOM_HEIGHT + MAP_PADDING * 2);
  map.setAttribute('viewBox', `0 0 ${width} ${height}`);

  const position = (room) => ({ x: room.x + offsetX, y: room.y + offsetY });
  const edges = dungeon.connections.map((link) => {
    const from = dungeon.rooms.find((room) => room.id === link.from);
    const to = dungeon.rooms.find((room) => room.id === link.to);
    if (!from || !to) return '';
    const a = position(from);
    const b = position(to);
    const active = selectedConnectionId === link.id;
    return `<g class="edge-group ${active ? 'edge-selected' : ''}" data-connection="${escapeHtml(link.id)}" tabindex="0" role="button" aria-label="${escapeHtml(`${from.name} to ${to.name}, ${link.type}`)}"><line x1="${a.x + MAP_ROOM_WIDTH / 2}" y1="${a.y + MAP_ROOM_HEIGHT / 2}" x2="${b.x + MAP_ROOM_WIDTH / 2}" y2="${b.y + MAP_ROOM_HEIGHT / 2}" class="edge-hit"/><line x1="${a.x + MAP_ROOM_WIDTH / 2}" y1="${a.y + MAP_ROOM_HEIGHT / 2}" x2="${b.x + MAP_ROOM_WIDTH / 2}" y2="${b.y + MAP_ROOM_HEIGHT / 2}" class="edge-line"/></g>`;
  }).join('');

  const nodes = dungeon.rooms.map((room) => {
    const p = position(room);
    const selected = selectedRoomId === room.id;
    const waiting = connectMode && connectFromId === room.id;
    return `<g class="room-node ${selected ? 'room-selected' : ''} ${waiting ? 'room-connect-start' : ''}" data-room="${escapeHtml(room.id)}" transform="translate(${p.x} ${p.y})" tabindex="0" role="button" aria-label="${escapeHtml(`Room ${room.number}: ${room.name}`)}">
      <rect width="${MAP_ROOM_WIDTH}" height="${MAP_ROOM_HEIGHT}" rx="12"></rect>
      <circle cx="23" cy="24" r="13"></circle>
      <text class="room-number" x="23" y="28">${room.number}</text>
      <text class="room-name" x="45" y="27">${escapeHtml(truncate(room.name || `Room ${room.number}`, 13))}</text>
      <text class="room-subtitle" x="15" y="53">${room.description.trim() || room.objects.trim() || room.creatures.trim() ? 'KEYED' : 'UNKEYED'}</text>
      <circle class="room-status" cx="111" cy="53" r="3"></circle>
    </g>`;
  }).join('');

  map.innerHTML = `<g class="map-grid">${Array.from({ length: 10 }, (_, i) => `<circle cx="${(i % 5) * 90 + 28}" cy="${Math.floor(i / 5) * 90 + 30}" r="1"/>`).join('')}</g>${edges}${nodes}`;
  document.querySelector('#map-count').textContent = `${dungeon.rooms.length} rooms · ${dungeon.connections.length} connections`;
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function render() {
  titleInput.value = dungeon.title;
  premiseInput.value = dungeon.premise;
  renderMap();
  renderEditor();
  document.querySelector('#connect-button').classList.toggle('is-active', connectMode);
  document.querySelector('#connect-button').innerHTML = connectMode
    ? '<span class="connect-icon">×</span> Cancel connecting'
    : '<span class="connect-icon">⟷</span> Connect rooms';
}

function updateRoomField(event) {
  const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
  if (!room) return;
  if (event.target.id === 'room-name') room.name = event.target.value;
  for (const field of fields) {
    if (event.target.id === `room-${field}`) room[field] = event.target.value;
  }
  if (event.target.id === 'room-name') renderMap();
  if (fields.includes(event.target.id.replace('room-', ''))) renderMap();
  persist();
}

titleInput.addEventListener('input', () => {
  dungeon.title = titleInput.value;
  persist();
});
premiseInput.addEventListener('input', () => {
  dungeon.premise = premiseInput.value;
  persist();
});
roomEditor.addEventListener('input', updateRoomField);

document.querySelector('#generate-button').addEventListener('click', () => {
  const hasAuthoredContent = dungeon.rooms.some((room) =>
    room.name !== `Room ${room.number}` || room.description.trim() || room.objects.trim() ||
    room.creatures.trim() || room.discoveries.trim() || room.notes.trim(),
  ) || dungeon.connections.some((link) => link.type !== 'open passage' || link.label);
  if (hasAuthoredContent && !window.confirm('Generate a new layout? This will replace the current rooms and their keys.')) return;
  const count = Number(document.querySelector('#room-count').value);
  const premise = dungeon.premise;
  dungeon = createDungeon(count, dungeon.title || 'Untitled Dungeon');
  dungeon.premise = premise;
  selectedRoomId = dungeon.rooms[0]?.id ?? null;
  selectedConnectionId = null;
  connectMode = false;
  render();
  persist();
  showStatus('Fresh layout generated. Your previous key was replaced.', 'notice');
});

document.querySelector('#add-room').addEventListener('click', () => {
  const maxX = dungeon.rooms.length ? Math.max(...dungeon.rooms.map((room) => room.x)) : 70;
  const maxY = dungeon.rooms.length ? Math.max(...dungeon.rooms.map((room) => room.y)) : 70;
  const room = createRoom(dungeon.rooms.length + 1, maxX + ROOM_SPACING_X, maxY);
  dungeon.rooms.push(room);
  selectedRoomId = room.id;
  selectedConnectionId = null;
  connectMode = false;
  render();
  persist();
});

document.querySelector('#delete-room').addEventListener('click', () => {
  const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
  if (!room) return;
  dungeon.rooms = dungeon.rooms.filter((item) => item.id !== room.id);
  dungeon.connections = dungeon.connections.filter((link) => link.from !== room.id && link.to !== room.id);
  dungeon.rooms.forEach((item, index) => { item.number = index + 1; });
  selectedRoomId = dungeon.rooms[0]?.id ?? null;
  selectedConnectionId = null;
  render();
  persist();
});

document.querySelector('#connect-button').addEventListener('click', () => {
  connectMode = !connectMode;
  connectFromId = null;
  renderMap();
  render();
});

function selectRoom(roomId) {
  if (connectMode) {
    if (!connectFromId) {
      connectFromId = roomId;
      renderMap();
      return;
    }
    if (connectFromId !== roomId && !dungeon.connections.some((link) =>
      (link.from === connectFromId && link.to === roomId) || (link.from === roomId && link.to === connectFromId))) {
      dungeon.connections.push({
        id: `link-${Date.now().toString(36)}`,
        from: connectFromId,
        to: roomId,
        type: 'open passage',
        label: '',
      });
      selectedConnectionId = null;
      persist();
    }
    connectMode = false;
    connectFromId = null;
  }
  selectedRoomId = roomId;
  selectedConnectionId = null;
  render();
}

map.addEventListener('click', (event) => {
  const node = event.target.closest('[data-room]');
  if (node) {
    selectRoom(node.dataset.room);
    return;
  }
  const edge = event.target.closest('[data-connection]');
  if (edge) {
    selectedConnectionId = edge.dataset.connection;
    selectedRoomId = null;
    renderMap();
    renderEditor();
    renderConnectionEditor();
  }
});

function renderConnectionEditor() {
  const link = dungeon.connections.find((item) => item.id === selectedConnectionId);
  if (!link) return;
  const from = dungeon.rooms.find((room) => room.id === link.from);
  const to = dungeon.rooms.find((room) => room.id === link.to);
  roomEditor.innerHTML = `
    <div class="connection-intro">Between <strong>${escapeHtml(from?.name ?? 'Room')}</strong> and <strong>${escapeHtml(to?.name ?? 'Room')}</strong></div>
    <label class="field-label" for="link-type">Passage</label>
    <select class="text-input" id="link-type">
      ${['open passage', 'door', 'locked door', 'secret door', 'stairs', 'blocked'].map((type) => `<option ${link.type === type ? 'selected' : ''}>${type}</option>`).join('')}
    </select>
    <label class="field-label field-label-spaced" for="link-label">Details</label>
    <span class="field-hint">Optional label, key, or requirement.</span>
    <input class="text-input" id="link-label" maxlength="120" value="${escapeHtml(link.label)}" />
    <button class="button button-danger" id="delete-link" type="button">Remove connection</button>
  `;
  roomEditor.oninput = (event) => {
    if (event.target.id === 'link-type') link.type = event.target.value;
    if (event.target.id === 'link-label') link.label = event.target.value;
    persist();
    renderMap();
  };
  roomEditor.onchange = roomEditor.oninput;
  roomEditor.querySelector('#delete-link').addEventListener('click', () => {
    dungeon.connections = dungeon.connections.filter((item) => item.id !== link.id);
    selectedConnectionId = null;
    selectedRoomId = from?.id ?? dungeon.rooms[0]?.id ?? null;
    roomEditor.oninput = null;
    roomEditor.onchange = null;
    render();
    persist();
  });
  document.querySelector('#editor-title').textContent = 'Connection';
  document.querySelector('#delete-room').disabled = true;
}

map.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const node = event.target.closest('[data-room]');
  if (node) {
    event.preventDefault();
    selectRoom(node.dataset.room);
    return;
  }
  const edge = event.target.closest('[data-connection]');
  if (edge) edge.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});

let drag = null;
map.addEventListener('pointerdown', (event) => {
  const node = event.target.closest('[data-room]');
  if (!node || connectMode || event.button !== 0) return;
  selectedRoomId = node.dataset.room;
  selectedConnectionId = null;
  map.querySelectorAll('.room-node').forEach((roomNode) => {
    roomNode.classList.toggle('room-selected', roomNode.dataset.room === selectedRoomId);
  });
  renderEditor();
  drag = {
    id: node.dataset.room,
    startX: event.clientX,
    startY: event.clientY,
    originalX: dungeon.rooms.find((room) => room.id === node.dataset.room).x,
    originalY: dungeon.rooms.find((room) => room.id === node.dataset.room).y,
    mapWidth: map.viewBox.baseVal.width,
    mapHeight: map.viewBox.baseVal.height,
    moved: false,
  };
  map.setPointerCapture?.(event.pointerId);
});
map.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const room = dungeon.rooms.find((item) => item.id === drag.id);
  if (Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY) > 4) drag.moved = true;
  if (!drag.moved) return;
  const deltaX = (event.clientX - drag.startX) * (drag.mapWidth / map.clientWidth);
  const deltaY = (event.clientY - drag.startY) * (drag.mapHeight / map.clientHeight);
  room.x = Math.round((drag.originalX + deltaX - 100) / ROOM_SPACING_X) * ROOM_SPACING_X + 100;
  room.y = Math.round((drag.originalY + deltaY - 80) / ROOM_SPACING_Y) * ROOM_SPACING_Y + 80;
  renderMap();
});
map.addEventListener('pointerup', () => {
  if (drag?.moved) persist();
  drag = null;
});
map.addEventListener('pointercancel', () => { drag = null; });

document.querySelector('#export-button').addEventListener('click', async () => {
  const text = exportMarkdown(dungeon);
  const filename = `${(dungeon.title || 'dungeon').trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'dungeon'}.md`;
  try {
    if ('showSaveFilePicker' in window) {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'Markdown file', accept: { 'text/markdown': ['.md'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      showStatus('Markdown saved to your chosen location.');
      return;
    }
    downloadMarkdown(text, filename);
    showStatus('Markdown downloaded.');
  } catch (error) {
    if (error.name === 'AbortError') return;
    showStatus(`Couldn't save the Markdown file: ${error.message}`, 'error');
  }
});

function downloadMarkdown(text, filename) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

render();
persist();
