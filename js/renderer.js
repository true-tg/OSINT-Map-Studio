/**
 * renderer.js — Високопродуктивний Canvas-шар поверх карти MapLibre
 * Малює траєкторії зі світінням, градієнтним загасанням, векторні іконки
 * літаків (повернуті за курсом), пускові установки та ефекти влучань.
 */

import {
  buildSmoothArcLengthPath,
  expandGroupObject,
  samplePathAtProgress,
  slicePathToProgress,
} from './pathMath.js';

// Палітра та стилізація для кожного типу об'єктів
export const WEAPON_STYLES = {
  kh22: {
    label: 'КР Х-22/32',
    color: '#E0F2FE',
    glow: '#38BDF8',
    width: 2.5,
    shadowBlur: 12,
    headRadius: 3.2,
  },
  ballistic48n6: {
    label: 'БР 48Н6 / Іскандер-М',
    color: '#3B82F6',
    glow: '#2563EB',
    width: 2.6,
    shadowBlur: 14,
    headRadius: 3.5,
  },
  zircon: {
    label: 'ГКР 3М22 «Циркон»',
    color: '#FF5722',
    glow: '#F44336',
    width: 3.0,
    shadowBlur: 16,
    headRadius: 4.0,
  },
  onyx: {
    label: 'ПКР П-800 «Онікс»',
    color: '#FBBF24',
    glow: '#F59E0B',
    width: 2.5,
    shadowBlur: 12,
    headRadius: 3.2,
  },
  kh101: {
    label: 'КР Х-101 / Х-69',
    color: '#FB923C',
    glow: '#EA580C',
    width: 2.4,
    shadowBlur: 11,
    headRadius: 3.0,
  },
  shahed: {
    label: 'БпЛА «Shahed»',
    color: 'rgba(255, 255, 255, 0.72)',
    glow: 'rgba(255, 255, 255, 0.35)',
    width: 1.2,
    shadowBlur: 4,
    headRadius: 2.1,
  },
};

export class SimulationRenderer {
  /**
   * @param {string} canvasId
   * @param {import('./mapEngine.js').MapEngine} mapEngine
   */
  constructor(canvasId, mapEngine) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.mapEngine = mapEngine;

    this.scenario = null;
    this.compiledAircraft = [];
    this.compiledMissiles = [];
    this.launchers = [];

    this.resize();
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));

    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  loadScenario(scenario) {
    this.scenario = scenario;
    this.launchers = scenario.launchers || [];

    this.compiledAircraft = (scenario.aircraft || []).map((ac) => ({
      ...ac,
      path: buildSmoothArcLengthPath(ac.waypoints, 28),
    }));

    this.compiledMissiles = [];
    (scenario.missiles || []).forEach((m) => {
      const expanded = expandGroupObject(m);
      this.compiledMissiles.push(...expanded);
    });
  }

  /**
   * Головний метод перемальовки кадру
   * @param {number} currentMinute - Поточний час симуляції у хвилинах
   * @returns {{activeTypes: Set<string>, activeAircraft: Array}}
   */
  render(currentMinute) {
    const ctx = this.ctx;
    const map = this.mapEngine.map;
    if (!ctx || !map) return { activeTypes: new Set(), activeAircraft: [] };

    ctx.clearRect(0, 0, this.width, this.height);

    const activeTypes = new Set();
    const activeAircraft = [];

    // 1. Рендер наземних пускових установок
    this.launchers.forEach((launcher) => {
      if (currentMinute >= launcher.activeFrom && currentMinute <= launcher.activeUntil) {
        this._drawLauncher(ctx, map, launcher, currentMinute);
      }
    });

    // 2. Рендер траєкторій ракет та БпЛА
    this.compiledMissiles.forEach((m) => {
      if (currentMinute < m.startTime) return;
      const postEnd = currentMinute - m.endTime;
      if (postEnd > m.fadeOutMinutes) return;

      activeTypes.add(m.type);

      const style = WEAPON_STYLES[m.type] || WEAPON_STYLES.kh101;
      const progress = Math.min(1, (currentMinute - m.startTime) / (m.endTime - m.startTime));
      const opacity = postEnd > 0 ? Math.max(0, 1 - postEnd / m.fadeOutMinutes) : 1;

      this._drawMissileTrail(ctx, map, m, progress, opacity, style);

      // Ефект влучання (пульсуючі кільця та червоне світіння)
      if (postEnd >= 0 && postEnd <= 4.5 && m.type !== 'shahed') {
        this._drawImpactEffect(ctx, map, m.targetCoords, postEnd);
      }
    });

    // 3. Рендер авіації поверх шлейфів
    this.compiledAircraft.forEach((ac) => {
      if (currentMinute < ac.startTime || currentMinute > ac.endTime) return;

      const progress = (currentMinute - ac.startTime) / (ac.endTime - ac.startTime);
      this._drawAircraft(ctx, map, ac, progress, currentMinute);

      activeAircraft.push({
        time: ac.logTime,
        unit: ac.label,
        base: ac.base,
      });
    });

    return { activeTypes, activeAircraft };
  }

  _drawMissileTrail(ctx, map, missile, progress, globalAlpha, style) {
    const geoSlice = slicePathToProgress(missile.path, progress);
    if (geoSlice.length < 2) return;

    const screenPts = geoSlice.map((lngLat) => map.project(lngLat));
    const startPt = screenPts[0];
    const headPt = screenPts[screenPts.length - 1];

    ctx.save();
    ctx.globalAlpha = globalAlpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Градієнт прозорості від точки пуску (0.15) до голови ракети (1.0)
    const grad = ctx.createLinearGradient(startPt.x, startPt.y, headPt.x, headPt.y);
    grad.addColorStop(0, this._withAlpha(style.glow, 0.12));
    grad.addColorStop(0.55, this._withAlpha(style.color, 0.65));
    grad.addColorStop(1, style.color);

    ctx.strokeStyle = grad;
    ctx.lineWidth = style.width;
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = style.shadowBlur;

    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) {
      ctx.lineTo(screenPts[i].x, screenPts[i].y);
    }
    ctx.stroke();

    // Голова ракети (поки вона ще летить)
    if (progress < 1) {
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = style.shadowBlur + 4;
      ctx.beginPath();
      ctx.arc(headPt.x, headPt.y, style.headRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawImpactEffect(ctx, map, lngLat, elapsedMinutes) {
    const pt = map.project(lngLat);
    const t = Math.min(1, elapsedMinutes / 4.5);

    ctx.save();

    // Червоне радіальне світіння в центрі
    const coreRadius = 26 * (1 - t * 0.55);
    const radGrad = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, coreRadius);
    radGrad.addColorStop(0, `rgba(255, 255, 255, ${(1 - t) * 0.85})`);
    radGrad.addColorStop(0.3, `rgba(239, 68, 68, ${(1 - t) * 0.65})`);
    radGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    // Розбіжні пульсуючі кільця (#EF4444)
    for (let i = 0; i < 2; i++) {
      const waveT = (t + i * 0.35) % 1;
      const ringRadius = 6 + waveT * 36;
      const ringAlpha = (1 - waveT) * (1 - t * 0.7) * 0.9;
      ctx.strokeStyle = `rgba(239, 68, 68, ${ringAlpha})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawAircraft(ctx, map, ac, progress, currentMinute) {
    // 1. Тонка пунктирна лінія пройденого маршруту
    const geoSlice = slicePathToProgress(ac.path, progress);
    if (geoSlice.length >= 2) {
      const screenPts = geoSlice.map((lngLat) => map.project(lngLat));
      ctx.save();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(screenPts[0].x, screenPts[0].y);
      for (let i = 1; i < screenPts.length; i++) {
        ctx.lineTo(screenPts[i].x, screenPts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Позиція та кут повороту літака (обчислення через екранні координати)
    const sampleCurr = samplePathAtProgress(ac.path, progress);
    const sampleNext = samplePathAtProgress(ac.path, Math.min(1, progress + 0.01));
    const ptCurr = map.project(sampleCurr.lngLat);
    const ptNext = map.project(sampleNext.lngLat);
    const screenAngle = Math.atan2(ptNext.y - ptCurr.y, ptNext.x - ptCurr.x);

    // 3. Білий векторний силует літака
    ctx.save();
    ctx.translate(ptCurr.x, ptCurr.y);
    ctx.rotate(screenAngle + Math.PI / 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
    ctx.shadowBlur = 8;

    ctx.beginPath();
    ctx.moveTo(0, -10); // ніс
    ctx.lineTo(2.2, -3);
    ctx.lineTo(11, 2.5); // праве крило
    ctx.lineTo(10.5, 4.5);
    ctx.lineTo(2.2, 2);
    ctx.lineTo(2, 7.5);
    ctx.lineTo(5.5, 10); // правий стабілізатор
    ctx.lineTo(5, 11.2);
    ctx.lineTo(0, 9.5);
    ctx.lineTo(-5, 11.2);
    ctx.lineTo(-5.5, 10); // лівий стабілізатор
    ctx.lineTo(-2, 7.5);
    ctx.lineTo(-2.2, 2);
    ctx.lineTo(-10.5, 4.5);
    ctx.lineTo(-11, 2.5); // ліве крило
    ctx.lineTo(-2.2, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 4. Біла плашка-підпис поруч із літаком
    const isLaunching =
      ac.launchWindow &&
      currentMinute >= ac.launchWindow[0] &&
      currentMinute <= ac.launchWindow[1];

    ctx.save();
    ctx.font = '700 10.5px Inter, sans-serif';
    const titleText = ac.label;
    const subText = isLaunching ? ac.launchLabel : '';

    const titleW = ctx.measureText(titleText).width;
    const subW = subText ? ctx.measureText(subText).width : 0;
    const boxW = Math.max(titleW, subW) + 12;
    const boxH = subText ? 31 : 18;
    const bx = ptCurr.x + 14;
    const by = ptCurr.y - boxH / 2;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = isLaunching ? 'rgba(56, 189, 248, 0.9)' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    ctx.fillText(titleText, bx + 6, by + 4);

    if (subText) {
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(subText, bx + 6, by + 17);
    }

    ctx.restore();
  }

  _drawLauncher(ctx, map, launcher, currentMinute) {
    const pt = map.project(launcher.coords);
    const activeLaunch =
      launcher.launchWindow &&
      currentMinute >= launcher.launchWindow[0] &&
      currentMinute <= launcher.launchWindow[1];

    ctx.save();
    // Іконка в рамці
    ctx.fillStyle = 'rgba(18, 21, 26, 0.9)';
    ctx.strokeStyle = activeLaunch ? '#FF5722' : '#F59E0B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pt.x - 8, pt.y - 8, 16, 16, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = activeLaunch ? '#FF5722' : '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 4);
    ctx.lineTo(pt.x + 4, pt.y + 4);
    ctx.lineTo(pt.x - 4, pt.y + 4);
    ctx.closePath();
    ctx.fill();

    // Плашка з назвою
    const title = launcher.label;
    const sub = activeLaunch ? launcher.launchLabel : '';
    ctx.font = '700 10px Inter, sans-serif';
    const w = Math.max(ctx.measureText(title).width, sub ? ctx.measureText(sub).width : 0) + 12;
    const h = sub ? 30 : 18;
    const bx = pt.x + 12;
    const by = pt.y - h / 2;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = activeLaunch ? 'rgba(255, 87, 34, 0.7)' : 'rgba(245, 158, 11, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    ctx.fillText(title, bx + 6, by + 4);
    if (sub) {
      ctx.font = '600 9px Inter, sans-serif';
      ctx.fillStyle = '#FDBA74';
      ctx.fillText(sub, bx + 6, by + 16);
    }

    ctx.restore();
  }

  _withAlpha(color, alpha) {
    if (color.startsWith('rgba')) {
      return color.replace(/[\d.]+\)$/, `${alpha})`);
    }
    if (color.startsWith('#') && color.length === 7) {
      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return color;
  }
}
