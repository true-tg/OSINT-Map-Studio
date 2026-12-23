/**
 * hudManager.js — Керування інфографічним шаром (HUD) поверх карти
 */

export class HudManager {
  constructor() {
    this.el = {
      title: document.getElementById('hud-title'),
      date: document.getElementById('hud-date'),
      clock: document.getElementById('hud-clock'),
      subtitles: document.getElementById('hud-subtitles'),
      watermarkImg: document.getElementById('hud-watermark-img'),
      watermarkText: document.getElementById('hud-watermark-text'),
      legend: document.getElementById('hud-legend'),
      activeLog: document.getElementById('hud-active-log'),
      timeReadout: document.getElementById('timeline-time-readout'),
    };

    // Початковий час у секундах від півночі (22:47 = 22*3600 + 47*60)
    this.baseTimeSeconds = 22 * 3600 + 47 * 60;
    this.elapsedSeconds = 0;
  }

  bindInspectorControls() {
    const inputTitle = document.getElementById('input-event-title');
    const inputDate = document.getElementById('input-event-date');
    const inputStartTime = document.getElementById('input-start-time');
    const inputSubtitles = document.getElementById('input-subtitles');
    const inputWatermark = document.getElementById('input-watermark');
    const toggleMono = document.getElementById('toggle-watermark-mono');
    const toggleLogoMode = document.getElementById('toggle-watermark-mode');
    const toggleLegend = document.getElementById('toggle-legend');
    const toggleActiveLog = document.getElementById('toggle-active-log');
    const toggleSubtitles = document.getElementById('toggle-subtitles');

    inputTitle?.addEventListener('input', (e) => {
      this.el.title.textContent = e.target.value;
    });

    inputDate?.addEventListener('input', (e) => {
      this.el.date.textContent = e.target.value;
    });

    inputStartTime?.addEventListener('input', (e) => {
      const [h, m] = (e.target.value || '00:00').split(':').map(Number);
      this.baseTimeSeconds = (h || 0) * 3600 + (m || 0) * 60;
      this.updateClockDisplay();
    });

    inputSubtitles?.addEventListener('input', (e) => {
      this.el.subtitles.textContent = e.target.value;
    });

    inputWatermark?.addEventListener('input', (e) => {
      this.el.watermarkText.textContent = e.target.value;
    });

    toggleMono?.addEventListener('change', (e) => {
      this.el.watermarkImg.classList.toggle('mono-white', e.target.checked);
    });

    toggleLogoMode?.addEventListener('change', (e) => {
      const showImg = e.target.checked;
      this.el.watermarkImg.style.display = showImg ? 'block' : 'none';
      this.el.watermarkText.style.display = showImg ? 'none' : 'block';
    });

    toggleLegend?.addEventListener('change', (e) => {
      this.el.legend.style.display = e.target.checked ? 'flex' : 'none';
    });

    toggleActiveLog?.addEventListener('change', (e) => {
      this.el.activeLog.style.display = e.target.checked ? 'flex' : 'none';
    });

    toggleSubtitles?.addEventListener('change', (e) => {
      this.el.subtitles.parentElement.style.display = e.target.checked
        ? 'block'
        : 'none';
    });
  }

  setElapsedSeconds(seconds) {
    this.elapsedSeconds = seconds;
    this.updateClockDisplay();
  }

  updateClockDisplay() {
    const total = (this.baseTimeSeconds + Math.floor(this.elapsedSeconds)) % 86400;
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;

    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');

    this.el.clock.textContent = `${hh}:${mm}`;
    if (this.el.timeReadout) {
      this.el.timeReadout.textContent = `${hh}:${mm}:${ss}`;
    }
  }
}
