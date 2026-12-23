/**
 * app.js — Головний контролер OSINT Map Studio (Фаза 2)
 */

import { MapEngine } from './mapEngine.js';
import { HudManager } from './hudManager.js';
import { TimelineEngine } from './timelineEngine.js';
import { SimulationRenderer } from './renderer.js';
import { DEMO_SCENARIO } from './demoScenario.js';

const state = {
  aspect: '16:9',
  previewMode: false,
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
renderer.loadScenario(DEMO_SCENARIO);

// Налаштування таймлайну під тестовий сценарій
scrubber.min = DEMO_SCENARIO.startMinute;
scrubber.max = DEMO_SCENARIO.endMinute;
scrubber.value = DEMO_SCENARIO.startMinute;

function renderFrame(currentMinute) {
  hud.updateClock(currentMinute);
  const { activeTypes, activeAircraft } = renderer.render(currentMinute);
  hud.updateDynamicState(currentMinute, activeTypes, activeAircraft, DEMO_SCENARIO);
}

const timeline = new TimelineEngine({
  startMinute: DEMO_SCENARIO.startMinute,
  endMinute: DEMO_SCENARIO.endMinute,
  speed: 5,
  onTick: (minute) => {
    scrubber.value = minute;
    renderFrame(minute);
  },
  onStateChange: (isPlaying) => {
    btnPlayPause.textContent = isPlaying ? '⏸' : '▶';
  },
});

// Перемальовування Canvas-шару при будь-якому зумі / переміщенні карти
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
  btn.addEventListener('click', () => {
    document.querySelectorAll('.aspect-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.aspect = btn.dataset.aspect;
    resizeStage();
  });
});

// Режим перегляду без інтерфейсу
function setPreviewMode(enabled) {
  state.previewMode = enabled;
  studioApp.classList.toggle('preview-mode', enabled);
  setTimeout(resizeStage, 30);
}

document.getElementById('btn-preview-mode')?.addEventListener('click', () => {
  setPreviewMode(true);
});

document.getElementById('btn-exit-preview')?.addEventListener('click', () => {
  setPreviewMode(false);
});

// Гарячі клавіші: Пробіл (Play/Pause) та ESC (вихід з перегляду)
document.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.code === 'Space') {
    e.preventDefault();
    timeline.toggle();
  } else if (e.key === 'Escape' && state.previewMode) {
    setPreviewMode(false);
  }
});

// Кнопка центрування карти на Україні
document.getElementById('btn-fit-map')?.addEventListener('click', () => {
  mapEngine.fitUkraine();
});

// Керування відтворенням
btnPlayPause?.addEventListener('click', () => timeline.toggle());
btnResetTime?.addEventListener('click', () => timeline.reset());

scrubber?.addEventListener('input', (e) => {
  timeline.seek(Number(e.target.value));
});

document.querySelectorAll('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    timeline.setSpeed(Number(btn.dataset.speed));
  });
});

// Перший кадр одразу після завантаження
renderFrame(timeline.currentMinute);
