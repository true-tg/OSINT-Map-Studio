/**
 * app.js — Головний контролер OSINT Map Studio (Фаза 4: Проєкти, Експорт відео, Звук)
 */

import { MapEngine } from './mapEngine.js';
import { HudManager } from './hudManager.js';
import { TimelineEngine } from './timelineEngine.js';
import { SimulationRenderer } from './renderer.js';
import { DEMO_SCENARIO } from './demoScenario.js';
import { StorageManager, QUICK_SPAWN_PRESETS } from './storageManager.js';
import { AudioEngine } from './audioEngine.js';
import { VideoExporter } from './videoExporter.js';

const storage = new StorageManager();
const audioEngine = new AudioEngine();

// Відновлення автозбереженого проєкту або завантаження DEMO_SCENARIO
const saved = storage.loadAutoSave();
let currentScenario = saved?.scenario ? saved.scenario : structuredClone(DEMO_SCENARIO);

const state = {
  aspect: saved?.aspect || '16:9',
  previewMode: false,
  selectedObjectId: null,
};

const studioApp = document.getElementById('studio-app');
const viewport = document.getElementById('studio-viewport');
const stage = document.getElementById('stage-container');
const btnPlayPause = document.getElementById('btn-play-pause');
const btnResetTime = document.getElementById('btn-reset-time');
const scrubber = document.getElementById('timeline-scrubber');

// Ініціалізація модулів
const mapEngine = new MapEngine('map');
mapEngine.init();

const hud = new HudManager();
hud.bindInspectorControls();

const renderer = new SimulationRenderer('simulation-canvas', mapEngine);
renderer.loadScenario(currentScenario);

const exporter = new VideoExporter({ mapEngine, renderer, audioEngine });

// Хелпер для збору метаданих проєкту
function getProjectPayload() {
  return {
    aspect: state.aspect,
    meta: {
      projectName: document.getElementById('project-title-input')?.value || '',
      title: document.getElementById('input-event-title')?.value || '',
      date: document.getElementById('input-event-date')?.value || '',
      watermark: document.getElementById('input-watermark')?.value || '',
    },
    scenario: currentScenario,
  };
}

function recordHistoryAndAutoSave() {
  const payload = getProjectPayload();
  storage.pushHistory(payload);
  storage.autoSave(payload);
}

// Заповнення панелі пресетів (Quick Spawn)
const presetList = document.getElementById('quick-spawn-list');
if (presetList) {
  presetList.innerHTML = QUICK_SPAWN_PRESETS.map(
    (p) => `
    <button type="button" class="preset-btn" data-lng="${p.coords[0]}" data-lat="${p.coords[1]}" data-label="${p.label}">
      <span>${p.type === 'base' ? '▣' : '●'} ${p.label}</span>
      <span class="preset-coords">${p.coords[1].toFixed(2)}, ${p.coords[0].toFixed(2)}</span>
    </button>`
  ).join('');

  presetList.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lng = Number(btn.dataset.lng);
      const lat = Number(btn.dataset.lat);
      mapEngine.map?.flyTo({ center: [lng, lat], zoom: 6.2, duration: 700 });
    });
  });
}

// Налаштування таймлайну під поточний сценарій
scrubber.min = currentScenario.startMinute;
scrubber.max = currentScenario.endMinute;
scrubber.value = currentScenario.startMinute;

let _lastTickMinute = currentScenario.startMinute;

function renderFrame(currentMinute) {
  hud.updateClock(currentMinute);
  const { activeTypes, activeAircraft } = renderer.render(currentMinute);
  hud.updateDynamicState(currentMinute, activeTypes, activeAircraft, currentScenario);

  // Звукові тригери пуску / влучання під час руху часу вперед
  if (timeline?.isPlaying && currentMinute > _lastTickMinute) {
    (renderer.compiledMissiles || []).forEach((m) => {
      if (_lastTickMinute < m.startTime && currentMinute >= m.startTime) {
        audioEngine.playLaunchPing();
      }
      if (m.type !== 'shahed' && _lastTickMinute < m.endTime && currentMinute >= m.endTime) {
        audioEngine.playImpactThud();
      }
    });
  }
  _lastTickMinute = currentMinute;
}

const timeline = new TimelineEngine({
  startMinute: currentScenario.startMinute,
  endMinute: currentScenario.endMinute,
  speed: 5,
  onTick: (minute) => {
    scrubber.value = minute;
    renderFrame(minute);
  },
  onStateChange: (isPlaying) => {
    btnPlayPause.textContent = isPlaying ? '⏸' : '▶';
    if (isPlaying) {
      audioEngine.startAmbience();
    } else {
      audioEngine.stopAmbience();
    }
  },
});

mapEngine.onCameraMove(() => {
  renderFrame(timeline.currentMinute);
});

/**
 * Автоматичне масштабування контейнера сцени під розміри Viewport
 */
function resizeStage() {
  const padding = state.previewMode ? 0 : 32;
  const availW = viewport.clientWidth - padding;
  const availH = viewport.clientHeight - padding;
  const targetRatio = state.aspect === '16:9' ? 16 / 9 : 9 / 16;

  let w = availW;
  let h = w / targetRatio;
  if (h > availH) {
    h = availH;
    w = h * targetRatio;
  }

  stage.style.width = `${Math.floor(w)}px`;
  stage.style.height = `${Math.floor(h)}px`;
  stage.classList.toggle('aspect-16-9', state.aspect === '16:9');
  stage.classList.toggle('aspect-9-16', state.aspect === '9:16');

  mapEngine.resize();
  renderer.resize();
  renderFrame(timeline.currentMinute);
}

window.addEventListener('resize', resizeStage);
setTimeout(resizeStage, 80);

// Перемикання пропорцій 16:9 / 9:16
document.querySelectorAll('.aspect-btn').forEach((btn) => {
  btn.classList.toggle('active', btn.dataset.aspect === state.aspect);
  btn.addEventListener('click', () => {
    document.querySelectorAll('.aspect-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.aspect = btn.dataset.aspect;
    resizeStage();
    recordHistoryAndAutoSave();
  });
});

// Режим перегляду без інтерфейсу
function setPreviewMode(enabled) {
  state.previewMode = enabled;
  studioApp.classList.toggle('preview-mode', enabled);
  setTimeout(resizeStage, 30);
}

document.getElementById('btn-preview-mode')?.addEventListener('click', () => setPreviewMode(true));
document.getElementById('btn-exit-preview')?.addEventListener('click', () => setPreviewMode(false));

// Керування звуком
const btnAudioToggle = document.getElementById('btn-audio-toggle');
btnAudioToggle?.addEventListener('click', () => {
  const next = !audioEngine.enabled;
  audioEngine.setEnabled(next);
  btnAudioToggle.textContent = next ? '🔊 Звук' : '🔇 Звук';
  if (next && timeline.isPlaying) {
    audioEngine.startAmbience();
  }
});

const inputAudioFile = document.getElementById('input-audio-file');
document.getElementById('btn-audio-upload')?.addEventListener('click', () => {
  inputAudioFile?.click();
});
inputAudioFile?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const name = await audioEngine.loadCustomTrack(file);
    audioEngine.setEnabled(true);
    btnAudioToggle.textContent = `🔊 ${name.slice(0, 12)}`;
  } catch (err) {
    console.error(err);
  }
});

// Експорт / Імпорт JSON та Новий проєкт
document.getElementById('btn-export-json')?.addEventListener('click', () => {
  storage.exportJson(getProjectPayload());
});

const inputJsonFile = document.getElementById('input-json-file');
document.getElementById('btn-import-json')?.addEventListener('click', () => {
  inputJsonFile?.click();
});
inputJsonFile?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const imported = await storage.importJsonFile(file);
    applyProjectState(imported);
    recordHistoryAndAutoSave();
  } catch (err) {
    alert(err.message);
  }
  inputJsonFile.value = '';
});

document.getElementById('btn-new-project')?.addEventListener('click', () => {
  if (!confirm('Скинути поточний проєкт та очистити автозбереження?')) return;
  storage.clearAutoSave();
  currentScenario = structuredClone(DEMO_SCENARIO);
  renderer.loadScenario(currentScenario);
  timeline.reset();
  renderFrame(timeline.currentMinute);
});

function applyProjectState(data) {
  if (!data) return;
  if (data.aspect) {
    state.aspect = data.aspect;
    document.querySelectorAll('.aspect-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.aspect === state.aspect);
    });
  }
  if (data.meta) {
    if (data.meta.title) document.getElementById('input-event-title').value = data.meta.title;
    if (data.meta.date) document.getElementById('input-event-date').value = data.meta.date;
    if (data.meta.watermark) document.getElementById('input-watermark').value = data.meta.watermark;
    document.getElementById('hud-title').textContent = data.meta.title || '';
    document.getElementById('hud-date').textContent = data.meta.date || '';
    document.getElementById('hud-watermark-text').textContent = data.meta.watermark || '';
  }
  if (data.scenario) {
    currentScenario = data.scenario;
    renderer.loadScenario(currentScenario);
    scrubber.min = currentScenario.startMinute;
    scrubber.max = currentScenario.endMinute;
    timeline.startMinute = currentScenario.startMinute;
    timeline.endMinute = currentScenario.endMinute;
    timeline.seek(currentScenario.startMinute);
  }
  resizeStage();
}

// Автозбереження при редагуванні полів інспектора
['input-event-title', 'input-event-date', 'input-watermark', 'project-title-input'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', () => recordHistoryAndAutoSave());
});

// Модальне вікно експорту відео
const exportModal = document.getElementById('export-modal');
const progressWrap = document.getElementById('export-progress-wrap');
const progressLabel = document.getElementById('export-progress-label');
const progressFill = document.getElementById('export-progress-fill');

document.getElementById('btn-open-export')?.addEventListener('click', () => {
  timeline.pause();
  progressWrap.classList.remove('active');
  exportModal.classList.add('open');
});

const closeExportModal = () => {
  exporter.cancel();
  exportModal.classList.remove('open');
};

document.getElementById('btn-close-export')?.addEventListener('click', closeExportModal);
document.getElementById('btn-cancel-export')?.addEventListener('click', closeExportModal);

document.getElementById('btn-start-export')?.addEventListener('click', async () => {
  const fps = Number(document.getElementById('export-quality')?.value || 30);
  const speed = Number(document.getElementById('export-speed')?.value || 10);
  progressWrap.classList.add('active');

  await exporter.exportVideo({
    aspect: state.aspect,
    fps,
    speed,
    scenario: currentScenario,
    meta: getProjectPayload().meta,
    onProgress: (frame, total) => {
      const pct = total > 0 ? Math.round((frame / total) * 100) : 0;
      progressLabel.textContent = `Рендер кадру ${frame} з ${total} (${pct}%)...`;
      progressFill.style.width = `${pct}%`;
    },
  });

  exportModal.classList.remove('open');
  renderFrame(timeline.currentMinute);
});

// Гарячі клавіші: Space, H, Ctrl+Z / Cmd+Z, Delete/Backspace, ESC
document.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.code === 'Space') {
    e.preventDefault();
    timeline.toggle();
  } else if (e.key === 'Escape' && state.previewMode) {
    setPreviewMode(false);
  } else if (e.key.toLowerCase() === 'h') {
    e.preventDefault();
    setPreviewMode(!state.previewMode);
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    const prev = storage.undo();
    if (prev) applyProjectState(prev);
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedObjectId) {
    e.preventDefault();
    currentScenario.missiles = (currentScenario.missiles || []).filter(
      (m) => m.id !== state.selectedObjectId
    );
    state.selectedObjectId = null;
    renderer.loadScenario(currentScenario);
    recordHistoryAndAutoSave();
    renderFrame(timeline.currentMinute);
  }
});

// Керування картою та таймлайном
document.getElementById('btn-fit-map')?.addEventListener('click', () => mapEngine.fitUkraine());
btnPlayPause?.addEventListener('click', () => timeline.toggle());
btnResetTime?.addEventListener('click', () => timeline.reset());
scrubber?.addEventListener('input', (e) => timeline.seek(Number(e.target.value)));

document.querySelectorAll('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    timeline.setSpeed(Number(btn.dataset.speed));
  });
});

// Початковий запис у стек Undo та перший кадр
storage.pushHistory(getProjectPayload());
renderFrame(timeline.currentMinute);
