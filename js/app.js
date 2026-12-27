/**
 * app.js — Повноцінне ядро OSINT Map Studio.
 * Включає: редагування вузлів (Drag & Drop), Snapping, дублювання хвиль (Ctrl+D),
 * пресети «Старт з...», 2D/3D режим, кейфрейми камери (K), експорт відео (MediaRecorder)
 * та панель керування шарами «ШАРИ КАРТИ» (межі областей, 25 міст, авто-фільтр цілей).
 */

import { MapEngine, SNAP_POINTS, UKRAINE_CITIES } from './mapEngine.js';
import { SimulationRenderer, OBJECT_STYLES } from './renderer.js';

const START_MIN = 1367; // 22:47
const END_MIN = 1410;   // 23:30
const AUTOSAVE_KEY = 'osint_map_studio_state_v3';

const LAUNCH_PRESETS = [
  { id: 'olenya', name: 'АЕ «Оленья»', coords: [33.4658, 68.1511] },
  { id: 'engels', name: 'АЕ «Енгельс-2»', coords: [46.2031, 51.4819] },
  { id: 'ukrainka', name: 'АЕ «Українка»', coords: [128.4317, 51.1714] },
  { id: 'chauda', name: 'Мис Чауда (Крим)', coords: [35.8333, 45.0083] },
  { id: 'novorossiysk', name: 'Чорне море (Новоросійськ)', coords: [37.7686, 44.65] },
  { id: 'caspian', name: 'Каспійське море (пуск)', coords: [48.5, 44.2] },
  { id: 'kursk_border', name: 'Курська обл. (прикордоння)', coords: [35.3, 51.55] },
  { id: 'primorsko', name: 'Приморсько-Ахтарськ', coords: [38.1814, 46.045] },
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
      [30.5234, 50.4501],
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
      [30.5234, 50.4501],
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
      [30.5234, 50.4501],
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
  cameraKeyframes: [],
  selectedId: null,
  drawingType: null,
  drawingPoints: [],
  snappingEnabled: true,
  hoveredNodeIdx: -1,
  draggingNodeIdx: -1,
  snapTarget: null,
  dupOffsetMin: 10,
  isExporting: false,
  // Стан панелі шарів карти
  showOblasts: true,
  cityDisplayMode: 'all', // 'all' | 'selected' | 'none'
  selectedCities: ['Київ'],
  citySearchQuery: '',
};

// Елементи інтерфейсу
const studioApp = document.getElementById('studio-app');
const viewport = document.getElementById('studio-viewport');
const stage = document.getElementById('stage-container');
const drawBanner = document.getElementById('draw-banner');
const sceneListEl = document.getElementById('scene-objects-list');
const sceneCountEl = document.getElementById('scene-objects-count');
const timelineTracksEl = document.getElementById('timeline-tracks');
const cameraTrackLane = document.getElementById('camera-track-lane');
const scrubber = document.getElementById('timeline-scrubber');
const btnPlay = document.getElementById('btn-play-pause');
const hudClock = document.getElementById('hud-clock');
const timeReadout = document.getElementById('timeline-time-readout');
const hudLegend = document.getElementById('hud-legend');
const hudLog = document.getElementById('hud-active-log');
const inspectorPanel = document.getElementById('object-inspector');
const exportCanvas = document.getElementById('export-canvas');
const exportOverlay = document.getElementById('export-overlay');
const exportStatusText = document.getElementById('export-status-text');
const exportProgressFill = document.getElementById('export-progress-fill');

// Елементи панелі шарів карти
const toggleOblastsEl = document.getElementById('toggle-oblasts-layer');
const cityModeBtns = document.querySelectorAll('#city-mode-control .seg-btn');
const cityChipsGrid = document.getElementById('city-chips-grid');
const citySearchInput = document.getElementById('input-city-search');

const mapEngine = new MapEngine('map');
mapEngine.init();
const renderer = new SimulationRenderer('sim-canvas', mapEngine);

function formatHHMM(min) {
  const norm = ((Math.floor(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(norm % 60).padStart(2, '0')}`;
}

function formatHHMMSS(min) {
  const sec = ((Math.floor(min * 60) % 86400) + 86400) % 86400;
  return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function haversineKm(c1, c2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(c2[1] - c1[1]);
  const dLng = toRad(c2[0] - c1[0]);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(c1[1])) * Math.cos(toRad(c2[1])) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function saveAutoState() {
  try {
    localStorage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({
        title: document.getElementById('input-event-title')?.value,
        date: document.getElementById('input-event-date')?.value,
        subtitles: document.getElementById('input-subtitles')?.value,
        watermark: document.getElementById('input-watermark')?.value,
        objects: state.objects,
        cameraKeyframes: state.cameraKeyframes,
        showOblasts: state.showOblasts,
        cityDisplayMode: state.cityDisplayMode,
        selectedCities: state.selectedCities,
      })
    );
  } catch (e) {
    console.warn('localStorage autosave skipped:', e);
  }
}

function loadAutoState() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data.objects)) state.objects = data.objects;
    if (Array.isArray(data.cameraKeyframes)) state.cameraKeyframes = data.cameraKeyframes;
    if (typeof data.showOblasts === 'boolean') state.showOblasts = data.showOblasts;
    if (['all', 'selected', 'none'].includes(data.cityDisplayMode)) {
      state.cityDisplayMode = data.cityDisplayMode;
    }
    if (Array.isArray(data.selectedCities)) state.selectedCities = data.selectedCities;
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
  } catch (e) {
    console.warn('localStorage load failed:', e);
  }
}

function syncMapLayers() {
  if (toggleOblastsEl) toggleOblastsEl.checked = state.showOblasts;
  cityModeBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === state.cityDisplayMode);
  });
  mapEngine.applyLayerSettings({
    showOblasts: state.showOblasts,
    cityDisplayMode: state.cityDisplayMode,
    selectedCities: state.selectedCities,
  });
}

function renderCityChips() {
  if (!cityChipsGrid) return;
  const q = state.citySearchQuery.trim().toLowerCase();
  const filtered = UKRAINE_CITIES.filter((c) => c.name.toLowerCase().includes(q));

  cityChipsGrid.innerHTML = filtered
    .map((c) => {
      const isActive = state.selectedCities.includes(c.name);
      return `<button type="button" class="city-chip ${isActive ? 'active' : ''}" data-city="${c.name}">${c.name}</button>`;
    })
    .join('');

  cityChipsGrid.querySelectorAll('.city-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const name = chip.dataset.city;
      if (state.selectedCities.includes(name)) {
        state.selectedCities = state.selectedCities.filter((n) => n !== name);
      } else {
        state.selectedCities.push(name);
      }
      if (state.cityDisplayMode !== 'selected') {
        state.cityDisplayMode = 'selected';
      }
      syncMapLayers();
      renderCityChips();
      saveAutoState();
    });
  });
}

function autoSelectTargetCities() {
  const matched = new Set();
  state.objects.forEach((obj) => {
    if (!obj.waypoints || obj.waypoints.length === 0) return;
    const endPt = obj.waypoints[obj.waypoints.length - 1];
    UKRAINE_CITIES.forEach((city) => {
      if (haversineKm(endPt, city.coords) <= 45) {
        matched.add(city.name);
      }
    });
  });
  state.selectedCities = Array.from(matched);
  state.cityDisplayMode = 'selected';
  syncMapLayers();
  renderCityChips();
  saveAutoState();
}

function findSnapPoint(x, y, threshold = 18) {
  if (!state.snappingEnabled || !mapEngine.map) return null;
  let best = null;
  let bestDist = threshold;
  for (const pt of SNAP_POINTS) {
    const p = mapEngine.map.project(pt.coords);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = pt;
    }
  }
  return best;
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function applyCameraKeyframes(currentMinute) {
  const kfs = state.cameraKeyframes;
  if (!mapEngine.map || kfs.length < 2) return;
  const sorted = kfs.slice().sort((a, b) => a.time - b.time);

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];

  if (currentMinute <= prev.time) {
    mapEngine.map.jumpTo({ center: prev.center, zoom: prev.zoom, pitch: prev.pitch, bearing: prev.bearing });
    return;
  }
  if (currentMinute >= next.time) {
    mapEngine.map.jumpTo({ center: next.center, zoom: next.zoom, pitch: next.pitch, bearing: next.bearing });
    return;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    if (currentMinute >= sorted[i].time && currentMinute <= sorted[i + 1].time) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.time - prev.time);
  const t = smoothstep((currentMinute - prev.time) / span);
  mapEngine.map.jumpTo({
    center: [
      prev.center[0] + (next.center[0] - prev.center[0]) * t,
      prev.center[1] + (next.center[1] - prev.center[1]) * t,
    ],
    zoom: prev.zoom + (next.zoom - prev.zoom) * t,
    pitch: prev.pitch + (next.pitch - prev.pitch) * t,
    bearing: prev.bearing + (next.bearing - prev.bearing) * t,
  });
}

function renderCameraKeyframes() {
  if (!cameraTrackLane) return;
  const totalSpan = END_MIN - START_MIN;
  cameraTrackLane.innerHTML = state.cameraKeyframes
    .map((kf) => {
      const leftPct = Math.max(0, Math.min(100, ((kf.time - START_MIN) / totalSpan) * 100));
      return `<div class="kf-marker" data-id="${kf.id}" style="left:${leftPct}%;" title="${formatHHMM(kf.time)} · zoom ${kf.zoom} · pitch ${kf.pitch}°"></div>`;
    })
    .join('');

  cameraTrackLane.querySelectorAll('.kf-marker').forEach((el) => {
    const id = el.dataset.id;
    const kf = state.cameraKeyframes.find((k) => k.id === id);
    if (!kf) return;

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      state.currentMinute = kf.time;
      mapEngine.map?.jumpTo({ center: kf.center, zoom: kf.zoom, pitch: kf.pitch, bearing: kf.bearing });
      renderFrame();
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      state.cameraKeyframes = state.cameraKeyframes.filter((k) => k.id !== id);
      saveAutoState();
      renderCameraKeyframes();
    });

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const laneRect = cameraTrackLane.getBoundingClientRect();
      const onMove = (ev) => {
        const ratio = Math.max(0, Math.min(1, (ev.clientX - laneRect.left) / laneRect.width));
        kf.time = START_MIN + ratio * totalSpan;
        el.style.left = `${ratio * 100}%`;
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        saveAutoState();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });
}

function addCameraKeyframe() {
  const cam = mapEngine.getCameraState();
  state.cameraKeyframes.push({
    id: `kf_${Date.now()}`,
    time: Number(state.currentMinute.toFixed(2)),
    center: cam.center,
    zoom: cam.zoom,
    pitch: cam.pitch,
    bearing: cam.bearing,
    easing: 'easeInOut',
  });
  saveAutoState();
  renderCameraKeyframes();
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
    '<div class="legend-title">ТИПИ ОЗБРОЄННЯ</div>' +
    (typesArr.length
      ? typesArr
          .map((t) => {
            const st = OBJECT_STYLES[t];
            if (!st || st.category === 'aircraft') return '';
            return `<div class="legend-item"><span class="legend-line" style="background:${st.color}; box-shadow:0 0 8px ${st.glow};"></span><span>${st.label}</span></div>`;
          })
          .join('')
      : '<div class="legend-item" style="opacity:0.5">Немає пусків у кадрі</div>');

  hudLog.innerHTML = activeLogs
    .map((l) => `<div class="log-item"><span class="log-time">${l.time}</span><span>${l.label}</span></div>`)
    .join('');
}

mapEngine.onRender(renderFrame);

let lastTs = null;
function loop(ts) {
  if (state.isPlaying && !state.isExporting) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min((ts - lastTs) / 1000, 0.1);
    lastTs = ts;
    state.currentMinute += dt * state.speed;
    if (state.cameraKeyframes.length >= 2) {
      applyCameraKeyframes(state.currentMinute);
    }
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
  stage.style.width = `${Math.floor(w)}px`;
  stage.style.height = `${Math.floor(h)}px`;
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
      return `
        <div class="scene-item ${sel}" data-id="${obj.id}">
          <div class="scene-item-left">
            <span class="scene-item-dot" style="background:${st.color}; box-shadow:0 0 6px ${st.glow};"></span>
            <span class="scene-item-title">${obj.label}</span>
          </div>
          <span class="scene-item-meta">${formatHHMM(obj.startTime)} · x${obj.count}</span>
        </div>`;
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
      return `
        <div class="track-row ${sel}" data-id="${obj.id}">
          <div class="track-name">${obj.label}</div>
          <div class="track-lane">
            <div class="track-bar" style="left:${leftPct}%; width:${widthPct}%; background:${st.glow}55; border-color:${st.color};">
              ${obj.label} (x${obj.count})
            </div>
          </div>
        </div>`;
    })
    .join('');

  timelineTracksEl.querySelectorAll('.track-row').forEach((el) => {
    el.addEventListener('click', () => selectObject(el.dataset.id));
  });
}

function duplicateSelectedObject(offsetMin = 10) {
  const obj = state.objects.find((o) => o.id === state.selectedId);
  if (!obj) return;
  const copy = structuredClone(obj);
  copy.id = `obj_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  copy.startTime = Math.min(END_MIN - 2, obj.startTime + offsetMin);
  copy.label = obj.label.includes('Хвиля') ? `${obj.label} +` : `${obj.label} (Хвиля 2)`;
  if (offsetMin === 0) {
    copy.waypoints = copy.waypoints.map((pt) => [pt[0] + 0.03, pt[1] + 0.03]);
  }
  state.objects.push(copy);
  saveAutoState();
  selectObject(copy.id);
  renderFrame();
}

function selectObject(id) {
  state.selectedId = id;
  state.hoveredNodeIdx = -1;
  rebuildLists();
  const obj = state.objects.find((o) => o.id === id);
  if (!obj) {
    inspectorPanel.innerHTML = '<div class="inspector-empty">Оберіть об\'єкт у списку зліва або клікніть по траєкторії на карті.</div>';
    renderFrame();
    return;
  }

  const presetOptions = LAUNCH_PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');

  inspectorPanel.innerHTML = `
    <div class="form-group">
      <label>Підпис об'єкта</label>
      <input type="text" id="obj-label" class="studio-input" value="${obj.label}" />
    </div>
    <div class="form-group">
      <label>Старт з рубежу (пресет)</label>
      <div class="preset-row">
        <select id="obj-launch-preset" class="studio-input">${presetOptions}</select>
        <button type="button" id="btn-apply-preset" class="header-btn">Задати</button>
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label>Кількість (1–20)</label>
        <input type="number" id="obj-count" class="studio-input mono-input" min="1" max="20" value="${obj.count}" />
      </div>
      <div class="form-group">
        <label>Тривалість (хв)</label>
        <input type="number" id="obj-duration" class="studio-input mono-input" min="1" max="120" value="${obj.duration}" />
      </div>
    </div>
    <div class="form-group">
      <label>Час старту (${formatHHMM(obj.startTime)})</label>
      <input type="range" id="obj-start" class="timeline-scrubber" min="${START_MIN}" max="${END_MIN - 1}" value="${obj.startTime}" />
    </div>
    <div class="form-group">
      <label>Зсув дублювання хвилі</label>
      <div class="wave-presets">
        <button type="button" class="wave-chip ${state.dupOffsetMin === 5 ? 'active' : ''}" data-off="5">+5 хв</button>
        <button type="button" class="wave-chip ${state.dupOffsetMin === 10 ? 'active' : ''}" data-off="10">+10 хв</button>
        <button type="button" class="wave-chip ${state.dupOffsetMin === 15 ? 'active' : ''}" data-off="15">+15 хв</button>
        <button type="button" class="wave-chip ${state.dupOffsetMin === 30 ? 'active' : ''}" data-off="30">+30 хв</button>
      </div>
    </div>
    <div class="inspector-actions">
      <button type="button" id="btn-duplicate-obj" class="header-btn primary">⧉ Дублювати хвилю (Ctrl+D)</button>
      <button type="button" id="btn-delete-obj" class="header-btn danger">Видалити об'єкт</button>
    </div>
    <div class="inspector-hint">
      • Перетягуйте вузли мишею на карті.<br>
      • Клік по лінії — додати точку.<br>
      • Правий клік по вузлу — видалити точку.
    </div>
  `;

  document.getElementById('obj-label').addEventListener('input', (e) => {
    obj.label = e.target.value;
    saveAutoState();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('obj-count').addEventListener('input', (e) => {
    obj.count = Math.max(1, Math.min(20, Number(e.target.value) || 1));
    saveAutoState();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('obj-duration').addEventListener('input', (e) => {
    obj.duration = Math.max(1, Number(e.target.value) || 1);
    saveAutoState();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('obj-start').addEventListener('input', (e) => {
    obj.startTime = Number(e.target.value);
    saveAutoState();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('btn-apply-preset').addEventListener('click', () => {
    const pId = document.getElementById('obj-launch-preset').value;
    const preset = LAUNCH_PRESETS.find((p) => p.id === pId);
    if (!preset) return;
    obj.waypoints[0] = preset.coords.slice();
    mapEngine.map?.easeTo({ center: preset.coords, duration: 500 });
    saveAutoState();
    renderFrame();
  });
  inspectorPanel.querySelectorAll('.wave-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.dupOffsetMin = Number(chip.dataset.off);
      inspectorPanel.querySelectorAll('.wave-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
    });
  });
  document.getElementById('btn-duplicate-obj').addEventListener('click', () => duplicateSelectedObject(state.dupOffsetMin));
  document.getElementById('btn-delete-obj').addEventListener('click', () => {
    state.objects = state.objects.filter((o) => o.id !== obj.id);
    state.selectedId = null;
    saveAutoState();
    selectObject(null);
    rebuildLists();
    renderFrame();
  });
  renderFrame();
}

function startDrawing(type) {
  state.drawingType = type;
  state.drawingPoints = [];
  drawBanner.classList.add('active');
  document.querySelectorAll('.asset-btn').forEach((b) => b.classList.toggle('drawing-active', b.dataset.type === type));
  if (mapEngine.map) mapEngine.map.getCanvas().style.cursor = 'crosshair';
  renderFrame();
}

function finishDrawing() {
  if (!state.drawingType || state.drawingPoints.length < 2) {
    cancelDrawing();
    return;
  }
  const st = OBJECT_STYLES[state.drawingType] || OBJECT_STYLES.kh101;
  const newObj = {
    id: `obj_${Date.now()}`,
    type: state.drawingType,
    label: st.label,
    count: st.category === 'aircraft' ? 1 : 3,
    startTime: Math.round(state.currentMinute),
    duration: st.category === 'aircraft' ? 20 : 10,
    waypoints: state.drawingPoints.slice(),
  };
  state.objects.push(newObj);
  saveAutoState();
  cancelDrawing();
  selectObject(newObj.id);
  renderFrame();
}

function cancelDrawing() {
  state.drawingType = null;
  state.drawingPoints = [];
  state.snapTarget = null;
  drawBanner.classList.remove('active');
  document.querySelectorAll('.asset-btn').forEach((b) => b.classList.remove('drawing-active'));
  if (mapEngine.map) mapEngine.map.getCanvas().style.cursor = '';
  renderFrame();
}

function drawHudToCanvas(ctx, w, h, activeTypes, activeLogs) {
  const padX = Math.round(w * 0.035);
  const padY = Math.round(h * 0.038);
  const scale = Math.min(w / 1920, h / 1080) * (w < h ? 1.35 : 1);

  const title = document.getElementById('hud-title')?.textContent || '';
  const date = document.getElementById('hud-date')?.textContent || '';
  const clock = document.getElementById('hud-clock')?.textContent || '';
  const subtitle = document.getElementById('hud-subtitles')?.textContent || '';
  const watermark = document.getElementById('hud-watermark')?.textContent || '';

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 14 * scale;

  ctx.font = `800 ${Math.round(44 * scale)}px Inter, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(title, padX, padY);

  ctx.font = `700 ${Math.round(25 * scale)}px Inter, sans-serif`;
  ctx.fillStyle = '#E53935';
  ctx.fillText(date, padX, padY + Math.round(52 * scale));

  ctx.font = `700 ${Math.round(68 * scale)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(clock, padX, padY + Math.round(88 * scale));
  ctx.restore();

  let logY = padY + Math.round(170 * scale);
  (activeLogs || []).slice(0, 3).forEach((item) => {
    const text = `${item.time}  ${item.label}`;
    ctx.font = `600 ${Math.round(18 * scale)}px Inter, sans-serif`;
    const tw = ctx.measureText(text).width + Math.round(26 * scale);
    const th = Math.round(32 * scale);
    ctx.fillStyle = 'rgba(11,13,16,0.78)';
    ctx.fillRect(padX, logY, tw, th);
    ctx.fillStyle = '#E53935';
    ctx.fillRect(padX, logY, 4 * scale, th);
    ctx.fillStyle = '#F0F3F6';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, padX + Math.round(14 * scale), logY + th / 2);
    logY += th + Math.round(8 * scale);
  });

  const typesArr = Array.from(activeTypes || []).filter((t) => OBJECT_STYLES[t]?.category !== 'aircraft');
  if (typesArr.length > 0) {
    const lx = padX;
    const ly = Math.round(h * 0.48);
    const itemH = Math.round(26 * scale);
    const boxW = Math.round(250 * scale);
    const boxH = Math.round(34 * scale) + typesArr.length * itemH + Math.round(12 * scale);
    ctx.save();
    ctx.fillStyle = 'rgba(11,13,16,0.72)';
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.roundRect(lx, ly, boxW, boxH, 8 * scale);
    ctx.fill();
    ctx.stroke();
    ctx.font = `700 ${Math.round(13 * scale)}px Inter, sans-serif`;
    ctx.fillStyle = '#94A3B8';
    ctx.textBaseline = 'top';
    ctx.fillText('ТИПИ ОЗБРОЄННЯ', lx + 14 * scale, ly + 12 * scale);
    typesArr.forEach((t, idx) => {
      const st = OBJECT_STYLES[t];
      const iy = ly + Math.round(36 * scale) + idx * itemH;
      ctx.save();
      ctx.strokeStyle = st.color;
      ctx.shadowColor = st.glow;
      ctx.shadowBlur = 10 * scale;
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(lx + 14 * scale, iy + 9 * scale);
      ctx.lineTo(lx + 46 * scale, iy + 9 * scale);
      ctx.stroke();
      ctx.restore();
      ctx.font = `500 ${Math.round(15 * scale)}px Inter, sans-serif`;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(st.label, lx + 56 * scale, iy + 1 * scale);
    });
    ctx.restore();
  }

  if (subtitle) {
    ctx.save();
    ctx.font = `500 ${Math.round(22 * scale)}px Inter, sans-serif`;
    const maxW = Math.round(w * 0.68);
    const boxW = Math.min(ctx.measureText(subtitle).width, maxW) + Math.round(36 * scale);
    const boxH = Math.round(52 * scale);
    ctx.fillStyle = 'rgba(11,13,16,0.82)';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(padX, h - padY - boxH, boxW, boxH, 8 * scale);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(subtitle, padX + Math.round(18 * scale), h - padY - boxH / 2, maxW);
    ctx.restore();
  }

  if (watermark) {
    ctx.save();
    ctx.font = `800 ${Math.round(22 * scale)}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(watermark, w - padX, h - padY);
    ctx.restore();
  }
}

async function startVideoExport() {
  if (state.isExporting || !exportCanvas) return;
  state.isExporting = true;
  state.isPlaying = false;
  btnPlay.textContent = '▶';
  state.currentMinute = START_MIN;

  const w = state.aspect === '9:16' ? 1080 : 1920;
  const h = state.aspect === '9:16' ? 1920 : 1080;
  exportCanvas.width = w;
  exportCanvas.height = h;
  const eCtx = exportCanvas.getContext('2d');

  const mime = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')
    ? 'video/mp4;codecs=avc1'
    : 'video/webm;codecs=vp9';
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  const chunks = [];
  const stream = exportCanvas.captureStream(60);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 8_000_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  exportOverlay?.classList.add('active');
  recorder.start(100);

  const exportLoop = () => {
    if (!state.isExporting) {
      recorder.stop();
      return;
    }

    if (state.cameraKeyframes.length >= 2) {
      applyCameraKeyframes(state.currentMinute);
    }

    const res = renderer.render(state.objects, state.currentMinute, [], null, {});
    hudClock.textContent = formatHHMM(state.currentMinute);
    timeReadout.textContent = formatHHMMSS(state.currentMinute);
    scrubber.value = state.currentMinute;

    eCtx.clearRect(0, 0, w, h);
    eCtx.fillStyle = '#0B0D10';
    eCtx.fillRect(0, 0, w, h);
    const mapCanvas = mapEngine.map?.getCanvas();
    if (mapCanvas) eCtx.drawImage(mapCanvas, 0, 0, w, h);
    eCtx.drawImage(renderer.canvas, 0, 0, w, h);
    drawHudToCanvas(eCtx, w, h, res.activeTypes, res.activeLogs);

    const pct = Math.min(100, Math.round(((state.currentMinute - START_MIN) / (END_MIN - START_MIN)) * 100));
    if (exportStatusText) exportStatusText.textContent = `Рендер відео: ${pct}%...`;
    if (exportProgressFill) exportProgressFill.style.width = `${pct}%`;

    state.currentMinute += (1 / 60) * state.speed;
    if (state.currentMinute >= END_MIN) {
      state.isExporting = false;
      recorder.stop();
      return;
    }
    requestAnimationFrame(exportLoop);
  };

  recorder.onstop = () => {
    exportOverlay?.classList.remove('active');
    if (chunks.length > 0 && state.currentMinute >= END_MIN - 0.1) {
      const blob = new Blob(chunks, { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `osint-map-reconstruct-${new Date().toISOString().slice(0, 10)}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    state.isExporting = false;
    renderFrame();
  };

  requestAnimationFrame(exportLoop);
}

// Події миші на карті: редагування вузлів, Drag & Drop, Snapping, малювання
setTimeout(() => {
  const map = mapEngine.map;
  if (!map) return;

  map.on('mousemove', (e) => {
    const snap = findSnapPoint(e.point.x, e.point.y, 18);
    state.snapTarget = state.drawingType || state.draggingNodeIdx !== -1 ? snap : null;

    if (state.draggingNodeIdx !== -1 && state.selectedId) {
      const obj = state.objects.find((o) => o.id === state.selectedId);
      if (obj) {
        const coords = snap ? snap.coords.slice() : [e.lngLat.lng, e.lngLat.lat];
        obj.waypoints[state.draggingNodeIdx] = coords;
        renderFrame();
      }
      return;
    }

    if (!state.drawingType && state.selectedId) {
      const obj = state.objects.find((o) => o.id === state.selectedId);
      const idx = renderer.hitTestNode(obj, e.point.x, e.point.y, 10);
      state.hoveredNodeIdx = idx;
      map.getCanvas().style.cursor = idx !== -1 ? 'grab' : '';
      renderFrame();
    } else if (state.drawingType) {
      renderFrame();
    }
  });

  map.on('mousedown', (e) => {
    if (e.originalEvent.button !== 0 || state.drawingType || !state.selectedId) return;
    const obj = state.objects.find((o) => o.id === state.selectedId);
    const idx = renderer.hitTestNode(obj, e.point.x, e.point.y, 10);
    if (idx !== -1) {
      state.draggingNodeIdx = idx;
      map.dragPan.disable();
      map.getCanvas().style.cursor = 'grabbing';
    }
  });

  map.on('mouseup', () => {
    if (state.draggingNodeIdx !== -1) {
      state.draggingNodeIdx = -1;
      state.snapTarget = null;
      map.dragPan.enable();
      map.getCanvas().style.cursor = state.hoveredNodeIdx !== -1 ? 'grab' : '';
      saveAutoState();
      renderFrame();
    }
  });

  map.on('contextmenu', (e) => {
    if (state.drawingType || !state.selectedId) return;
    const obj = state.objects.find((o) => o.id === state.selectedId);
    const idx = renderer.hitTestNode(obj, e.point.x, e.point.y, 10);
    if (idx !== -1 && obj.waypoints.length > 2) {
      e.preventDefault();
      obj.waypoints.splice(idx, 1);
      state.hoveredNodeIdx = -1;
      saveAutoState();
      renderFrame();
    }
  });

  map.on('click', (e) => {
    if (state.draggingNodeIdx !== -1) return;
    if (state.drawingType) {
      const snap = findSnapPoint(e.point.x, e.point.y, 18);
      state.drawingPoints.push(snap ? snap.coords.slice() : [e.lngLat.lng, e.lngLat.lat]);
      renderFrame();
      return;
    }

    if (state.selectedId) {
      const obj = state.objects.find((o) => o.id === state.selectedId);
      if (obj && renderer.hitTestNode(obj, e.point.x, e.point.y, 10) === -1) {
        const segIdx = renderer.hitTestSegment(obj, e.point.x, e.point.y, 8);
        if (segIdx !== -1) {
          obj.waypoints.splice(segIdx + 1, 0, [e.lngLat.lng, e.lngLat.lat]);
          saveAutoState();
          renderFrame();
          return;
        }
      }
    }

    const hitObj = renderer.hitTestObject(state.objects, e.point.x, e.point.y, 10);
    if (hitObj) selectObject(hitObj.id);
  });

  map.on('dblclick', (e) => {
    if (!state.drawingType) return;
    e.preventDefault();
    finishDrawing();
  });
}, 250);

// Обробники панелі «Шари карти»
toggleOblastsEl?.addEventListener('change', (e) => {
  state.showOblasts = e.target.checked;
  syncMapLayers();
  saveAutoState();
});

cityModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.cityDisplayMode = btn.dataset.mode;
    syncMapLayers();
    saveAutoState();
  });
});

document.getElementById('btn-auto-target-cities')?.addEventListener('click', autoSelectTargetCities);

citySearchInput?.addEventListener('input', (e) => {
  state.citySearchQuery = e.target.value;
  renderCityChips();
});

document.getElementById('btn-cities-select-all')?.addEventListener('click', () => {
  state.selectedCities = UKRAINE_CITIES.map((c) => c.name);
  state.cityDisplayMode = 'selected';
  syncMapLayers();
  renderCityChips();
  saveAutoState();
});

document.getElementById('btn-cities-clear')?.addEventListener('click', () => {
  state.selectedCities = [];
  state.cityDisplayMode = 'selected';
  syncMapLayers();
  renderCityChips();
  saveAutoState();
});

// Кнопки панелей
document.querySelectorAll('.asset-btn').forEach((btn) => {
  btn.addEventListener('click', () => startDrawing(btn.dataset.type));
});

const btnSnap = document.getElementById('btn-toggle-snap');
btnSnap?.addEventListener('click', () => {
  state.snappingEnabled = !state.snappingEnabled;
  btnSnap.classList.toggle('snap-active', state.snappingEnabled);
  btnSnap.textContent = state.snappingEnabled ? '🧲 Магніт' : 'Магніт (викл)';
  state.snapTarget = null;
  renderFrame();
});

const btnToggle3D = document.getElementById('btn-toggle-3d');
btnToggle3D?.addEventListener('click', () => {
  const is3D = mapEngine.toggle3D();
  btnToggle3D.classList.toggle('mode-3d-active', is3D);
  btnToggle3D.textContent = is3D ? '3D (ON)' : '2D / 3D';
});

document.getElementById('btn-add-keyframe')?.addEventListener('click', addCameraKeyframe);
document.getElementById('btn-export-video')?.addEventListener('click', startVideoExport);
document.getElementById('btn-cancel-export')?.addEventListener('click', () => {
  state.isExporting = false;
});

document.getElementById('input-event-title').addEventListener('input', (e) => {
  document.getElementById('hud-title').textContent = e.target.value;
  saveAutoState();
});
document.getElementById('input-event-date').addEventListener('input', (e) => {
  document.getElementById('hud-date').textContent = e.target.value;
  saveAutoState();
});
document.getElementById('input-subtitles').addEventListener('input', (e) => {
  document.getElementById('hud-subtitles').textContent = e.target.value;
  saveAutoState();
});
document.getElementById('input-watermark').addEventListener('input', (e) => {
  document.getElementById('hud-watermark').textContent = e.target.value;
  saveAutoState();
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
  if (state.cameraKeyframes.length >= 2) {
    applyCameraKeyframes(state.currentMinute);
  }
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
    cameraKeyframes: state.cameraKeyframes,
    showOblasts: state.showOblasts,
    cityDisplayMode: state.cityDisplayMode,
    selectedCities: state.selectedCities,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `osint-scenario-${new Date().toISOString().slice(0, 10)}.json`;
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
      if (Array.isArray(data.cameraKeyframes)) state.cameraKeyframes = data.cameraKeyframes;
      if (typeof data.showOblasts === 'boolean') state.showOblasts = data.showOblasts;
      if (['all', 'selected', 'none'].includes(data.cityDisplayMode)) {
        state.cityDisplayMode = data.cityDisplayMode;
      }
      if (Array.isArray(data.selectedCities)) state.selectedCities = data.selectedCities;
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
      renderCameraKeyframes();
      syncMapLayers();
      renderCityChips();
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
  if (e.key.toLowerCase() === 'k') {
    e.preventDefault();
    addCameraKeyframe();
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

loadAutoState();
rebuildLists();
renderCameraKeyframes();
syncMapLayers();
renderCityChips();
selectObject(state.objects[1]?.id || null);
renderFrame();
