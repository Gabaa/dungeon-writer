import './style.css';
import {
  createDungeon,
  createRoom,
  connectionBlockerSegment,
  DEFAULT_EXPORT_OPTIONS,
  loadDungeon,
  loadExportOptions,
  MAP_PADDING,
  MAP_ROOM_HEIGHT,
  MAP_ROOM_WIDTH,
  reconcileRoomKeys,
  ROOM_SPACING_X,
  ROOM_SPACING_Y,
  saveDungeon,
  saveExportOptions,
} from './model.js';
import { MarkdownExporter, PdfExporter } from './exporters.js';

const app = document.querySelector('#app');

let dungeon;
let hasCurrentDungeon = false;
let selectedRoomId = null;
let selectedConnectionId = null;
let connectMode = false;
let connectFromId = null;
let saveTimer;
const descriptionHistory = new Map();
const exporters = {
  markdown: new MarkdownExporter(),
  pdf: new PdfExporter(),
};

try {
  const savedDungeon = loadDungeon();
  dungeon = savedDungeon ?? createDungeon(7);
  hasCurrentDungeon = Boolean(savedDungeon);
} catch (error) {
  dungeon = createDungeon(7);
  window.setTimeout(() => showStatus(`Couldn't load your saved dungeon: ${error.message}`, 'error'), 0);
}
selectedRoomId = dungeon.rooms[0]?.id ?? null;

app.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#" aria-label="Dungeon Writer home"><span class="brand-mark">D</span> Dungeon Writer</a>
    <input id="dungeon-title" class="topbar-title" aria-label="Dungeon title" maxlength="100" ${hasCurrentDungeon ? '' : 'hidden'} />
    <div class="top-actions">
      <button class="button button-outline" id="new-dungeon-button" type="button" ${hasCurrentDungeon ? '' : 'hidden'}>New Dungeon</button>
      <span class="save-state" id="save-state" ${hasCurrentDungeon ? '' : 'hidden'}><span class="save-dot"></span> Saved in this browser</span>
      <button class="about-button" id="about-button" type="button">About</button>
      <details class="export-menu" id="export-menu" ${hasCurrentDungeon ? '' : 'hidden'}>
        <summary class="button button-quiet"><span aria-hidden="true">↓</span> Export</summary>
        <div class="export-options">
          <fieldset class="export-setting export-segmented-setting">
            <legend>Map format</legend>
            <div class="segmented-control">
              <label><input type="radio" name="export-map-format" value="svg" /><span>SVG</span></label>
              <label><input type="radio" name="export-map-format" value="ascii" /><span>ASCII</span></label>
            </div>
          </fieldset>
          <fieldset class="export-setting export-segmented-setting">
            <legend>Room labels</legend>
            <div class="segmented-control segmented-control-room-label">
              <label><input type="radio" name="export-room-label" value="number-name" /><span>Number + name</span></label>
              <label><input type="radio" name="export-room-label" value="number" /><span>Number</span></label>
              <label><input type="radio" name="export-room-label" value="name" /><span>Name</span></label>
            </div>
          </fieldset>
          <label class="export-setting export-setting-checkbox" for="export-connections">
            <input id="export-connections" type="checkbox" />
            <span>Include Connections in room sections</span>
          </label>
          <div class="export-actions">
            <button type="button" id="export-markdown">Markdown (.md)</button>
            <button type="button" id="export-pdf">PDF (.pdf)</button>
          </div>
        </div>
      </details>
    </div>
  </header>
  <main id="mode-screen" ${hasCurrentDungeon ? 'hidden' : ''}>
    <section class="mode-intro">
      <div class="eyebrow"><span class="eyebrow-line"></span> A WORKSPACE FOR YOUR NEXT DESCENT</div>
      <h1>Make a new dungeon</h1>
      <p>Choose how you’d like to begin. You can keep shaping the details in the editor afterward.</p>
    </section>
    <section class="mode-options" aria-label="Dungeon creation modes">
      <article class="mode-card mode-card-disabled">
        <span class="mode-label">COMING SOON</span>
        <h2>Guided mode</h2>
        <p>Build your dungeon one thoughtful step at a time with an opinionated creative flow.</p>
        <button class="button mode-disabled-button" type="button" disabled>Not available yet</button>
      </article>
      <article class="mode-card mode-card-available">
        <span class="mode-label">AVAILABLE NOW</span>
        <h2>Freeform mode</h2>
        <p>Start with the full map and room editor, and make the dungeon your own.</p>
        <button class="button button-quiet" id="start-freeform" type="button">Start with Freeform <span aria-hidden="true">→</span></button>
      </article>
    </section>
    <button class="text-button mode-back" id="cancel-new-dungeon" type="button" ${hasCurrentDungeon ? '' : 'hidden'}>← Back to current dungeon</button>
  </main>
  <main id="editor-screen" ${hasCurrentDungeon ? '' : 'hidden'}>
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
    <footer class="editor-footer"><span>Make it strange. Make it yours.</span><span class="starter-label">Your work is stored in this browser.</span></footer>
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
const roomEditor = document.querySelector('#room-editor');
const map = document.querySelector('#map');
const status = document.querySelector('#save-state');
const aboutDialog = document.querySelector('#about-dialog');
const modeScreen = document.querySelector('#mode-screen');
const editorScreen = document.querySelector('#editor-screen');
const newDungeonButton = document.querySelector('#new-dungeon-button');
const exportMenu = document.querySelector('#export-menu');
const exportMapFormats = [...document.querySelectorAll('input[name="export-map-format"]')];
const exportRoomLabels = [...document.querySelectorAll('input[name="export-room-label"]')];
const exportConnections = document.querySelector('#export-connections');

document.querySelector('#about-button').addEventListener('click', () => aboutDialog.showModal());
document.addEventListener('click', (event) => {
  if (exportMenu.open && !exportMenu.contains(event.target)) exportMenu.open = false;
});

function showStatus(message, kind = '') {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.className = `toast visible ${kind}`;
  clearTimeout(showStatus.timer);
  showStatus.timer = window.setTimeout(() => toast.classList.remove('visible'), 3500);
}

let exportOptions;
try {
  exportOptions = loadExportOptions();
} catch (error) {
  exportOptions = { ...DEFAULT_EXPORT_OPTIONS };
  showStatus(`Couldn't load export preferences: ${error.message}`, 'error');
}
for (const option of exportMapFormats) option.checked = option.value === exportOptions.mapFormat;
for (const option of exportRoomLabels) option.checked = option.value === exportOptions.roomLabel;
exportConnections.checked = exportOptions.includeConnections;

function updateExportOptions() {
  exportOptions = {
    mapFormat: exportMapFormats.find((option) => option.checked).value,
    roomLabel: exportRoomLabels.find((option) => option.checked).value,
    includeConnections: exportConnections.checked,
  };
  try {
    saveExportOptions(exportOptions);
  } catch (error) {
    showStatus(`Couldn't save export preferences: ${error.message}`, 'error');
  }
}

for (const control of [...exportMapFormats, ...exportRoomLabels, exportConnections]) {
  control.addEventListener('change', updateExportOptions);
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

function serializeDescription(root) {
  let html = '';
  let text = '';
  const keyRanges = {};
  const appendText = (value) => {
    html += escapeHtml(value);
    text += value;
  };
  const visit = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      appendText(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') {
      html += '<br>';
      text += '\n';
      return;
    }
    const keyId = node.dataset.keyId;
    if (tag === 'span' && keyId) {
      const position = text.length;
      html += `<span class="key-term" data-key-id="${escapeHtml(keyId)}">`;
      for (const child of node.childNodes) visit(child);
      html += '</span>';
      keyRanges[keyId] = { label: text.slice(position), position };
      return;
    }
    const bold = tag === 'strong' || tag === 'b';
    const block = tag === 'div' || tag === 'p';
    if (bold) html += '<strong>';
    for (const child of node.childNodes) visit(child);
    if (bold) html += '</strong>';
    if (block && text && !text.endsWith('\n')) {
      html += '\n';
      text += '\n';
    }
  };
  for (const child of root.childNodes) visit(child);
  return {
    html: html.replace(/\n$/, ''),
    text: text.replace(/\n$/, ''),
    keyRanges,
  };
}

function safeDescriptionHtml(room) {
  const fragment = document.createElement('div');
  fragment.innerHTML = room.descriptionHtml
    ? String(room.descriptionHtml)
    : escapeHtml(room.description ?? '').replaceAll('\n', '<br>');
  const matched = new Set();
  for (const span of fragment.querySelectorAll('span[data-key-id]')) {
    if (!room.keys.some((key) => key.id === span.dataset.keyId)) {
      span.replaceWith(...span.childNodes);
      continue;
    }
    span.className = 'key-term';
    span.spellcheck = false;
    room.keys.find((key) => key.id === span.dataset.keyId).anchored = true;
    matched.add(span.dataset.keyId);
  }
  for (const element of fragment.querySelectorAll('strong, b')) {
    const label = element.textContent.trim();
    const before = document.createRange();
    before.selectNodeContents(fragment);
    before.setEnd(element, 0);
    const position = closestOccurrence(
      String(room.description ?? ''),
      label,
      before.toString().length,
    );
    const key = room.keys
      .filter((candidate) => !matched.has(candidate.id) && candidate.label === label)
      .sort((a, b) => Math.abs(a.position - position) - Math.abs(b.position - position))[0];
    if (!key) continue;
    const span = document.createElement('span');
    span.className = 'key-term';
    span.dataset.keyId = key.id;
    span.spellcheck = false;
    while (element.firstChild) span.append(element.firstChild);
    element.replaceWith(span);
    key.anchored = true;
    matched.add(key.id);
  }
  return serializeDescription(fragment).html;
}

function removeEmptyKeyTerms(root) {
  for (const span of root.querySelectorAll('.key-term[data-key-id]')) {
    if (span.textContent.trim()) continue;
    const previous = span.previousSibling;
    const next = span.nextSibling;
    if (previous?.nodeType === Node.TEXT_NODE && next?.nodeType === Node.TEXT_NODE &&
      /\s$/.test(previous.textContent) && /^\s/.test(next.textContent)) {
      next.textContent = next.textContent.slice(1);
    }
    span.remove();
  }
}

function collapseGapAfterRemovedKey(root, position) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let previous = null;
  let offset = 0;
  let node;
  while ((node = walker.nextNode())) {
    const local = position - offset;
    if (local >= 0 && local < node.textContent.length) {
      if (local === 0 && previous && /\s$/.test(previous.textContent) && /^\s/.test(node.textContent)) {
        node.deleteData(0, 1);
      } else if (
        local > 0 && /\s/.test(node.textContent[local - 1]) && /\s/.test(node.textContent[local])
      ) {
        node.deleteData(local, 1);
      }
      return;
    }
    offset += node.textContent.length;
    previous = node;
  }
}

function orderedKeys(room) {
  const text = String(room.description ?? '');
  for (const key of room.keys) {
    if (typeof key.position !== 'number' || !Number.isFinite(key.position)) {
      key.position = text.indexOf(key.label);
    }
  }
  return [...room.keys].sort((a, b) => {
    const aPosition = a.position < 0 ? Number.MAX_SAFE_INTEGER : a.position;
    const bPosition = b.position < 0 ? Number.MAX_SAFE_INTEGER : b.position;
    return aPosition - bPosition;
  });
}

function closestOccurrence(text, value, approximatePosition) {
  let closest = -1;
  let distance = Infinity;
  let position = text.indexOf(value);
  while (position >= 0) {
    const nextDistance = Math.abs(position - approximatePosition);
    if (nextDistance < distance) {
      closest = position;
      distance = nextDistance;
    }
    position = text.indexOf(value, position + 1);
  }
  return closest;
}

function copyDescriptionState(room) {
  return {
    description: room.description,
    descriptionHtml: room.descriptionHtml,
    keys: room.keys.map((key) => ({ ...key, hidden: [...key.hidden] })),
  };
}

function recordDescriptionEdit(room, before) {
  const after = copyDescriptionState(room);
  if (before.description === after.description && before.descriptionHtml === after.descriptionHtml) return;
  const history = descriptionHistory.get(room.id) ?? { undo: [], redo: [] };
  history.undo.push({ before, after });
  if (history.undo.length > 200) history.undo.shift();
  history.redo = [];
  descriptionHistory.set(room.id, history);
}

function applyDescriptionHistory(room, editor, direction) {
  const history = descriptionHistory.get(room.id);
  const source = history?.[direction];
  const edit = source?.at(-1);
  if (!edit) return false;
  const expected = direction === 'undo' ? edit.after : edit.before;
  if (room.description !== expected.description || room.descriptionHtml !== expected.descriptionHtml) return false;

  source.pop();
  const target = direction === 'undo' ? edit.before : edit.after;
  const currentKeys = new Map(room.keys.map((key) => [key.id, key]));
  room.description = target.description;
  room.descriptionHtml = target.descriptionHtml;
  room.keys = target.keys.map((key) => {
    const current = currentKeys.get(key.id);
    return current
      ? { ...key, details: current.details, hidden: [...current.hidden] }
      : { ...key, hidden: [...key.hidden] };
  });
  history[direction === 'undo' ? 'redo' : 'undo'].push(edit);
  editor.innerHTML = safeDescriptionHtml(room);
  roomEditor.querySelector('.key-list').innerHTML = renderKeyEntries(room);
  renderMap();
  persist();
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

function syncKeyOrder(room) {
  room.keys.sort((a, b) => {
    const aPosition = a.position < 0 ? Number.MAX_SAFE_INTEGER : a.position;
    const bPosition = b.position < 0 ? Number.MAX_SAFE_INTEGER : b.position;
    return aPosition - bPosition;
  });
  const list = roomEditor.querySelector('.key-list');
  for (const key of room.keys) {
    const entry = list?.querySelector(`[data-key="${CSS.escape(key.id)}"]`);
    if (entry) list.append(entry);
  }
}

function renderKeyEntries(room) {
  return orderedKeys(room).map((key) => {
    const title = key.label ? `${key.label[0].toUpperCase()}${key.label.slice(1)}` : key.label;
    return `
      <section class="key-entry" data-key="${escapeHtml(key.id)}" aria-label="Key: ${escapeHtml(title)}">
        <div class="key-entry-heading"><strong>${escapeHtml(title)}</strong><button class="remove-key" type="button" data-remove-key="${escapeHtml(key.id)}" aria-label="Remove ${escapeHtml(title)}">Remove</button></div>
        <label class="sr-only" for="key-detail-${escapeHtml(key.id)}">Interaction or examination details for ${escapeHtml(title)}</label>
        <textarea class="text-area key-detail" id="key-detail-${escapeHtml(key.id)}" rows="2" data-key-id="${escapeHtml(key.id)}" data-key-field="details" placeholder="What happens when it is interacted with, or what examination reveals?">${escapeHtml(key.details)}</textarea>
        <div class="hidden-details">
          ${(Array.isArray(key.hidden) ? key.hidden : []).map((item, index) => `
            <div class="hidden-detail">
              <span class="hidden-bullet" aria-hidden="true">↳</span>
              <label class="sr-only" for="hidden-${escapeHtml(key.id)}-${index}">Hidden detail ${index + 1} for ${escapeHtml(title)}</label>
              <textarea class="text-area" id="hidden-${escapeHtml(key.id)}-${index}" rows="2" data-key-id="${escapeHtml(key.id)}" data-key-field="hidden" data-hidden-index="${index}" placeholder="Hidden information">${escapeHtml(item)}</textarea>
              <button class="remove-key" type="button" data-remove-hidden="${escapeHtml(key.id)}" data-hidden-index="${index}" aria-label="Remove hidden detail ${index + 1}">×</button>
            </div>
          `).join('')}
        </div>
        <button class="text-button add-hidden-button" type="button" data-add-hidden="${escapeHtml(key.id)}">＋ Add hidden detail</button>
      </section>
    `;
  }).join('');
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
    <label class="field-label field-label-spaced" for="room-description">Room description</label>
    <span class="field-hint">Write what is immediately apparent. Select a word or phrase to key an interactive detail.</span>
    <div class="description-editor text-area" id="room-description" contenteditable="true" role="textbox" aria-label="Room description" aria-multiline="true" data-placeholder="An empty room is still an invitation…">${safeDescriptionHtml(room)}</div>
    <button class="text-button key-selection-button" id="key-selection" type="button" disabled>＋ Key selected words</button>
    <div class="key-list" aria-label="Room details">
      ${renderKeyEntries(room)}
    </div>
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
    const x1 = a.x + MAP_ROOM_WIDTH / 2;
    const y1 = a.y + MAP_ROOM_HEIGHT / 2;
    const x2 = b.x + MAP_ROOM_WIDTH / 2;
    const y2 = b.y + MAP_ROOM_HEIGHT / 2;
    const blocker = link.blocked ? connectionBlockerSegment(x1, y1, x2, y2) : null;
    const statuses = [link.hidden ? 'hidden' : '', link.blocked ? 'blocked' : ''].filter(Boolean);
    const label = `${from.name} to ${to.name}${statuses.length ? `, ${statuses.join(', ')}` : ''}`;
    return `<g class="edge-group ${link.hidden ? 'edge-hidden' : ''} ${active ? 'edge-selected' : ''}" data-connection="${escapeHtml(link.id)}" tabindex="0" role="button" aria-label="${escapeHtml(label)}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="edge-hit"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="edge-line"/>${blocker ? `<line x1="${blocker.x1}" y1="${blocker.y1}" x2="${blocker.x2}" y2="${blocker.y2}" class="edge-blocker"/>` : ''}</g>`;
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
      <text class="room-subtitle" x="15" y="53">${room.description.trim() || room.keys?.length ? 'KEYED' : 'UNKEYED'}</text>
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
  renderMap();
  renderEditor();
  document.querySelector('#connect-button').classList.toggle('is-active', connectMode);
  document.querySelector('#connect-button').innerHTML = connectMode
    ? '<span class="connect-icon">×</span> Cancel connecting'
    : '<span class="connect-icon">⟷</span> Connect rooms';
}

function hasAuthoredContent() {
  return dungeon.title !== 'Untitled Dungeon' ||
    dungeon.rooms.some((room) =>
      room.name !== `Room ${room.number}` || room.description.trim() || room.keys?.some((key) =>
        key.label || key.details.trim() || key.hidden.some((detail) => detail.trim())),
    ) || dungeon.connections.some((link) => link.hidden || link.blocked);
}

function showModeScreen() {
  modeScreen.hidden = false;
  editorScreen.hidden = true;
  titleInput.hidden = true;
  status.hidden = true;
  exportMenu.hidden = true;
  newDungeonButton.hidden = true;
  document.querySelector('#cancel-new-dungeon').hidden = !hasCurrentDungeon;
}

function showEditorScreen() {
  modeScreen.hidden = true;
  editorScreen.hidden = false;
  titleInput.hidden = false;
  status.hidden = false;
  exportMenu.hidden = false;
  newDungeonButton.hidden = false;
  render();
}

newDungeonButton.addEventListener('click', showModeScreen);
document.querySelector('#cancel-new-dungeon').addEventListener('click', showEditorScreen);
document.querySelector('#start-freeform').addEventListener('click', () => {
  if (hasCurrentDungeon && hasAuthoredContent() &&
    !window.confirm('Start a new dungeon? This will replace your current dungeon and its keys.')) return;
  dungeon = createDungeon(7);
  descriptionHistory.clear();
  selectedRoomId = dungeon.rooms[0]?.id ?? null;
  selectedConnectionId = null;
  connectMode = false;
  connectFromId = null;
  hasCurrentDungeon = true;
  showEditorScreen();
  persist();
});

function updateRoomField(event) {
  const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
  if (!room) return;
  if (event.target.id === 'room-name') room.name = event.target.value;
  if (event.target.id === 'room-description') {
    const before = copyDescriptionState(room);
    removeEmptyKeyTerms(event.target);
    const serialized = serializeDescription(event.target);
    const oldKeyIds = room.keys.map((key) => key.id);
    const oldKeyLabels = new Map(room.keys.map((key) => [key.id, key.label]));
    reconcileRoomKeys(room, serialized.text, serialized.keyRanges);
    const removedKeys = before.keys.filter((key) => !room.keys.some((current) => current.id === key.id));
    if (removedKeys.length) {
      for (const key of removedKeys) collapseGapAfterRemovedKey(event.target, key.position);
      const normalized = serializeDescription(event.target);
      reconcileRoomKeys(room, normalized.text, normalized.keyRanges);
    }
    const updated = serializeDescription(event.target);
    room.descriptionHtml = updated.html;
    const keysChanged = oldKeyIds.length !== room.keys.length ||
      oldKeyIds.some((id) => !room.keys.some((key) => key.id === id)) ||
      room.keys.some((key) => oldKeyLabels.get(key.id) !== key.label);
    if (keysChanged) roomEditor.querySelector('.key-list').innerHTML = renderKeyEntries(room);
    else syncKeyOrder(room);
    recordDescriptionEdit(room, before);
  }
  if (event.target.dataset.keyId) {
    const key = room.keys.find((item) => item.id === event.target.dataset.keyId);
    if (!key) return;
    if (event.target.dataset.keyField === 'details') key.details = event.target.value;
    if (event.target.dataset.keyField === 'hidden') {
      key.hidden[Number(event.target.dataset.hiddenIndex)] = event.target.value;
    }
  }
  if (event.target.id === 'room-name') renderMap();
  if (event.target.id === 'room-description') renderMap();
  persist();
}

titleInput.addEventListener('input', () => {
  dungeon.title = titleInput.value;
  persist();
});
roomEditor.addEventListener('input', updateRoomField);
roomEditor.addEventListener('keydown', (event) => {
  const editor = roomEditor.querySelector('#room-description');
  if (!editor?.contains(event.target)) return;
  const modifier = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  const direction = modifier && key === 'z' && !event.shiftKey ? 'undo' :
    modifier && (key === 'y' || (key === 'z' && event.shiftKey)) ? 'redo' : null;
  const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
  if (direction && room && applyDescriptionHistory(room, editor, direction)) event.preventDefault();
});
roomEditor.addEventListener('paste', (event) => {
  if (event.target.id !== 'room-description') return;
  event.preventDefault();
  const text = event.clipboardData?.getData('text/plain') ?? '';
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  range.insertNode(document.createTextNode(text));
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
  roomEditor.querySelector('#room-description').dispatchEvent(new InputEvent('input', { bubbles: true }));
});
document.addEventListener('selectionchange', () => {
  const editor = roomEditor.querySelector('#room-description');
  const button = roomEditor.querySelector('#key-selection');
  if (!editor || !button) return;
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const overlapsKey = range && [...editor.querySelectorAll('.key-term')].some((term) => range.intersectsNode(term));
  button.disabled = !selection?.rangeCount || selection.isCollapsed ||
    !editor.contains(selection.getRangeAt(0).commonAncestorContainer) || overlapsKey || !selection.toString().trim();
});
roomEditor.addEventListener('mousedown', (event) => {
  if (event.target.id === 'key-selection') event.preventDefault();
});
roomEditor.addEventListener('click', (event) => {
  const editor = roomEditor.querySelector('#room-description');
  if (event.target.id === 'key-selection') {
    const selection = window.getSelection();
    if (!editor || !selection?.rangeCount || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;
    if ([...editor.querySelectorAll('.key-term')].some((term) => range.intersectsNode(term))) return;
    const label = selection.toString().trim();
    if (!label) return;
    const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
    if (!room) return;
    const beforeState = copyDescriptionState(room);
    const keyId = `key-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const keyTerm = document.createElement('span');
    keyTerm.className = 'key-term';
    keyTerm.dataset.keyId = keyId;
    keyTerm.contentEditable = 'true';
    keyTerm.spellcheck = false;
    keyTerm.append(range.extractContents());
    range.insertNode(keyTerm);
    selection.removeAllRanges();
    const serialized = serializeDescription(editor);
    room.description = serialized.text;
    room.descriptionHtml = serialized.html;
    const keyRange = serialized.keyRanges[keyId];
    const trimOffset = keyRange.label.indexOf(label);
    const position = keyRange.position + Math.max(0, trimOffset);
    room.keys.push({ id: keyId, label, details: '', hidden: [], position, anchored: true });
    room.keys.sort((a, b) => a.position - b.position);
    recordDescriptionEdit(room, beforeState);
    renderEditor();
    renderMap();
    persist();
    return;
  }
  const removeKeyId = event.target.dataset.removeKey;
  if (removeKeyId) {
    const room = dungeon.rooms.find((item) => item.id === selectedRoomId);
    const beforeState = copyDescriptionState(room);
    const keyTerm = roomEditor.querySelector(`.key-term[data-key-id="${CSS.escape(removeKeyId)}"]`);
    if (keyTerm) {
      keyTerm.replaceWith(...keyTerm.childNodes);
      const serialized = serializeDescription(roomEditor.querySelector('#room-description'));
      room.description = serialized.text;
      room.descriptionHtml = serialized.html;
    }
    room.keys = room.keys.filter((key) => key.id !== removeKeyId);
    recordDescriptionEdit(room, beforeState);
    renderEditor();
    renderMap();
    persist();
    return;
  }
  const addHiddenId = event.target.dataset.addHidden;
  if (addHiddenId) {
    const key = dungeon.rooms.find((item) => item.id === selectedRoomId)?.keys.find((item) => item.id === addHiddenId);
    if (!key) return;
    key.hidden.push('');
    renderEditor();
    roomEditor.querySelector(`[data-key-id="${CSS.escape(addHiddenId)}"][data-key-field="hidden"]:last-of-type`)?.focus();
    persist();
    return;
  }
  const removeHiddenId = event.target.dataset.removeHidden;
  if (removeHiddenId) {
    const key = dungeon.rooms.find((item) => item.id === selectedRoomId)?.keys.find((item) => item.id === removeHiddenId);
    if (!key) return;
    key.hidden.splice(Number(event.target.dataset.hiddenIndex), 1);
    renderEditor();
    persist();
  }
});

document.querySelector('#generate-button').addEventListener('click', () => {
  if (hasAuthoredContent() && !window.confirm('Generate a new layout? This will replace the current rooms and their keys.')) return;
  const count = Number(document.querySelector('#room-count').value);
  dungeon = createDungeon(count, dungeon.title || 'Untitled Dungeon');
  descriptionHistory.clear();
  selectedRoomId = dungeon.rooms[0]?.id ?? null;
  selectedConnectionId = null;
  connectMode = false;
  if (hasCurrentDungeon) {
    render();
    persist();
  }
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
  descriptionHistory.delete(room.id);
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
        hidden: false,
        blocked: false,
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
    <label class="connection-option"><input id="link-hidden" type="checkbox" ${link.hidden ? 'checked' : ''} /> <span><strong>Hidden</strong><small>Render this connection as dashed.</small></span></label>
    <label class="connection-option"><input id="link-blocked" type="checkbox" ${link.blocked ? 'checked' : ''} /> <span><strong>Blocked</strong><small>Draw a line across this connection.</small></span></label>
    <button class="button button-danger" id="delete-link" type="button">Remove connection</button>
  `;
  roomEditor.oninput = (event) => {
    if (event.target.id === 'link-hidden') link.hidden = event.target.checked;
    if (event.target.id === 'link-blocked') link.blocked = event.target.checked;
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

document.querySelector('#export-markdown').addEventListener('click', () => exportFile('markdown'));
document.querySelector('#export-pdf').addEventListener('click', () => exportFile('pdf'));

async function exportFile(format) {
  try {
    if (format === 'markdown') {
      const file = exporters.markdown.export(dungeon, exportOptions);
      if ('showSaveFilePicker' in window) {
        const handle = await window.showSaveFilePicker({
          suggestedName: file.filename,
          types: [{ description: 'Markdown file', accept: { 'text/markdown': ['.md'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(file.blob);
        await writable.close();
        showStatus('Markdown saved to your chosen location.');
        return;
      }
      downloadFile(file.blob, file.filename);
      showStatus('Markdown downloaded.');
      return;
    }

    const file = await exporters.pdf.export(dungeon, exportOptions);
    downloadFile(file.blob, file.filename);
    showStatus('PDF downloaded.');
  } catch (error) {
    if (error.name === 'AbortError') return;
    const label = format === 'pdf' ? 'PDF' : 'Markdown';
    showStatus(`Couldn't export the ${label} file: ${error.message}`, 'error');
  } finally {
    exportMenu.open = false;
  }
}

function downloadFile(blob, filename) {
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
