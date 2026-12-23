/**
 * pathMath.js — Геометрія маршрутів, сплайни Catmull-Rom,
 * рівномірна параметризація по довжині дуги та генерація віялових пусків.
 */

/**
 * Обчислення точки на сплайні Catmull-Rom
 */
function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;

  const lng =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);

  const lat =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);

  return [lng, lat];
}

/**
 * Побудова згладженої траєкторії з рівномірною параметризацією по довжині дуги
 * @param {Array<[number, number]>} waypoints - Масив [lng, lat]
 * @param {number} samplesPerSegment - Кількість точок на сегмент
 */
export function buildSmoothArcLengthPath(waypoints, samplesPerSegment = 24) {
  if (!waypoints || waypoints.length < 2) {
    return { points: waypoints || [], cumLengths: [0], totalLength: 0 };
  }

  let rawPoints = [];

  if (waypoints.length === 2) {
    const [a, b] = waypoints;
    for (let i = 0; i <= samplesPerSegment; i++) {
      const t = i / samplesPerSegment;
      rawPoints.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  } else {
    for (let i = 0; i < waypoints.length - 1; i++) {
      const p0 = waypoints[Math.max(0, i - 1)];
      const p1 = waypoints[i];
      const p2 = waypoints[i + 1];
      const p3 = waypoints[Math.min(waypoints.length - 1, i + 2)];

      const steps = samplesPerSegment;
      for (let s = 0; s < steps; s++) {
        rawPoints.push(catmullRomPoint(p0, p1, p2, p3, s / steps));
      }
    }
    rawPoints.push(waypoints[waypoints.length - 1]);
  }

  // Накопичуємо довжину дуги (з корекцією косинуса широти для рівномірної візуальної швидкості)
  const cumLengths = [0];
  let totalLength = 0;

  for (let i = 1; i < rawPoints.length; i++) {
    const pPrev = rawPoints[i - 1];
    const pCurr = rawPoints[i];
    const avgLatRad = ((pPrev[1] + pCurr[1]) / 2) * (Math.PI / 180);
    const dx = (pCurr[0] - pPrev[0]) * Math.cos(avgLatRad);
    const dy = pCurr[1] - pPrev[1];
    const segLen = Math.hypot(dx, dy);
    totalLength += segLen;
    cumLengths.push(totalLength);
  }

  return {
    points: rawPoints,
    cumLengths,
    totalLength,
  };
}

/**
 * Повертає географічну точку [lng, lat] та напрямок (в радіанах на карті)
 * для нормалізованого прогресу u ∈ [0, 1]
 */
export function samplePathAtProgress(pathData, u) {
  const { points, cumLengths, totalLength } = pathData;
  if (!points || points.length === 0) return { lngLat: [0, 0], angle: 0 };
  if (points.length === 1 || totalLength === 0) {
    return { lngLat: points[0], angle: 0 };
  }

  const clamped = Math.max(0, Math.min(1, u));
  const targetLen = clamped * totalLength;

  // Бінарний пошук потрібного сегмента
  let lo = 0;
  let hi = cumLengths.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumLengths[mid] <= targetLen) lo = mid;
    else hi = mid;
  }

  const lenA = cumLengths[lo];
  const lenB = cumLengths[hi];
  const segT = lenB > lenA ? (targetLen - lenA) / (lenB - lenA) : 0;

  const pA = points[lo];
  const pB = points[hi];
  const lngLat = [
    pA[0] + (pB[0] - pA[0]) * segT,
    pA[1] + (pB[1] - pA[1]) * segT,
  ];

  // Напрямок для іконок
  const dx = pB[0] - pA[0];
  const dy = pB[1] - pA[1];
  const angle = Math.atan2(dy, dx);

  return { lngLat, angle };
}

/**
 * Повертає масив точок [lng, lat] від початку маршруту до прогресу u ∈ [0, 1]
 */
export function slicePathToProgress(pathData, u) {
  const { points, cumLengths, totalLength } = pathData;
  if (!points || points.length < 2 || u <= 0) return [];
  if (u >= 1) return points.slice();

  const targetLen = u * totalLength;
  const result = [points[0]];

  for (let i = 1; i < points.length; i++) {
    if (cumLengths[i] < targetLen) {
      result.push(points[i]);
    } else {
      const lenA = cumLengths[i - 1];
      const lenB = cumLengths[i];
      const segT = lenB > lenA ? (targetLen - lenA) / (lenB - lenA) : 0;
      const pA = points[i - 1];
      const pB = points[i];
      result.push([
        pA[0] + (pB[0] - pA[0]) * segT,
        pA[1] + (pB[1] - pA[1]) * segT,
      ]);
      break;
    }
  }

  return result;
}

/**
 * Генерація віялових / групових маршрутів для count > 1
 * із бічним зміщенням spread та мікрозатримкою вильоту staggerMinutes.
 */
export function expandGroupObject(obj) {
  const count = Math.max(1, obj.count || 1);
  const spread = obj.spread ?? 0; // у градусах широти/довготи (напр. 0.35 - 0.85)
  const stagger = obj.staggerMinutes ?? 0.35;
  const arcOffset = obj.arcOffset ?? 0; // додаткова дуга для балістики

  const instances = [];

  for (let i = 0; i < count; i++) {
    const normOffset = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // від -1 до +1
    const baseWaypoints = obj.waypoints.map((pt) => [pt[0], pt[1]]);

    // Якщо це двоточкова балістична траєкторія і задано arcOffset, додаємо вершину дуги
    let workPoints = baseWaypoints;
    if (workPoints.length === 2 && arcOffset !== 0) {
      const [a, b] = workPoints;
      const midLng = (a[0] + b[0]) / 2;
      const midLat = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      // Перпендикуляр вгору/вбік
      const nx = -dy / len;
      const ny = dx / len;
      workPoints = [a, [midLng + nx * arcOffset, midLat + Math.abs(ny) * arcOffset], b];
    }

    // Зміщуємо проміжні точки (та мінімально фінішну) для красивого «пучка»
    const shiftedWaypoints = workPoints.map((pt, idx) => {
      if (idx === 0) return pt; // точка пуску та сама
      const isLast = idx === workPoints.length - 1;
      const factor = isLast ? 0.08 : 1.0;

      const prev = workPoints[idx - 1];
      const next = workPoints[Math.min(workPoints.length - 1, idx + 1)];
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      return [
        pt[0] + nx * normOffset * spread * factor,
        pt[1] + ny * normOffset * spread * factor,
      ];
    });

    const startTime = obj.startTime + i * stagger;
    const duration = Math.max(0.5, obj.endTime - obj.startTime);

    instances.push({
      id: `${obj.id}_sub_${i}`,
      parentId: obj.id,
      type: obj.type,
      category: obj.category,
      startTime,
      endTime: startTime + duration,
      fadeOutMinutes: obj.fadeOutMinutes ?? 12,
      path: buildSmoothArcLengthPath(shiftedWaypoints, 28),
      targetCoords: shiftedWaypoints[shiftedWaypoints.length - 1],
    });
  }

  return instances;
}
