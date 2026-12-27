/**
 * renderer.js — Синхронний Canvas-рендерер траєкторій, літаків,
 * 3D-параболічних дуг для балістики, контрольних вузлів та Snapping.
 */

export const OBJECT_STYLES = {
  tu22m3: { label: 'Ту-22М3', category: 'aircraft', color: '#E2E8F0', glow: '#94A3B8', width: 1.4, blur: 6 },
  tu95ms: { label: 'Ту-95МС', category: 'aircraft', color: '#E2E8F0', glow: '#94A3B8', width: 1.4, blur: 6 },
  bastion: { label: 'БРК «Бастіон»', category: 'missile', color: '#FBBF24', glow: '#F59E0B', width: 2.5, blur: 12 },
  kh22: { label: 'КР Х-22/32', category: 'missile', color: '#E0F2FE', glow: '#38BDF8', width: 2.6, blur: 14 },
  s400: { label: 'БР С-400', category: 'missile', color: '#3B82F6', glow: '#2563EB', width: 2.6, blur: 14 },
  kh101: { label: 'КР Х-101', category: 'missile', color: '#FB923C', glow: '#EA580C', width: 2.4, blur: 12 },
  zircon: { label: 'ГКР «Циркон»', category: 'missile', color: '#FF5722', glow: '#F44336', width: 3.0, blur: 16 },
  shahed: { label: 'БпЛА «Shahed»', category: 'missile', color: 'rgba(255,255,255,0.75)', glow: 'rgba(255,255,255,0.35)', width: 1.3, blur: 4 },
};

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildSmoothPath(waypoints, samples = 22) {
  if (!waypoints || waypoints.length < 2) return waypoints || [];
  if (waypoints.length === 2) {
    const [a, b] = waypoints;
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return pts;
  }
  const out = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const p0 = waypoints[Math.max(0, i - 1)];
    const p1 = waypoints[i];
    const p2 = waypoints[i + 1];
    const p3 = waypoints[Math.min(waypoints.length - 1, i + 2)];
    for (let s = 0; s < samples; s++) out.push(catmullRom(p0, p1, p2, p3, s / samples));
  }
  out.push(waypoints[waypoints.length - 1]);
  return out;
}

function expandFanPaths(obj) {
  const count = Math.max(1, Math.min(20, Number(obj.count) || 1));
  const spread = obj.type === 'shahed' ? 0.55 : 0.28;
  const basePts = obj.waypoints;
  const results = [];

  for (let i = 0; i < count; i++) {
    const norm = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const shifted = basePts.map((pt, idx) => {
      if (idx === 0) return pt;
      const isLast = idx === basePts.length - 1;
      const factor = isLast ? 0.1 : 1;
      const prev = basePts[idx - 1];
      const dx = pt[0] - prev[0];
      const dy = pt[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      return [pt[0] + (-dy / len) * norm * spread * factor, pt[1] + (dx / len) * norm * spread * factor];
    });
    results.push({ points: buildSmoothPath(shifted, 20), stagger: i * 0.25 });
  }
  return results;
}

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export class SimulationRenderer {
  constructor(canvasId, mapEngine) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.mapEngine = mapEngine;
    this.width = 1;
    this.height = 1;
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
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  hitTestNode(obj, x, y, radius = 10) {
    const map = this.mapEngine.map;
    if (!map || !obj?.waypoints) return -1;
    for (let i = 0; i < obj.waypoints.length; i++) {
      const p = map.project(obj.waypoints[i]);
      if (Math.hypot(p.x - x, p.y - y) <= radius) return i;
    }
    return -1;
  }

  hitTestSegment(obj, x, y, threshold = 8) {
    const map = this.mapEngine.map;
    if (!map || !obj?.waypoints || obj.waypoints.length < 2) return -1;
    const samples = 18;
    let bestSeg = -1;
    let bestDistSq = threshold * threshold;
    for (let i = 0; i < obj.waypoints.length - 1; i++) {
      const p0 = obj.waypoints[Math.max(0, i - 1)];
      const p1 = obj.waypoints[i];
      const p2 = obj.waypoints[i + 1];
      const p3 = obj.waypoints[Math.min(obj.waypoints.length - 1, i + 2)];
      let prevPx = map.project(p1);
      for (let s = 1; s <= samples; s++) {
        const currPx = map.project(catmullRom(p0, p1, p2, p3, s / samples));
        const dSq = distToSegmentSq(x, y, prevPx.x, prevPx.y, currPx.x, currPx.y);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestSeg = i;
        }
        prevPx = currPx;
      }
    }
    return bestSeg;
  }

  hitTestObject(objects, x, y, threshold = 10) {
    for (let i = objects.length - 1; i >= 0; i--) {
      if (this.hitTestSegment(objects[i], x, y, threshold) !== -1) {
        return objects[i];
      }
    }
    return null;
  }

  render(objects, currentMinute, drawingPoints = [], drawingType = null, editorState = {}) {
    const ctx = this.ctx;
    const map = this.mapEngine.map;
    if (!ctx || !map) return { activeTypes: new Set(), activeLogs: [] };

    ctx.clearRect(0, 0, this.width, this.height);

    const activeTypes = new Set();
    const activeLogs = [];

    objects.forEach((obj) => {
      const style = OBJECT_STYLES[obj.type] || OBJECT_STYLES.kh101;
      const start = Number(obj.startTime);
      const duration = Math.max(1, Number(obj.duration) || 10);
      const end = start + duration;
      const fadeOut = 10;

      if (currentMinute < start) return;
      const postEnd = currentMinute - end;
      if (style.category === 'missile' && postEnd > fadeOut) return;
      if (style.category === 'aircraft' && currentMinute > end + 2) return;

      activeTypes.add(obj.type);

      if (style.category === 'aircraft') {
        const progress = Math.min(1, Math.max(0, (currentMinute - start) / duration));
        this._drawAircraft(ctx, map, obj, progress, style);
        const hh = String(Math.floor(start / 60) % 24).padStart(2, '0');
        const mm = String(Math.floor(start % 60)).padStart(2, '0');
        activeLogs.push({ time: `${hh}:${mm}`, label: obj.label });
      } else {
        const fan = expandFanPaths(obj);
        fan.forEach((sub) => {
          const sTime = start + sub.stagger;
          const eTime = sTime + duration;
          if (currentMinute < sTime) return;
          const pEnd = currentMinute - eTime;
          if (pEnd > fadeOut) return;

          const progress = Math.min(1, (currentMinute - sTime) / duration);
          const alpha = pEnd > 0 ? Math.max(0, 1 - pEnd / fadeOut) : 1;
          this._drawMissile(ctx, map, sub.points, progress, alpha, style, obj.type);

          if (pEnd >= 0 && pEnd <= 4.0 && obj.type !== 'shahed') {
            this._drawImpact(ctx, map, sub.points[sub.points.length - 1], pEnd);
          }
        });
      }
    });

    // Контрольні вузли активного маршруту (режим редагування)
    if (editorState.selectedId) {
      const selObj = objects.find((o) => o.id === editorState.selectedId);
      if (selObj && selObj.waypoints.length >= 2) {
        this._drawEditHandles(ctx, map, selObj, editorState.hoveredNodeIdx ?? -1);
      }
    }

    // Прев'ю маршруту під час малювання мишею
    if (drawingPoints.length > 0 && drawingType) {
      const style = OBJECT_STYLES[drawingType] || OBJECT_STYLES.kh101;
      const screenPts = drawingPoints.map((c) => map.project(c));
      ctx.save();
      ctx.strokeStyle = style.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(screenPts[0].x, screenPts[0].y);
      for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
      ctx.stroke();

      screenPts.forEach((p) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // Індикатор магнітного прилипання (Snapping)
    if (editorState.snapTarget) {
      this._drawSnapIndicator(ctx, map, editorState.snapTarget);
    }

    return { activeTypes, activeLogs };
  }

  _drawEditHandles(ctx, map, obj, hoveredIdx) {
    const smooth = buildSmoothPath(obj.waypoints, 22).map((c) => map.project(c));
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.shadowColor = '#00E5FF';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(smooth[0].x, smooth[0].y);
    for (let i = 1; i < smooth.length; i++) ctx.lineTo(smooth[i].x, smooth[i].y);
    ctx.stroke();
    ctx.restore();

    obj.waypoints.forEach((coords, idx) => {
      const p = map.project(coords);
      const isStart = idx === 0;
      const isEnd = idx === obj.waypoints.length - 1;
      const isHover = idx === hoveredIdx;

      ctx.save();
      if (isStart) {
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isEnd) {
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.moveTo(p.x - 13, p.y);
        ctx.lineTo(p.x + 13, p.y);
        ctx.moveTo(p.x, p.y - 13);
        ctx.lineTo(p.x, p.y + 13);
        ctx.stroke();
      }

      ctx.fillStyle = isHover ? 'rgba(0, 229, 255, 0.55)' : 'rgba(255, 255, 255, 0.25)';
      ctx.strokeStyle = isHover ? '#00E5FF' : '#FFFFFF';
      ctx.lineWidth = isHover ? 2.2 : 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isHover ? 7.5 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  _drawSnapIndicator(ctx, map, snapTarget) {
    const p = map.project(snapTarget.coords);
    ctx.save();
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#00E5FF';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFD400';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.stroke();

    const text = `⌖ ${snapTarget.name}`;
    ctx.font = '700 11px Inter, sans-serif';
    const tw = ctx.measureText(text).width + 14;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(11, 13, 16, 0.92)';
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(p.x + 14, p.y - 24, tw, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E0F2FE';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, p.x + 21, p.y - 14);
    ctx.restore();
  }

  _drawMissile(ctx, map, pts, progress, alpha, style, type = '') {
    const count = Math.max(2, Math.floor(pts.length * progress));
    const slice = pts.slice(0, count);
    if (slice.length < 2) return;

    const pitch = map.getPitch ? map.getPitch() : 0;
    const isBallistic = type === 's400' || type === 'zircon';
    const maxLiftPx = isBallistic && pitch > 8 ? Math.min(140, pitch * 2.2) : 0;

    const groundPts = slice.map((c) => map.project(c));
    const screenPts = groundPts.map((p, idx) => {
      if (maxLiftPx <= 0) return p;
      const u = idx / Math.max(1, pts.length - 1);
      const arcLift = Math.sin(u * Math.PI) * maxLiftPx;
      return { x: p.x, y: p.y - arcLift };
    });

    const startPt = screenPts[0];
    const headPt = screenPts[screenPts.length - 1];

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (maxLiftPx > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = Math.max(1, style.width - 0.8);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(groundPts[0].x, groundPts[0].y);
      for (let i = 1; i < groundPts.length; i++) ctx.lineTo(groundPts[i].x, groundPts[i].y);
      ctx.stroke();
      ctx.restore();
    }

    const grad = ctx.createLinearGradient(startPt.x, startPt.y, headPt.x, headPt.y);
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.55, style.color);
    grad.addColorStop(1, '#FFFFFF');

    ctx.strokeStyle = grad;
    ctx.lineWidth = style.width;
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = style.blur;

    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.stroke();

    if (progress < 1) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(headPt.x, headPt.y, style.width + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawImpact(ctx, map, coords, elapsed) {
    const pt = map.project(coords);
    const t = Math.min(1, elapsed / 4.0);
    ctx.save();
    const r = 24 * (1 - t * 0.5);
    const g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, r);
    g.addColorStop(0, `rgba(255,255,255,${(1 - t) * 0.8})`);
    g.addColorStop(0.4, `rgba(239,68,68,${(1 - t) * 0.65})`);
    g.addColorStop(1, 'rgba(239,68,68,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();

    const wave = 6 + t * 34;
    ctx.strokeStyle = `rgba(239,68,68,${(1 - t) * 0.9})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, wave, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawAircraft(ctx, map, obj, progress, style) {
    const pts = buildSmoothPath(obj.waypoints, 24);
    const idx = Math.min(pts.length - 2, Math.max(0, Math.floor((pts.length - 1) * progress)));
    const slice = pts.slice(0, idx + 1).map((c) => map.project(c));

    if (slice.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148,163,184,0.6)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(slice[0].x, slice[0].y);
      for (let i = 1; i < slice.length; i++) ctx.lineTo(slice[i].x, slice[i].y);
      ctx.stroke();
      ctx.restore();
    }

    const pCurr = map.project(pts[idx]);
    const pNext = map.project(pts[idx + 1]);
    const angle = Math.atan2(pNext.y - pCurr.y, pNext.x - pCurr.x);

    ctx.save();
    ctx.translate(pCurr.x, pCurr.y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(2.2, -3);
    ctx.lineTo(10, 2);
    ctx.lineTo(9.5, 4);
    ctx.lineTo(2, 1.8);
    ctx.lineTo(2, 7.5);
    ctx.lineTo(5, 10);
    ctx.lineTo(0, 8.8);
    ctx.lineTo(-5, 10);
    ctx.lineTo(-2, 7.5);
    ctx.lineTo(-2, 1.8);
    ctx.lineTo(-9.5, 4);
    ctx.lineTo(-10, 2);
    ctx.lineTo(-2.2, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.font = '700 10.5px Inter, sans-serif';
    const text = obj.label;
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pCurr.x + 12, pCurr.y - 9, w, 18, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, pCurr.x + 18, pCurr.y);
    ctx.restore();
  }
}
