/**
 * videoExporter.js — Композитний рендерер фінального кадру
 * (WebGL-карта + 2D Canvas симуляції + програмно відмальований HUD)
 * та запис відеофайлу через MediaRecorder без чорних екранів.
 */

import { formatMinutesHHMM } from './timelineEngine.js';
import { WEAPON_STYLES } from './renderer.js';

export class VideoExporter {
  /**
   * @param {Object} deps
   * @param {import('./mapEngine.js').MapEngine} deps.mapEngine
   * @param {import('./renderer.js').SimulationRenderer} deps.renderer
   * @param {import('./audioEngine.js').AudioEngine} deps.audioEngine
   */
  constructor({ mapEngine, renderer, audioEngine }) {
    this.mapEngine = mapEngine;
    this.renderer = renderer;
    this.audioEngine = audioEngine;
    this.exportCanvas = document.getElementById('export-canvas');
    if (!this.exportCanvas) {
      this.exportCanvas = document.createElement('canvas');
      this.exportCanvas.id = 'export-canvas';
      this.exportCanvas.style.display = 'none';
      document.body.appendChild(this.exportCanvas);
    }
    this.ctx = this.exportCanvas.getContext('2d');
    this.isRecording = false;
  }

  _pickMimeType() {
    const candidates = [
      'video/mp4; codecs=avc1',
      'video/mp4',
      'video/webm; codecs=vp9,opus',
      'video/webm; codecs=vp9',
      'video/webm; codecs=vp8',
      'video/webm',
    ];
    for (const mime of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  /**
   * Композитне збирання єдиного фінального кадру на #export-canvas
   */
  composeFrame(w, h, currentMinute, meta, activeTypesSet, activeAircraftList, currentSubtitle) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // 1. Фон
    ctx.fillStyle = '#0B0D10';
    ctx.fillRect(0, 0, w, h);

    // 2. Поточний кадр WebGL-карти MapLibre
    const mapCanvas = this.mapEngine.map?.getCanvas();
    if (mapCanvas) {
      ctx.drawImage(mapCanvas, 0, 0, w, h);
    }

    // 3. Шар траєкторій та іконок (2D canvas симуляції)
    const simCanvas = this.renderer.canvas;
    if (simCanvas) {
      ctx.drawImage(simCanvas, 0, 0, w, h);
    }

    // 4. Програмно відмальовані елементи HUD
    const padX = Math.round(w * 0.035);
    const padY = Math.round(h * 0.038);
    const scale = Math.min(w / 1920, h / 1080) * (w < h ? 1.35 : 1);

    ctx.save();
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 14 * scale;

    // Заголовок
    ctx.font = `800 ${Math.round(44 * scale)}px Inter, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(meta.title || 'Комбінований удар по Україні', padX, padY);

    // Дата
    ctx.font = `700 ${Math.round(25 * scale)}px Inter, sans-serif`;
    ctx.fillStyle = '#E53935';
    ctx.fillText(meta.date || '', padX, padY + Math.round(52 * scale));

    // Годинник
    ctx.font = `700 ${Math.round(68 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(formatMinutesHHMM(currentMinute), padX, padY + Math.round(88 * scale));
    ctx.restore();

    // Журнал активних бортів під годинником
    let logY = padY + Math.round(170 * scale);
    (activeAircraftList || []).slice(0, 3).forEach((item) => {
      const text = `${item.time}  ${item.unit}  |  ${item.base}`;
      ctx.font = `600 ${Math.round(18 * scale)}px Inter, sans-serif`;
      const tw = ctx.measureText(text).width + Math.round(26 * scale);
      const th = Math.round(32 * scale);

      ctx.fillStyle = 'rgba(11, 13, 16, 0.78)';
      ctx.fillRect(padX, logY, tw, th);
      ctx.fillStyle = '#E53935';
      ctx.fillRect(padX, logY, 4 * scale, th);

      ctx.fillStyle = '#F0F3F6';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, padX + Math.round(14 * scale), logY + th / 2);
      logY += th + Math.round(8 * scale);
    });

    // Динамічна легенда (ліва середня частина)
    const activeArr = Array.from(activeTypesSet || []);
    if (activeArr.length > 0) {
      const lx = padX;
      const ly = Math.round(h * 0.48);
      const itemH = Math.round(26 * scale);
      const boxW = Math.round(255 * scale);
      const boxH = Math.round(34 * scale) + activeArr.length * itemH + Math.round(12 * scale);

      ctx.save();
      ctx.fillStyle = 'rgba(11, 13, 16, 0.72)';
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, ly, boxW, boxH, 8 * scale);
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 ${Math.round(13 * scale)}px Inter, sans-serif`;
      ctx.fillStyle = '#94A3B8';
      ctx.textBaseline = 'top';
      ctx.fillText('АКТИВНІ ТИПИ ОЗБРОЄННЯ', lx + 14 * scale, ly + 12 * scale);

      activeArr.forEach((type, idx) => {
        const st = WEAPON_STYLES[type];
        if (!st) return;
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

    // Субтитри внизу зліва
    if (currentSubtitle) {
      ctx.save();
      ctx.font = `500 ${Math.round(22 * scale)}px Inter, sans-serif`;
      const maxSubW = Math.round(w * 0.68);
      const textW = Math.min(ctx.measureText(currentSubtitle).width, maxSubW);
      const subBoxW = textW + Math.round(36 * scale);
      const subBoxH = Math.round(54 * scale);
      const sx = padX;
      const sy = h - padY - subBoxH;

      ctx.fillStyle = 'rgba(11, 13, 16, 0.82)';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(sx, sy, subBoxW, subBoxH, 8 * scale);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(currentSubtitle, sx + Math.round(18 * scale), sy + subBoxH / 2, maxSubW);
      ctx.restore();
    }

    // Вотермарка внизу праворуч
    const wmText = meta.watermark || 'ТРУХА ⚡ OSINT';
    ctx.save();
    ctx.font = `800 ${Math.round(22 * scale)}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8 * scale;
    ctx.fillText(wmText, w - padX, h - padY);
    ctx.restore();
  }

  /**
   * Рендер та запис готового відеофайлу
   */
  async exportVideo({
    aspect = '16:9',
    fps = 30,
    speed = 10,
    scenario,
    meta,
    onProgress = () => {},
  }) {
    if (this.isRecording) return;
    this.isRecording = true;

    const width = aspect === '9:16' ? 1080 : 1920;
    const height = aspect === '9:16' ? 1920 : 1080;

    this.exportCanvas.width = width;
    this.exportCanvas.height = height;

    const startMin = scenario.startMinute;
    const endMin = scenario.endMinute;
    const durationSec = Math.max(2, (endMin - startMin) / speed);
    const totalFrames = Math.ceil(durationSec * fps);

    const canvasStream = this.exportCanvas.captureStream(fps);
    const tracks = [...canvasStream.getVideoTracks()];

    // Мікшування аудіо (якщо увімкнено звук)
    if (this.audioEngine && this.audioEngine.enabled) {
      this.audioEngine.startAmbience();
      const audioStream = this.audioEngine.getExportAudioStream();
      if (audioStream) {
        tracks.push(...audioStream.getAudioTracks());
      }
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = this._pickMimeType();
    const chunks = [];

    const recorder = new MediaRecorder(combinedStream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: fps === 60 ? 12_000_000 : 8_000_000,
    });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const finishedPromise = new Promise((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start(100);

    for (let frame = 0; frame <= totalFrames; frame++) {
      if (!this.isRecording) break;

      const t = frame / totalFrames;
      const currentMinute = startMin + (endMin - startMin) * t;

      const { activeTypes, activeAircraft } = this.renderer.render(currentMinute);
      const currentSubObj = (scenario.subtitles || []).find(
        (s) => currentMinute >= s.start && currentMinute < s.end
      );
      const subtitle = currentSubObj ? currentSubObj.text : '';

      this.composeFrame(width, height, currentMinute, meta, activeTypes, activeAircraft, subtitle);
      onProgress(frame, totalFrames);

      await new Promise((r) => setTimeout(r, Math.max(1, Math.floor(1000 / fps))));
    }

    this.audioEngine?.stopAmbience();
    recorder.stop();
    await finishedPromise;

    this.isRecording = false;

    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osint-map-${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  cancel() {
    this.isRecording = false;
  }
}
