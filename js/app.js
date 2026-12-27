import { MapEngine, SNAP_POINTS } from './mapEngine.js';
import { SimulationRenderer, OBJECT_STYLES } from './renderer.js';

const START_MIN = 1367; // 22:47
const END_MIN = 1410;   // 23:30

// Пресети пускових рубежів («Старт з...»)
const LAUNCH_PRESETS = [
{ name: 'АЕ «Оленья»', coords: [33.4658, 68.1511] },
{ name: 'АЕ «Енгельс-2»', coords: [46.2031, 51.4819] },
{ name: 'АЕ «Українка»', coords: [128.4317, 51.1714] },
{ name: 'Мис Чауда (Крим)', coords: [35.8333, 45.0083] },
{ name: 'Акваторія Чорного моря (Новоросійськ)', coords: [37.7686, 44.6500] },
{ name: 'Акваторія Каспійського моря (пусковий район)', coords: [48.5000, 44.2000] },
{ name: 'Курська обл. (прикордоння)', coords: [35.3000, 51.5500] },
{ name: 'Приморсько-Ахтарськ', coords: [38.1814, 46.0450] },
];

const DEFAULT_OBJECTS = [
{
id: 'demo_tu22',
type: 'tu22m3',
label: 'Ту-22М3 х3',
count: 1,
startTime: 1367,
duration: 28,
waypoints: [
[39.8, 53.5],
[37.2, 52.3],
[35.4, 51.6],
[38.5, 50.6],
],
},
{
id: 'demo_kh22',
type: 'kh22',
label: 'КР Х-22/32 по Києву',
count: 3,
startTime: 1372,
duration: 12,
waypoints: [
[36.2, 52.0],
[33.4, 51.3],
[30.52, 50.45],
],
},
{
id: 'demo_s400',
type: 's400',
label: 'БР С-400 з Брянщини',
count: 6,
startTime: 1378,
duration: 8,
waypoints: [
[34.36, 52.8],
[32.2, 51.7],
[30.52, 50.45],
],
},
{
id: 'demo_zircon',
type: 'zircon',
label: 'ГКР «Циркон» з Криму',
count: 2,
startTime: 1384,
duration: 9,
waypoints: [
[33.55, 45.35],
[31.8, 48.0],
[30.52, 50.45],
],
},
];

const state = {
aspect: '16:9',
previewMode: false,
isPlaying: false,
currentMinute: START_MIN,
speed: 2,
objects: structuredClone(DEFAULT_OBJECTS),
selectedId: null,
drawingType: null,
drawingPoints: [],
snappingEnabled: true,
hoveredNodeIdx: -1,
draggingNodeIdx: -1,
snapTarget: null,
dupOffsetMin: 10,
};

const studioApp = document.getElementById('studio-app');
const viewport = document.getElementById('studio-viewport');
const stage = document.getElementById('stage-container');
const drawBanner = document.getElementById('draw-banner');
const sceneListEl = document.getElementById('scene-objects-list');
const sceneCountEl = document.getElementById('scene-objects-count');
const timelineTracksEl = document.getElementById('timeline-tracks');
const scrubber = document.getElementById('timeline-scrubber');
const btnPlay = document.getElementById('btn-play-pause');
const hudClock = document.getElementById('hud-clock');
const timeReadout = document.getElementById('timeline-time-readout');
const hudLegend = document.getElementById('hud-legend');
const hudLog = document.getElementById('hud-active-log');
const inspectorPanel = document.getElementById('object-inspector');

const mapEngine = new MapEngine('map');
mapEngine.init();
const renderer = new SimulationRenderer('sim-canvas', mapEngine);

function formatHHMM(min) {
const norm = ((Math.floor(min) % 1440) + 1440) % 1440;
return ${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(norm % 60).padStart(2, '0')};
}

function formatHHMMSS(min) {
const sec = ((Math.floor(min * 60) % 86400) + 86400) % 86400;
return [
Math.floor(sec / 3600),
Math.floor((sec % 3600) / 60),
sec % 60,
].map((n) => String(n).padStart(2, '0')).join(':');
}

function renderFrame() {
hudClock.textContent = formatHHMM(state.currentMinute);
timeReadout.textContent = formatHHMMSS(state.currentMinute);
scrubber.value = state.currentMinute;

const { activeTypes, activeLogs } = renderer.render(
state.objects,
state.currentMinute,
state.drawingPoints,
state.drawingType,
{
selectedId: state.selectedId,
hoveredNodeIdx: state.hoveredNodeIdx,
snapTarget: state.snapTarget,
}
);

const typesArr = Array.from(activeTypes);
hudLegend.innerHTML =
'ТИПИ ОЗБРОЄННЯ' +
(typesArr.length
? typesArr
.map((t) => {
const st = OBJECT_STYLES[t];
if (!st || st.category === 'aircraft') return '';
return <div class="legend-item"><span class="legend-line" style="background:${st.color}; box-shadow:0 0 8px ${st.glow};"></span><span>${st.label}</span></div>;
})
.join('')
: 'Немає пусків у кадрі');

hudLog.innerHTML = activeLogs
.map((l) => <div class="log-item"><span class="log-time">${l.time}</span><span>${l.label}</span></div>)
.join('');
}

mapEngine.onRender(renderFrame);

let lastTs = null;
function loop(ts) {
if (state.isPlaying) {
if (lastTs === null) lastTs = ts;
const dt = Math.min((ts - lastTs) / 1000, 0.1);
lastTs = ts;
state.currentMinute += dt * state.speed;
if (state.currentMinute >= END_MIN) {
state.currentMinute = END_MIN;
state.isPlaying = false;
btnPlay.textContent = '▶';
}
renderFrame();
} else {
lastTs = null;
}
requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function resizeStage() {
const pad = state.previewMode ? 0 : 28;
const availW = viewport.clientWidth - pad;
const availH = viewport.clientHeight - pad;
const ratio = state.aspect === '16:9' ? 16 / 9 : 9 / 16;
let w = availW;
let h = w / ratio;
if (h > availH) {
h = availH;
w = h * ratio;
}
stage.style.width = ${Math.floor(w)}px;
stage.style.height = ${Math.floor(h)}px;
mapEngine.resize();
renderer.resize();
renderFrame();
}
window.addEventListener('resize', resizeStage);
setTimeout(resizeStage, 60);

function rebuildLists() {
sceneCountEl.textContent = state.objects.length;

sceneListEl.innerHTML = state.objects
.map((obj) => {
const st = OBJECT_STYLES[obj.type] || OBJECT_STYLES.kh101;
const sel = obj.id === state.selectedId ? 'selected' : '';
return  <div class="scene-item ${sel}" data-id="${obj.id}"> <div class="scene-item-left"> <span class="scene-item-dot" style="background:${st.color}; box-shadow:0 0 6px ${st.glow};"></span> <span class="scene-item-title">${obj.label}</span> </div> <span class="scene-item-meta">${formatHHMM(obj.startTime)} · x${obj.count}</span> </div>;
})
.join('');

sceneListEl.querySelectorAll('.scene-item').forEach((el) => {
el.addEventListener('click', () => selectObject(el.dataset.id));
});

const totalSpan = END_MIN - START_MIN;
timelineTracksEl.innerHTML = state.objects
.map((obj) => {
const st = OBJECT_STYLES[obj.type] || OBJECT_STYLES.kh101;
const leftPct = Math.max(0, ((obj.startTime - START_MIN) / totalSpan) * 100);
const widthPct = Math.max(4, (obj.duration / totalSpan) * 100);
const sel = obj.id === state.selectedId ? 'selected' : '';
return  <div class="track-row ${sel}" data-id="${obj.id}"> <div class="track-name">${obj.label}</div> <div class="track-lane"> <div class="track-bar" style="left:${leftPct}%; width:${widthPct}%; background:${st.glow}55; border-color:${st.color};"> ${obj.label} (x${obj.count}) </div> </div> </div>;
})
.join('');

timelineTracksEl.querySelectorAll('.track-row').forEach((el) => {
el.addEventListener('click', () => selectObject(el.dataset.id));
});
}

function findSnapPoint(screenX, screenY) {
if (!state.snappingEnabled || !mapEngine.map) return null;
let best = null;
let bestDist = 18;
for (const pt of SNAP_POINTS) {
const p = mapEngine.map.project(pt.coords);
const d = Math.hypot(p.x - screenX, p.y - screenY);
if (d < bestDist) {
bestDist = d;
best = pt;
}
}
return best;
}

function duplicateSelectedObject(offsetMinutes = state.dupOffsetMin) {
const src = state.objects.find((o) => o.id === state.selectedId);
if (!src) return;
const copy = structuredClone(src);
copy.id = obj_${Date.now()}_${Math.floor(Math.random() * 1000)};
copy.startTime = Math.min(END_MIN - 1, src.startTime + Number(offsetMinutes || 0));
copy.label = src.label.includes('Хвиля') ? ${src.label}+ : ${src.label} (Хвиля 2);
if (Number(offsetMinutes) === 0) {
copy.waypoints = copy.waypoints.map(([lng, lat]) => [lng + 0.03, lat + 0.03]);
}
state.objects.push(copy);
selectObject(copy.id);
renderFrame();
}

function selectObject(id) {
state.selectedId = id;
state.hoveredNodeIdx = -1;
rebuildLists();
const obj = state.objects.find((o) => o.id === id);
const presetOptions = LAUNCH_PRESETS.map(
(p, idx) => <option value="${idx}">${p.name}</option>
).join('');

if (!obj) {
inspectorPanel.innerHTML =  <div style="color:var(--text-muted); font-size:11px; margin-bottom:10px;"> Оберіть об'єкт у списку зліва або оберіть рубіж для нового маршруту. </div> <div class="form-group"> <label>Старт з рубежу (новий маршрут)</label> <div class="preset-row"> <select id="launch-preset-select" class="studio-input">${presetOptions}</select> <button type="button" id="btn-apply-preset" class="header-btn primary">Старт</button> </div> </div>;
document.getElementById('btn-apply-preset')?.addEventListener('click', () => {
const idx = Number(document.getElementById('launch-preset-select').value);
const preset = LAUNCH_PRESETS[idx];
if (!preset) return;
startDrawing('kh101');
state.drawingPoints = [preset.coords.slice()];
mapEngine.map?.flyTo({ center: preset.coords, zoom: 5.5, duration: 500 });
renderFrame();
});
return;
}

inspectorPanel.innerHTML = <div class="form-group"> <label>Підпис об'єкта</label> <input type="text" id="obj-label" class="studio-input" value="${obj.label}" /> </div> <div class="form-row"> <div class="form-group"> <label>Кількість (1–20)</label> <input type="number" id="obj-count" class="studio-input mono-input" min="1" max="20" value="${obj.count}" /> </div> <div class="form-group"> <label>Тривалість (хв)</label> <input type="number" id="obj-duration" class="studio-input mono-input" min="1" max="120" value="${obj.duration}" /> </div> </div> <div class="form-group"> <label>Час старту (${formatHHMM(obj.startTime)})</label> <input type="range" id="obj-start" class="timeline-scrubber" min="${START_MIN}" max="${END_MIN - 1}" value="${obj.startTime}" /> </div> <div class="form-group"> <label>Старт з... (замінити першу точку)</label> <div class="preset-row"> <select id="launch-preset-select" class="studio-input">${presetOptions}</select> <button type="button" id="btn-apply-preset" class="header-btn">Задати</button> </div> </div> <div class="form-group"> <label>Зсув часу для дубліката</label> <div class="wave-presets"> <button type="button" class="wave-chip ${state.dupOffsetMin === 5 ? 'active' : ''}" data-offset="5">+5 хв</button> <button type="button" class="wave-chip ${state.dupOffsetMin === 15 ? 'active' : ''}" data-offset="15">+15 хв</button> <button type="button" class="wave-chip ${state.dupOffsetMin === 30 ? 'active' : ''}" data-offset="30">+30 хв</button> </div> <button type="button" id="btn-duplicate-obj" class="header-btn primary" style="width:100%;">⧉ Дублювати хвилю (+${state.dupOffsetMin} хв)</button> </div> <div class="inspector-actions"> <button type="button" id="btn-delete-obj" class="header-btn danger">Видалити об'єкт</button> </div> <div class="inspector-hint"> • Тягніть вузли на карті для редагування.<br/> • Клік по лінії додає нову точку.<br/> • Правий клік по вузлу видаляє точку.<br/> • Ctrl+D — дублювати хвилю. </div>;

document.getElementById('obj-label').addEventListener('input', (e) => {
obj.label = e.target.value;
rebuildLists();
renderFrame();
});
document.getElementById('obj-count').addEventListener('input', (e) => {
obj.count = Math.max(1, Math.min(20, Number(e.target.value) || 1));
rebuildLists();
renderFrame();
});
document.getElementById('obj-duration').addEventListener('input', (e) => {
obj.duration = Math.max(1, Number(e.target.value) || 1);
rebuildLists();
renderFrame();
});
document.getElementById('obj-start').addEventListener('input', (e) => {
obj.startTime = Number(e.target.value);
rebuildLists();
renderFrame();
});
document.getElementById('btn-apply-preset').addEventListener('click', () => {
const idx = Number(document.getElementById('launch-preset-select').value);
const preset = LAUNCH_PRESETS[idx];
if (!preset) return;
obj.waypoints[0] = preset.coords.slice();
state.snapTarget = { name: preset.name, coords: preset.coords };
setTimeout(() => { state.snapTarget = null; renderFrame(); }, 1200);
renderFrame();
});
inspectorPanel.querySelectorAll('.wave-chip').forEach((chip) => {
chip.addEventListener('click', () => {
state.dupOffsetMin = Number(chip.dataset.offset);
selectObject(obj.id);
});
});
document.getElementById('btn-duplicate-obj').addEventListener('click', () => {
duplicateSelectedObject(state.dupOffsetMin);
});
document.getElementById('btn-delete-obj').addEventListener('click', () => {
state.objects = state.objects.filter((o) => o.id !== obj.id);
state.selectedId = null;
selectObject(null);
rebuildLists();
renderFrame();
});
}

function startDrawing(type) {
state.drawingType = type;
state.drawingPoints = [];
drawBanner.classList.add('active');
document.querySelectorAll('.asset-btn').forEach((b) => {
b.classList.toggle('drawing-active', b.dataset.type === type);
});
mapEngine.map.getCanvas().style.cursor = 'crosshair';
renderFrame();
}

function finishDrawing() {
if (!state.drawingType || state.drawingPoints.length < 2) {
cancelDrawing();
return;
}
const st = OBJECT_STYLES[state.drawingType] || OBJECT_STYLES.kh101;
const newObj = {
id: obj_${Date.now()},
type: state.drawingType,
label: st.label,
count: st.category === 'aircraft' ? 1 : 3,
startTime: Math.round(state.currentMinute),
duration: st.category === 'aircraft' ? 20 : 10,
waypoints: state.drawingPoints.slice(),
};
state.objects.push(newObj);
cancelDrawing();
selectObject(newObj.id);
renderFrame();
}

function cancelDrawing() {
state.drawingType = null;
state.drawingPoints = [];
drawBanner.classList.remove('active');
document.querySelectorAll('.asset-btn').forEach((b) => b.classList.remove('drawing-active'));
mapEngine.map.getCanvas().style.cursor = '';
renderFrame();
}

setTimeout(() => {
const map = mapEngine.map;
if (!map) return;

const canvasEl = map.getCanvas();

map.on('mousemove', (e) => {
const { x, y } = e.point;
const snap = findSnapPoint(x, y);
state.snapTarget = snap;

if (state.draggingNodeIdx !== -1 && state.selectedId) {
  const selObj = state.objects.find((o) => o.id === state.selectedId);
  if (selObj) {
    selObj.waypoints[state.draggingNodeIdx] = snap
      ? snap.coords.slice()
      : [e.lngLat.lng, e.lngLat.lat];
    renderFrame();
  }
  return;
}

if (!state.drawingType && state.selectedId) {
  const selObj = state.objects.find((o) => o.id === state.selectedId);
  const hitIdx = renderer.hitTestNode(selObj, x, y, 10);
  state.hoveredNodeIdx = hitIdx;
  canvasEl.style.cursor = hitIdx !== -1 ? 'grab' : '';
  renderFrame();
} else if (state.drawingType) {
  renderFrame();
}


});

map.on('mousedown', (e) => {
if (e.originalEvent.button !== 0 || state.drawingType || !state.selectedId) return;
const selObj = state.objects.find((o) => o.id === state.selectedId);
const hitIdx = renderer.hitTestNode(selObj, e.point.x, e.point.y, 10);
if (hitIdx !== -1) {
state.draggingNodeIdx = hitIdx;
map.dragPan.disable();
canvasEl.style.cursor = 'grabbing';
}
});

window.addEventListener('mouseup', () => {
if (state.draggingNodeIdx !== -1) {
state.draggingNodeIdx = -1;
map.dragPan.enable();
canvasEl.style.cursor = state.hoveredNodeIdx !== -1 ? 'grab' : '';
renderFrame();
}
});

map.on('contextmenu', (e) => {
if (state.drawingType || !state.selectedId) return;
const selObj = state.objects.find((o) => o.id === state.selectedId);
const hitIdx = renderer.hitTestNode(selObj, e.point.x, e.point.y, 10);
if (hitIdx !== -1 && selObj.waypoints.length > 2) {
e.preventDefault();
selObj.waypoints.splice(hitIdx, 1);
state.hoveredNodeIdx = -1;
renderFrame();
}
});

map.on('click', (e) => {
const snap = findSnapPoint(e.point.x, e.point.y);
const coord = snap ? snap.coords.slice() : [e.lngLat.lng, e.lngLat.lat];

if (state.drawingType) {
  state.drawingPoints.push(coord);
  renderFrame();
  return;
}

if (state.selectedId) {
  const selObj = state.objects.find((o) => o.id === state.selectedId);
  const hitNode = renderer.hitTestNode(selObj, e.point.x, e.point.y, 10);
  if (hitNode === -1) {
    const insertIdx = renderer.hitTestSegment(selObj, e.point.x, e.point.y, 8);
    if (insertIdx !== -1) {
      selObj.waypoints.splice(insertIdx, 0, coord);
      renderFrame();
    }
  }
}


});

map.on('dblclick', (e) => {
if (!state.drawingType) return;
e.preventDefault();
finishDrawing();
});
}, 200);

const btnSnap = document.getElementById('btn-toggle-snap');
btnSnap?.addEventListener('click', () => {
state.snappingEnabled = !state.snappingEnabled;
btnSnap.classList.toggle('snap-active', state.snappingEnabled);
if (!state.snappingEnabled) state.snapTarget = null;
renderFrame();
});

document.querySelectorAll('.asset-btn').forEach((btn) => {
btn.addEventListener('click', () => startDrawing(btn.dataset.type));
});

document.getElementById('input-event-title').addEventListener('input', (e) => {
document.getElementById('hud-title').textContent = e.target.value;
});
document.getElementById('input-event-date').addEventListener('input', (e) => {
document.getElementById('hud-date').textContent = e.target.value;
});
document.getElementById('input-subtitles').addEventListener('input', (e) => {
document.getElementById('hud-subtitles').textContent = e.target.value;
});
document.getElementById('input-watermark').addEventListener('input', (e) => {
document.getElementById('hud-watermark').textContent = e.target.value;
});

btnPlay.addEventListener('click', () => {
if (state.currentMinute >= END_MIN) state.currentMinute = START_MIN;
state.isPlaying = !state.isPlaying;
btnPlay.textContent = state.isPlaying ? '⏸' : '▶';
});
document.getElementById('btn-reset-time').addEventListener('click', () => {
state.isPlaying = false;
btnPlay.textContent = '▶';
state.currentMinute = START_MIN;
renderFrame();
});
scrubber.addEventListener('input', (e) => {
state.currentMinute = Number(e.target.value);
renderFrame();
});
document.querySelectorAll('.speed-btn').forEach((btn) => {
btn.addEventListener('click', () => {
document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
btn.classList.add('active');
state.speed = Number(btn.dataset.speed);
});
});

document.querySelectorAll('.aspect-btn').forEach((btn) => {
btn.addEventListener('click', () => {
document.querySelectorAll('.aspect-btn').forEach((b) => b.classList.remove('active'));
btn.classList.add('active');
state.aspect = btn.dataset.aspect;
resizeStage();
});
});

function setPreview(on) {
state.previewMode = on;
studioApp.classList.toggle('preview-mode', on);
setTimeout(resizeStage, 40);
}
document.getElementById('btn-preview-mode').addEventListener('click', () => setPreview(true));
document.getElementById('btn-exit-preview').addEventListener('click', () => setPreview(false));
document.getElementById('btn-fit-map').addEventListener('click', () => mapEngine.fitUkraine());

document.getElementById('btn-export-json').addEventListener('click', () => {
const payload = {
title: document.getElementById('input-event-title').value,
date: document.getElementById('input-event-date').value,
subtitles: document.getElementById('input-subtitles').value,
watermark: document.getElementById('input-watermark').value,
objects: state.objects,
};
const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
const a = document.createElement('a');
a.href = URL.createObjectURL(blob);
a.download = osint-scenario-${new Date().toISOString().slice(0, 10)}.json;
a.click();
});

const fileInput = document.getElementById('input-json-file');
document.getElementById('btn-import-json').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
const file = e.target.files?.[0];
if (!file) return;
const reader = new FileReader();
reader.onload = () => {
try {
const data = JSON.parse(String(reader.result));
if (Array.isArray(data.objects)) state.objects = data.objects;
if (data.title) {
document.getElementById('input-event-title').value = data.title;
document.getElementById('hud-title').textContent = data.title;
}
if (data.date) {
document.getElementById('input-event-date').value = data.date;
document.getElementById('hud-date').textContent = data.date;
}
if (data.subtitles) {
document.getElementById('input-subtitles').value = data.subtitles;
document.getElementById('hud-subtitles').textContent = data.subtitles;
}
if (data.watermark) {
document.getElementById('input-watermark').value = data.watermark;
document.getElementById('hud-watermark').textContent = data.watermark;
}
state.selectedId = null;
selectObject(null);
rebuildLists();
renderFrame();
} catch (err) {
alert('Помилка читання JSON: ' + err.message);
}
};
reader.readAsText(file);
fileInput.value = '';
});

document.addEventListener('keydown', (e) => {
if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
e.preventDefault();
duplicateSelectedObject(state.dupOffsetMin);
return;
}
if (e.code === 'Space') {
e.preventDefault();
btnPlay.click();
} else if (e.key === 'Enter' && state.drawingType) {
e.preventDefault();
finishDrawing();
} else if (e.key === 'Escape') {
if (state.drawingType) cancelDrawing();
else if (state.previewMode) setPreview(false);
}
});

rebuildLists();
selectObject(state.objects[1]?.id || null);
renderFrame();
