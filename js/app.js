/**
 * app.js — Повноцінне ядро OSINT Map Studio.
 * Включає:
 * - Систему створення нових проєктів («+ Новий проєкт») з налаштуванням startTimeSeconds та слова-вступу;
 * - Дебаунс-автозбереження останньої сесії в localStorage ('osint_studio_autosave_v1');
 * - Локальні слоти чернеток («📁 Проєкти» — до 5 слотів у 'osint_studio_slots_v1');
 * - Редагування вузлів (Drag & Drop), Snapping, дублювання хвиль (Ctrl+D),
 *   пресети «Старт з...», 2D/3D режим, кейфрейми камери (K), експорт відео (MediaRecorder),
 *   та панель керування шарами «ШАРИ КАРТИ» (межі областей, 25 міст, авто-фільтр цілей).
 */

import { MapEngine, SNAP_POINTS, UKRAINE_CITIES } from './mapEngine.js';
import { SimulationRenderer, OBJECT_STYLES } from './renderer.js';

const AUTOSAVE_KEY = 'osint_studio_autosave_v1';
const SLOTS_KEY = 'osint_studio_slots_v1';
const MAX_DRAFT_SLOTS = 5;
const TIMELINE_DURATION_MIN = 43; // Тривалість шкали таймлайну за замовчуванням (хв)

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

function createDemoObjects(baseStartMin) {
  return [
    {
      id: 'demo_tu22',
      type: 'tu22m3',
      label: 'Ту-22М3 х3',
      count: 1,
      startTime: baseStartMin,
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
      startTime: baseStartMin + 5,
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
      startTime: baseStartMin + 11,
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
      startTime: baseStartMin + 17,
      duration: 9,
      waypoints: [
        [33.55, 45.35],
        [31.8, 48.0],
        [30.5234, 50.4501],
      ],
    },
  ];
}

function getTodayUkrainianDate() {
  try {
    return new Intl.DateTimeFormat('uk-UA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(new Date())
      .replace(/\s*р\.?$/, '');
  } catch {
    return '27 грудня 2026';
  }
}

function timeStringToSeconds(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return 0;
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  return ((h % 24) * 3600) + ((m % 60) * 60);
}

function formatClockFromSeconds(totalSeconds) {
  const norm = ((Math.floor(totalSeconds) % 86400) + 86400) % 86400;
  const hh = String(Math.floor(norm / 3600)).padStart(2, '0');
  const mm = String(Math.floor((norm % 3600) / 60)).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatClockHHMMSSFromSeconds(totalSeconds) {
  const norm = ((Math.floor(totalSeconds) % 86400) + 86400) % 86400;
  const hh = String(Math.floor(norm / 3600)).padStart(2, '0');
  const mm = String(Math.floor((norm % 3600) / 60)).padStart(2, '0');
  const ss = String(norm % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

// Стан проєкту (єдине джерело правди для автозбереження, слотів та JSON)
const projectState = {
  hud: {
    title: 'Комбінований удар по Україні',
    date: '22–23 грудня 2026',
    subtitles: '22:47. Зафіксовано виліт Ту-22М3 та підготовку ракетних пусків по Києву.',
    watermark: 'ТРУХА ⚡ OSINT',
    startTimeSeconds: 22 * 3600 + 47 * 60, // 22:47 (82020 сек)
    useIntroWord: false,
    introWord: 'Вночі',
    introWordMinutes: 3,
  },
  objects: createDemoObjects(0), // startTime у відносних хвилинах від старту [0..TIMELINE_DURATION_MIN]
  cameraKeyframes: [],
  layers: {
    showOblasts: true,
    cityDisplayMode: 'all', // 'all' | 'selected' | 'none'
    selectedCities: ['Київ'],
  },
  camera: {
    center: [31.8, 49.0],
    zoom: 5.1,
    pitch: 0,
    bearing: 0,
  },
};

const state = {
  aspect: '16:9',
  previewMode: false,
  isPlaying: false,
  currentTimeMin: 0, // відносний час симуляції у хвилинах [0..TIMELINE_DURATION_MIN]
  speed: 2,
  selectedId: null,
  drawingType: null,
  drawingPoints: [],
  snappingEnabled: true,
  hoveredNodeIdx: -1,
  draggingNodeIdx: -1,
  snapTarget: null,
  dupOffsetMin: 10,
  isExporting: false,
  isDirty: false,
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
const autosaveStatusEl = document.getElementById('autosave-status');
const toastEl = document.getElementById('studio-toast');

// Елементи панелі шарів карти
const toggleOblastsEl = document.getElementById('toggle-oblasts-layer');
const cityModeBtns = document.querySelectorAll('#city-mode-control .seg-btn');
const cityChipsGrid = document.getElementById('city-chips-grid');
const citySearchInput = document.getElementById('input-city-search');

// Модальні вікна
const modalNewProject = document.getElementById('modal-new-project');
const modalProjects = document.getElementById('modal-projects');
const dirtyBanner = document.getElementById('new-proj-dirty-banner');
const draftSlotsList = document.getElementById('draft-slots-list');

const mapEngine = new MapEngine('map');
mapEngine.init();
const renderer = new SimulationRenderer('sim-canvas', mapEngine);

let toastTimer = null;
function showToast(msg, isError = false) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

function getHudClockText(relativeMin = state.currentTimeMin) {
  const { startTimeSeconds, useIntroWord, introWord, introWordMinutes } = projectState.hud;
  if (useIntroWord && introWord?.trim() && relativeMin < Math.max(0.5, Number(introWordMinutes) || 3)) {
    return introWord.trim();
  }
  return formatClockFromSeconds(startTimeSeconds + relativeMin * 60);
}

function getObjectTimeLabel(relativeMin) {
  return formatClockFromSeconds(projectState.hud.startTimeSeconds + relativeMin * 60);
}

function syncHudInputsFromState() {
  const titleEl = document.getElementById('input-event-title');
  const dateEl = document.getElementById('input-event-date');
  const subEl = document.getElementById('input-subtitles');
  const wmEl = document.getElementById('input-watermark');

  if (titleEl) titleEl.value = projectState.hud.title || '';
  if (dateEl) dateEl.value = projectState.hud.date || '';
  if (subEl) subEl.value = projectState.hud.subtitles || '';
  if (wmEl) wmEl.value = projectState.hud.watermark || '';

  document.getElementById('hud-title').textContent = projectState.hud.title || '';
  document.getElementById('hud-date').textContent = projectState.hud.date || '';
  document.getElementById('hud-subtitles').textContent = projectState.hud.subtitles || '';
  document.getElementById('hud-watermark').textContent = projectState.hud.watermark || '';
}

function serializeProjectPayload() {
  projectState.camera = mapEngine.getCameraState();
  return {
    version: '2.0',
    hud: structuredClone(projectState.hud),
    // Плоскі поля для зворотної сумісності зі старими JSON-файлами
    title: projectState.hud.title,
    date: projectState.hud.date,
    subtitles: projectState.hud.subtitles,
    watermark: projectState.hud.watermark,
    objects: structuredClone(projectState.objects),
    cameraKeyframes: structuredClone(projectState.cameraKeyframes),
    layers: structuredClone(projectState.layers),
    showOblasts: projectState.layers.showOblasts,
    cityDisplayMode: projectState.layers.cityDisplayMode,
    selectedCities: projectState.layers.selectedCities.slice(),
    camera: structuredClone(projectState.camera),
  };
}

function applyProjectData(data, { resetTime = true, fitCamera = false } = {}) {
  if (!data || typeof data !== 'object') return;

  // Підтримка як нового формату (data.hud), так і старого (.json без startTimeSeconds)
  const hudSrc = data.hud || {};
  projectState.hud = {
    title: hudSrc.title ?? data.title ?? 'Комбінований удар по Україні',
    date: hudSrc.date ?? data.date ?? getTodayUkrainianDate(),
    subtitles: hudSrc.subtitles ?? data.subtitles ?? '',
    watermark: hudSrc.watermark ?? data.watermark ?? 'ТРУХА ⚡ OSINT',
    startTimeSeconds: Number.isFinite(Number(hudSrc.startTimeSeconds))
      ? Number(hudSrc.startTimeSeconds)
      : Number.isFinite(Number(data.startTimeSeconds))
        ? Number(data.startTimeSeconds)
        : 0, // старі файли без startTimeSeconds -> 00:00
    useIntroWord: Boolean(hudSrc.useIntroWord),
    introWord: typeof hudSrc.introWord === 'string' ? hudSrc.introWord : 'Вночі',
    introWordMinutes: Number(hudSrc.introWordMinutes) || 3,
  };

  projectState.objects = Array.isArray(data.objects) ? structuredClone(data.objects) : [];
  projectState.cameraKeyframes = Array.isArray(data.cameraKeyframes)
    ? structuredClone(data.cameraKeyframes)
    : [];

  const layerSrc = data.layers || {};
  projectState.layers = {
    showOblasts: typeof layerSrc.showOblasts === 'boolean'
      ? layerSrc.showOblasts
      : typeof data.showOblasts === 'boolean'
        ? data.showOblasts
        : true,
    cityDisplayMode: ['all', 'selected', 'none'].includes(layerSrc.cityDisplayMode || data.cityDisplayMode)
      ? (layerSrc.cityDisplayMode || data.cityDisplayMode)
      : 'all',
    selectedCities: Array.isArray(layerSrc.selectedCities)
      ? layerSrc.selectedCities.slice()
      : Array.isArray(data.selectedCities)
        ? data.selectedCities.slice()
        : ['Київ'],
  };

  if (resetTime) {
    state.currentTimeMin = 0;
    state.isPlaying = false;
    btnPlay.textContent = '▶';
  }

  state.selectedId = null;
  syncHudInputsFromState();
  syncMapLayers();
  renderCityChips();
  rebuildLists();
  renderCameraKeyframes();
  selectObject(null);

  if (data.camera && mapEngine.map) {
    mapEngine.map.jumpTo({
      center: data.camera.center || [31.4, 48.5],
      zoom: data.camera.zoom ?? 5.5,
      pitch: data.camera.pitch ?? 0,
      bearing: data.camera.bearing ?? 0,
    });
  } else if (fitCamera && mapEngine.map) {
    mapEngine.map.flyTo({ center: [31.4, 48.5], zoom: 5.5, pitch: 0, bearing: 0, duration: 700 });
  }

  renderFrame();
}

// Автозбереження з debounce 400ms
let autoSaveTimer = null;
function markDirty() {
  state.isDirty = true;
  if (autosaveStatusEl) {
    autosaveStatusEl.textContent = '● Збереження...';
    autosaveStatusEl.classList.add('saving');
    autosaveStatusEl.classList.remove('dirty');
  }
  autoSaveProject();
}

function autoSaveProject() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    try {
      const payload = serializeProjectPayload();
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      if (autosaveStatusEl) {
        autosaveStatusEl.textContent = '● Збережено в браузері';
        autosaveStatusEl.classList.remove('saving', 'dirty');
      }
    } catch (err) {
      if (autosaveStatusEl) {
        autosaveStatusEl.textContent = '⚠ Помилка автозбереження';
        autosaveStatusEl.classList.add('dirty');
      }
      if (err?.name === 'QuotaExceededError') {
        showToast('Пам’ять браузера переповнена. Завантажте проєкт у .json.', true);
      }
    }
  }, 400);
}

function loadAutoSaveIfExists() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !Array.isArray(data.objects)) return false;
    applyProjectData(data, { resetTime: true });
    state.isDirty = false;
    if (autosaveStatusEl) {
      autosaveStatusEl.textContent = '● Збережено в браузері';
    }
    return true;
  } catch (err) {
    console.warn('Не вдалося відновити автозбереження:', err);
    return false;
  }
}

// Експорт / Імпорт JSON
function exportCurrentProjectJson() {
  const payload = serializeProjectPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `osint-scenario-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  state.isDirty = false;
  showToast('Проєкт експортовано у .json');
}

// Локальні слоти чернеток («Проєкти» — до 5 слотів)
function readDraftSlots() {
  try {
    const raw = localStorage.getItem(SLOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDraftSlots(slots) {
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
    return true;
  } catch (err) {
    if (err?.name === 'QuotaExceededError') {
      showToast('Сховище браузера переповнене! Завантажте проєкт у файл .json.', true);
    } else {
      showToast('Помилка збереження чернетки.', true);
    }
    return false;
  }
}

function renderDraftSlots() {
  if (!draftSlotsList) return;
  const slots = readDraftSlots();
  if (slots.length === 0) {
    draftSlotsList.innerHTML = '<div class="slot-empty">Немає збережених чернеток. Натисніть кнопку вище, щоб зберегти поточну сцену.</div>';
    return;
  }

  draftSlotsList.innerHTML = slots
    .map((slot) => {
      const savedTime = new Date(slot.savedAt).toLocaleString('uk-UA', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
      const count = Array.isArray(slot.data?.objects) ? slot.data.objects.length : 0;
      const title = slot.data?.hud?.title || slot.data?.title || 'Без назви';
      const date = slot.data?.hud?.date || slot.data?.date || '';
      return `
        <div class="draft-slot-card">
          <div class="draft-slot-info">
            <div class="draft-slot-title">${title}</div>
            <div class="draft-slot-meta">${date} · ${count} цілей · ${savedTime}</div>
          </div>
          <div class="draft-slot-actions">
            <button type="button" class="header-btn primary" data-open-slot="${slot.id}">Відкрити</button>
            <button type="button" class="header-btn danger" data-delete-slot="${slot.id}" title="Видалити чернетку">🗑</button>
          </div>
        </div>
      `;
    })
    .join('');

  draftSlotsList.querySelectorAll('[data-open-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = readDraftSlots().find((s) => s.id === btn.dataset.openSlot);
      if (!found) return;
      applyProjectData(found.data, { resetTime: true });
      state.isDirty = false;
      autoSaveProject();
      closeModal(modalProjects);
      showToast(`Відкрито чернетку: ${found.data?.hud?.title || 'Проєкт'}`);
    });
  });

  draftSlotsList.querySelectorAll('[data-delete-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = readDraftSlots().filter((s) => s.id !== btn.dataset.deleteSlot);
      writeDraftSlots(updated);
      renderDraftSlots();
    });
  });
}

function saveCurrentToDraftSlot() {
  const slots = readDraftSlots();
  if (slots.length >= MAX_DRAFT_SLOTS) {
    const oldest = slots[slots.length - 1];
    const ok = confirm(
      `Досягнуто ліміту (${MAX_DRAFT_SLOTS} чернеток). Перезаписати найстарішу: «${oldest?.data?.hud?.title || 'Без назви'}»?`
    );
    if (!ok) return;
    slots.pop();
  }

  const newSlot = {
    id: `slot_${Date.now()}`,
    savedAt: Date.now(),
    data: serializeProjectPayload(),
  };
  slots.unshift(newSlot);
  if (writeDraftSlots(slots)) {
    state.isDirty = false;
    renderDraftSlots();
    showToast('Поточну сцену збережено в локальну чернетку');
  }
}

// Керування модальними вікнами
function openModal(modalEl) {
  modalEl?.classList.add('open');
}

function closeModal(modalEl) {
  modalEl?.classList.remove('open');
}

function openNewProjectModal() {
  if (dirtyBanner) {
    dirtyBanner.style.display = state.isDirty ? 'flex' : 'none';
  }
  const npTitle = document.getElementById('np-event-title');
  const npDate = document.getElementById('np-event-date');
  const npTime = document.getElementById('np-start-time');
  const npUseWord = document.getElementById('np-use-intro-word');
  const npWordRow = document.getElementById('np-intro-word-row');

  if (npTitle) npTitle.value = '';
  if (npDate) npDate.value = getTodayUkrainianDate();
  if (npTime) npTime.value = '02:00';
  if (npUseWord) npUseWord.checked = false;
  if (npWordRow) npWordRow.style.display = 'none';

  openModal(modalNewProject);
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

function syncMapLayers() {
  if (toggleOblastsEl) toggleOblastsEl.checked = projectState.layers.showOblasts;
  cityModeBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === projectState.layers.cityDisplayMode);
  });
  mapEngine.applyLayerSettings(projectState.layers);
}

function renderCityChips() {
  if (!cityChipsGrid) return;
  const q = state.citySearchQuery.trim().toLowerCase();
  const filtered = UKRAINE_CITIES.filter((c) => c.name.toLowerCase().includes(q));

  cityChipsGrid.innerHTML = filtered
    .map((c) => {
      const isActive = projectState.layers.selectedCities.includes(c.name);
      return `<button type="button" class="city-chip ${isActive ? 'active' : ''}" data-city="${c.name}">${c.name}</button>`;
    })
    .join('');

  cityChipsGrid.querySelectorAll('.city-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const name = chip.dataset.city;
      const list = projectState.layers.selectedCities;
      if (list.includes(name)) {
        projectState.layers.selectedCities = list.filter((n) => n !== name);
      } else {
        list.push(name);
      }
      if (projectState.layers.cityDisplayMode !== 'selected') {
        projectState.layers.cityDisplayMode = 'selected';
      }
      syncMapLayers();
      renderCityChips();
      markDirty();
    });
  });
}

function autoSelectTargetCities() {
  const matched = new Set();
  projectState.objects.forEach((obj) => {
    if (!obj.waypoints || obj.waypoints.length === 0) return;
    const endPt = obj.waypoints[obj.waypoints.length - 1];
    UKRAINE_CITIES.forEach((city) => {
      if (haversineKm(endPt, city.coords) <= 45) {
        matched.add(city.name);
      }
    });
  });
  projectState.layers.selectedCities = Array.from(matched);
  projectState.layers.cityDisplayMode = 'selected';
  syncMapLayers();
  renderCityChips();
  markDirty();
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

function applyCameraKeyframes(relMin) {
  const kfs = projectState.cameraKeyframes;
  if (!mapEngine.map || kfs.length < 2) return;
  const sorted = kfs.slice().sort((a, b) => a.time - b.time);

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];

  if (relMin <= prev.time) {
    mapEngine.map.jumpTo({ center: prev.center, zoom: prev.zoom, pitch: prev.pitch, bearing: prev.bearing });
    return;
  }
  if (relMin >= next.time) {
    mapEngine.map.jumpTo({ center: next.center, zoom: next.zoom, pitch: next.pitch, bearing: next.bearing });
    return;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    if (relMin >= sorted[i].time && relMin <= sorted[i + 1].time) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.time - prev.time);
  const t = smoothstep((relMin - prev.time) / span);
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
  cameraTrackLane.innerHTML = projectState.cameraKeyframes
    .map((kf) => {
      const leftPct = Math.max(0, Math.min(100, (kf.time / TIMELINE_DURATION_MIN) * 100));
      return `<div class="kf-marker" data-id="${kf.id}" style="left:${leftPct}%;" title="${getObjectTimeLabel(kf.time)} · zoom ${kf.zoom} · pitch ${kf.pitch}°"></div>`;
    })
    .join('');

  cameraTrackLane.querySelectorAll('.kf-marker').forEach((el) => {
    const id = el.dataset.id;
    const kf = projectState.cameraKeyframes.find((k) => k.id === id);
    if (!kf) return;

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      state.currentTimeMin = kf.time;
      mapEngine.map?.jumpTo({ center: kf.center, zoom: kf.zoom, pitch: kf.pitch, bearing: kf.bearing });
      renderFrame();
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      projectState.cameraKeyframes = projectState.cameraKeyframes.filter((k) => k.id !== id);
      markDirty();
      renderCameraKeyframes();
    });

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const laneRect = cameraTrackLane.getBoundingClientRect();
      const onMove = (ev) => {
        const ratio = Math.max(0, Math.min(1, (ev.clientX - laneRect.left) / laneRect.width));
        kf.time = ratio * TIMELINE_DURATION_MIN;
        el.style.left = `${ratio * 100}%`;
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        markDirty();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });
}

function addCameraKeyframe() {
  const cam = mapEngine.getCameraState();
  projectState.cameraKeyframes.push({
    id: `kf_${Date.now()}`,
    time: Number(state.currentTimeMin.toFixed(2)),
    center: cam.center,
    zoom: cam.zoom,
    pitch: cam.pitch,
    bearing: cam.bearing,
    easing: 'easeInOut',
  });
  markDirty();
  renderCameraKeyframes();
}

function renderFrame() {
  hudClock.textContent = getHudClockText(state.currentTimeMin);
  timeReadout.textContent = formatClockHHMMSSFromSeconds(
    projectState.hud.startTimeSeconds + state.currentTimeMin * 60
  );
  scrubber.value = state.currentTimeMin;

  const { activeTypes, activeLogs } = renderer.render(
    projectState.objects,
    state.currentTimeMin,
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
    state.currentTimeMin += dt * state.speed;
    if (projectState.cameraKeyframes.length >= 2) {
      applyCameraKeyframes(state.currentTimeMin);
    }
    if (state.currentTimeMin >= TIMELINE_DURATION_MIN) {
      state.currentTimeMin = TIMELINE_DURATION_MIN;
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
  sceneCountEl.textContent = projectState.objects.length;

  sceneListEl.innerHTML = projectState.objects
    .map((obj) => {
      const st = OBJECT_STYLES[obj.type] || OBJECT_STYLES.kh101;
      const sel = obj.id === state.selectedId ? 'selected' : '';
      return `
        <div class="scene-item ${sel}" data-id="${obj.id}">
          <div class="scene-item-left">
            <span class="scene-item-dot" style="background:${st.color}; box-shadow:0 0 6px ${st.glow};"></span>
            <span class="scene-item-title">${obj.label}</span>
          </div>
          <span class="scene-item-meta">${getObjectTimeLabel(obj.startTime)} · x${obj.count}</span>
        </div>`;
    })
    .join('');

  sceneListEl.querySelectorAll('.scene-item').forEach((el) => {
    el.addEventListener('click', () => selectObject(el.dataset.id));
  });

  timelineTracksEl.innerHTML = projectState.objects
    .map((obj) => {
      const st = OBJECT_STYLES[obj.type] || OBJECT_STYLES.kh101;
      const leftPct = Math.max(0, (obj.startTime / TIMELINE_DURATION_MIN) * 100);
      const widthPct = Math.max(4, (obj.duration / TIMELINE_DURATION_MIN) * 100);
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
  const obj = projectState.objects.find((o) => o.id === state.selectedId);
  if (!obj) return;
  const copy = structuredClone(obj);
  copy.id = `obj_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  copy.startTime = Math.min(TIMELINE_DURATION_MIN - 2, obj.startTime + offsetMin);
  copy.label = obj.label.includes('Хвиля') ? `${obj.label} +` : `${obj.label} (Хвиля 2)`;
  if (offsetMin === 0) {
    copy.waypoints = copy.waypoints.map((pt) => [pt[0] + 0.03, pt[1] + 0.03]);
  }
  projectState.objects.push(copy);
  markDirty();
  selectObject(copy.id);
  renderFrame();
}

function selectObject(id) {
  state.selectedId = id;
  state.hoveredNodeIdx = -1;
  rebuildLists();
  const obj = projectState.objects.find((o) => o.id === id);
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
      <label>Час старту (${getObjectTimeLabel(obj.startTime)})</label>
      <input type="range" id="obj-start" class="timeline-scrubber" min="0" max="${TIMELINE_DURATION_MIN - 1}" value="${obj.startTime}" />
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
    markDirty();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('obj-count').addEventListener('input', (e) => {
    obj.count = Math.max(1, Math.min(20, Number(e.target.value) || 1));
    markDirty();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('obj-duration').addEventListener('input', (e) => {
    obj.duration = Math.max(1, Number(e.target.value) || 1);
    markDirty();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('obj-start').addEventListener('input', (e) => {
    obj.startTime = Number(e.target.value);
    markDirty();
    rebuildLists();
    renderFrame();
  });
  document.getElementById('btn-apply-preset').addEventListener('click', () => {
    const pId = document.getElementById('obj-launch-preset').value;
    const preset = LAUNCH_PRESETS.find((p) => p.id === pId);
    if (!preset) return;
    obj.waypoints[0] = preset.coords.slice();
    mapEngine.map?.easeTo({ center: preset.coords, duration: 500 });
    markDirty();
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
    projectState.objects = projectState.objects.filter((o) => o.id !== obj.id);
    state.selectedId = null;
    markDirty();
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
    startTime: Math.round(state.currentTimeMin),
    duration: st.category === 'aircraft' ? 20 : 10,
    waypoints: state.drawingPoints.slice(),
  };
  projectState.objects.push(newObj);
  markDirty();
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
  const clock = getHudClockText(state.currentTimeMin);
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
  state.currentTimeMin = 0;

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

    if (projectState.cameraKeyframes.length >= 2) {
      applyCameraKeyframes(state.currentTimeMin);
    }

    const res = renderer.render(projectState.objects, state.currentTimeMin, [], null, {});
    hudClock.textContent = getHudClockText(state.currentTimeMin);
    timeReadout.textContent = formatClockHHMMSSFromSeconds(
      projectState.hud.startTimeSeconds + state.currentTimeMin * 60
    );
    scrubber.value = state.currentTimeMin;

    eCtx.clearRect(0, 0, w, h);
    eCtx.fillStyle = '#0B0D10';
    eCtx.fillRect(0, 0, w, h);
    const mapCanvas = mapEngine.map?.getCanvas();
    if (mapCanvas) eCtx.drawImage(mapCanvas, 0, 0, w, h);
    eCtx.drawImage(renderer.canvas, 0, 0, w, h);
    drawHudToCanvas(eCtx, w, h, res.activeTypes, res.activeLogs);

    const pct = Math.min(100, Math.round((state.currentTimeMin / TIMELINE_DURATION_MIN) * 100));
    if (exportStatusText) exportStatusText.textContent = `Рендер відео: ${pct}%...`;
    if (exportProgressFill) exportProgressFill.style.width = `${pct}%`;

    state.currentTimeMin += (1 / 60) * state.speed;
    if (state.currentTimeMin >= TIMELINE_DURATION_MIN) {
      state.isExporting = false;
      recorder.stop();
      return;
    }
    requestAnimationFrame(exportLoop);
  };

  recorder.onstop = () => {
    exportOverlay?.classList.remove('active');
    if (chunks.length > 0 && state.currentTimeMin >= TIMELINE_DURATION_MIN - 0.1) {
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
      const obj = projectState.objects.find((o) => o.id === state.selectedId);
      if (obj) {
        const coords = snap ? snap.coords.slice() : [e.lngLat.lng, e.lngLat.lat];
        obj.waypoints[state.draggingNodeIdx] = coords;
        renderFrame();
      }
      return;
    }

    if (!state.drawingType && state.selectedId) {
      const obj = projectState.objects.find((o) => o.id === state.selectedId);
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
    const obj = projectState.objects.find((o) => o.id === state.selectedId);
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
      markDirty();
      renderFrame();
    }
  });

  map.on('contextmenu', (e) => {
    if (state.drawingType || !state.selectedId) return;
    const obj = projectState.objects.find((o) => o.id === state.selectedId);
    const idx = renderer.hitTestNode(obj, e.point.x, e.point.y, 10);
    if (idx !== -1 && obj.waypoints.length > 2) {
      e.preventDefault();
      obj.waypoints.splice(idx, 1);
      state.hoveredNodeIdx = -1;
      markDirty();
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
      const obj = projectState.objects.find((o) => o.id === state.selectedId);
      if (obj && renderer.hitTestNode(obj, e.point.x, e.point.y, 10) === -1) {
        const segIdx = renderer.hitTestSegment(obj, e.point.x, e.point.y, 8);
        if (segIdx !== -1) {
          obj.waypoints.splice(segIdx + 1, 0, [e.lngLat.lng, e.lngLat.lat]);
          markDirty();
          renderFrame();
          return;
        }
      }
    }

    const hitObj = renderer.hitTestObject(projectState.objects, e.point.x, e.point.y, 10);
    if (hitObj) selectObject(hitObj.id);
  });

  map.on('dblclick', (e) => {
    if (!state.drawingType) return;
    e.preventDefault();
    finishDrawing();
  });

  map.on('moveend', () => {
    autoSaveProject();
  });
}, 250);

// Обробники модальних вікон («+ Новий проєкт» та «📁 Проєкти»)
document.getElementById('btn-new-project')?.addEventListener('click', openNewProjectModal);
document.getElementById('btn-dirty-export-json')?.addEventListener('click', exportCurrentProjectJson);

document.getElementById('np-use-intro-word')?.addEventListener('change', (e) => {
  const row = document.getElementById('np-intro-word-row');
  if (row) row.style.display = e.target.checked ? 'grid' : 'none';
});

document.querySelectorAll('.preset-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.preset-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    const radio = card.querySelector('input[type="radio"]');
    if (radio) radio.checked = true;
  });
});

document.getElementById('btn-confirm-new-project')?.addEventListener('click', () => {
  const titleVal = document.getElementById('np-event-title')?.value.trim() || 'Нова операція';
  const dateVal = document.getElementById('np-event-date')?.value.trim() || getTodayUkrainianDate();
  const timeVal = document.getElementById('np-start-time')?.value || '02:00';
  const useIntroWord = Boolean(document.getElementById('np-use-intro-word')?.checked);
  const introWord = document.getElementById('np-intro-word')?.value.trim() || 'Вночі';
  const introWordMinutes = Math.max(1, Number(document.getElementById('np-intro-minutes')?.value) || 3);
  const preset = document.querySelector('input[name="np-preset"]:checked')?.value || 'empty';

  const startSec = timeStringToSeconds(timeVal);
  const newObjects = preset === 'demo' ? createDemoObjects(0) : [];

  applyProjectData(
    {
      hud: {
        title: titleVal,
        date: dateVal,
        subtitles: preset === 'demo'
          ? `${timeVal}. Зафіксовано виліт Ту-22М3 та підготовку ракетних пусків.`
          : '',
        watermark: projectState.hud.watermark || 'ТРУХА ⚡ OSINT',
        startTimeSeconds: startSec,
        useIntroWord,
        introWord,
        introWordMinutes,
      },
      objects: newObjects,
      cameraKeyframes: [],
      layers: structuredClone(projectState.layers),
      camera: { center: [31.4, 48.5], zoom: 5.5, pitch: 0, bearing: 0 },
    },
    { resetTime: true, fitCamera: true }
  );

  state.isDirty = false;
  autoSaveProject();
  closeModal(modalNewProject);
  showToast(preset === 'demo' ? 'Завантажено демо-сценарій' : 'Створено чистий проєкт');
});

document.getElementById('btn-open-projects')?.addEventListener('click', () => {
  renderDraftSlots();
  openModal(modalProjects);
});

document.getElementById('btn-save-draft-slot')?.addEventListener('click', saveCurrentToDraftSlot);

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.closeModal;
    closeModal(document.getElementById(id));
  });
});

[modalNewProject, modalProjects].forEach((backdrop) => {
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

// Обробники панелі «Шари карти»
toggleOblastsEl?.addEventListener('change', (e) => {
  projectState.layers.showOblasts = e.target.checked;
  syncMapLayers();
  markDirty();
});

cityModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    projectState.layers.cityDisplayMode = btn.dataset.mode;
    syncMapLayers();
    markDirty();
  });
});

document.getElementById('btn-auto-target-cities')?.addEventListener('click', autoSelectTargetCities);

citySearchInput?.addEventListener('input', (e) => {
  state.citySearchQuery = e.target.value;
  renderCityChips();
});

document.getElementById('btn-cities-select-all')?.addEventListener('click', () => {
  projectState.layers.selectedCities = UKRAINE_CITIES.map((c) => c.name);
  projectState.layers.cityDisplayMode = 'selected';
  syncMapLayers();
  renderCityChips();
  markDirty();
});

document.getElementById('btn-cities-clear')?.addEventListener('click', () => {
  projectState.layers.selectedCities = [];
  projectState.layers.cityDisplayMode = 'selected';
  syncMapLayers();
  renderCityChips();
  markDirty();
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
  projectState.hud.title = e.target.value;
  document.getElementById('hud-title').textContent = e.target.value;
  markDirty();
});
document.getElementById('input-event-date').addEventListener('input', (e) => {
  projectState.hud.date = e.target.value;
  document.getElementById('hud-date').textContent = e.target.value;
  markDirty();
});
document.getElementById('input-subtitles').addEventListener('input', (e) => {
  projectState.hud.subtitles = e.target.value;
  document.getElementById('hud-subtitles').textContent = e.target.value;
  markDirty();
});
document.getElementById('input-watermark').addEventListener('input', (e) => {
  projectState.hud.watermark = e.target.value;
  document.getElementById('hud-watermark').textContent = e.target.value;
  markDirty();
});

btnPlay.addEventListener('click', () => {
  if (state.currentTimeMin >= TIMELINE_DURATION_MIN) state.currentTimeMin = 0;
  state.isPlaying = !state.isPlaying;
  btnPlay.textContent = state.isPlaying ? '⏸' : '▶';
});
document.getElementById('btn-reset-time').addEventListener('click', () => {
  state.isPlaying = false;
  btnPlay.textContent = '▶';
  state.currentTimeMin = 0;
  renderFrame();
});
scrubber.addEventListener('input', (e) => {
  state.currentTimeMin = Number(e.target.value);
  if (projectState.cameraKeyframes.length >= 2) {
    applyCameraKeyframes(state.currentTimeMin);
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

document.getElementById('btn-export-json').addEventListener('click', exportCurrentProjectJson);

const fileInput = document.getElementById('input-json-file');
document.getElementById('btn-import-json').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      applyProjectData(data, { resetTime: true });
      state.isDirty = false;
      autoSaveProject();
      showToast('Проєкт імпортовано з .json');
    } catch (err) {
      alert('Помилка читання JSON: ' + err.message);
    }
  };
  reader.readAsText(file);
  fileInput.value = '';
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (modalNewProject?.classList.contains('open')) {
      closeModal(modalNewProject);
      return;
    }
    if (modalProjects?.classList.contains('open')) {
      closeModal(modalProjects);
      return;
    }
    if (state.drawingType) {
      cancelDrawing();
      return;
    }
    if (state.previewMode) {
      setPreview(false);
      return;
    }
  }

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
  }
});

// Ініціалізація при старті (відновлення з localStorage або завантаження демо-сценарію)
document.addEventListener('DOMContentLoaded', () => {
  const restored = loadAutoSaveIfExists();
  if (!restored) {
    syncHudInputsFromState();
    syncMapLayers();
    renderCityChips();
    rebuildLists();
    renderCameraKeyframes();
    selectObject(projectState.objects[1]?.id || null);
    renderFrame();
  }
});
