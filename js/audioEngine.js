/**
 * audioEngine.js — Синтезатор звукових ефектів (Web Audio API)
 * та підтримка завантаження локальної фонової аудіодоріжки (.mp3 / .wav).
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.mediaDest = null; // для мікшування у відеоекспорт
    this.enabled = false;

    this._droneOsc = null;
    this._droneGain = null;

    this._customAudioEl = null;
    this._customSourceNode = null;
    this.hasCustomTrack = false;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.65 : 0.0;
      this.masterGain.connect(this.ctx.destination);

      this.mediaDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.mediaDest);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      this._ensureContext();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.65 : 0.0, this.ctx.currentTime, 0.05);
    }
    if (!this.enabled) {
      this.stopAmbience();
    }
  }

  /**
   * Повертає аудіо-доріжку для підмішування в MediaRecorder
   */
  getExportAudioStream() {
    this._ensureContext();
    return this.mediaDest ? this.mediaDest.stream : null;
  }

  /**
   * Завантаження власної фонової аудіодоріжки (.mp3 / .wav)
   */
  loadCustomTrack(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Файл не вибрано'));
      this._ensureContext();

      if (this._customAudioEl) {
        this._customAudioEl.pause();
        URL.revokeObjectURL(this._customAudioEl.src);
      }

      const url = URL.createObjectURL(file);
      const audio = new Audio(url);
      audio.loop = true;
      audio.crossOrigin = 'anonymous';

      this._customAudioEl = audio;
      this._customSourceNode = this.ctx.createMediaElementSource(audio);
      this._customSourceNode.connect(this.masterGain);
      this.hasCustomTrack = true;

      resolve(file.name);
    });
  }

  startAmbience() {
    if (!this.enabled) return;
    this._ensureContext();

    if (this.hasCustomTrack && this._customAudioEl) {
      this._customAudioEl.play().catch(() => {});
      return;
    }

    if (this._droneOsc) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.value = 46; // м'який низькочастотний гул

    filter.type = 'lowpass';
    filter.frequency.value = 110;

    gain.gain.value = 0.001;
    gain.gain.setTargetAtTime(0.09, this.ctx.currentTime, 0.4);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();

    this._droneOsc = osc;
    this._droneGain = gain;
  }

  stopAmbience() {
    if (this._customAudioEl) {
      this._customAudioEl.pause();
    }
    if (this._droneOsc && this._droneGain && this.ctx) {
      try {
        this._droneGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
        this._droneOsc.stop(this.ctx.currentTime + 0.25);
      } catch {
        // ігноруємо
      }
      this._droneOsc = null;
      this._droneGain = null;
    }
  }

  /**
   * Короткий тактичний сигнал у момент пуску ракети (ping)
   */
  playLaunchPing() {
    if (!this.enabled) return;
    this._ensureContext();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Низький імпульс у момент прильоту/вибуху в цілі (thud)
   */
  playImpactThud() {
    if (!this.enabled) return;
    this._ensureContext();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }
}
