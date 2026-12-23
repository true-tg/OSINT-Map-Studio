/**
 * timelineEngine.js — Математичний рушій часу та цикл анімації (requestAnimationFrame)
 * Внутрішній час вимірюється у віртуальних хвилинах від початку доби (00:00 = 0).
 * Наприклад: 22:00 = 1320 хв, 00:00 = 1440 хв, 02:09 наступного дня = 1569 хв.
 */

export function formatMinutesHHMM(totalMinutes) {
  const normalized = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatMinutesHHMMSS(totalMinutes) {
  const totalSeconds = Math.floor(totalMinutes * 60);
  const normalized = ((totalSeconds % 86400) + 86400) % 86400;
  const hh = String(Math.floor(normalized / 3600)).padStart(2, '0');
  const mm = String(Math.floor((normalized % 3600) / 60)).padStart(2, '0');
  const ss = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export class TimelineEngine {
  /**
   * @param {Object} options
   * @param {number} options.startMinute - Початкова хвилина (напр. 1320 для 22:00)
   * @param {number} options.endMinute - Кінцева хвилина (напр. 1580 для 02:20)
   * @param {number} options.speed - Швидкість (віртуальних хвилин за 1 реальну секунду)
   * @param {Function} options.onTick - Колбек (currentMinute, isPlaying) => void
   * @param {Function} options.onStateChange - Колбек (isPlaying) => void
   */
  constructor({
    startMinute = 1320,
    endMinute = 1580,
    speed = 5,
    onTick = () => {},
    onStateChange = () => {},
  } = {}) {
    this.startMinute = startMinute;
    this.endMinute = endMinute;
    this.currentMinute = startMinute;
    this.speed = speed;
    this.isPlaying = false;

    this.onTick = onTick;
    this.onStateChange = onStateChange;

    this._rafId = null;
    this._lastTimestamp = null;
    this._tickBound = this._tick.bind(this);
  }

  _tick(timestamp) {
    if (!this.isPlaying) return;

    if (this._lastTimestamp === null) {
      this._lastTimestamp = timestamp;
    }

    const dtSeconds = Math.min((timestamp - this._lastTimestamp) / 1000, 0.1);
    this._lastTimestamp = timestamp;

    this.currentMinute += dtSeconds * this.speed;

    if (this.currentMinute >= this.endMinute) {
      this.currentMinute = this.endMinute;
      this.onTick(this.currentMinute, this.isPlaying);
      this.pause();
      return;
    }

    this.onTick(this.currentMinute, this.isPlaying);
    this._rafId = requestAnimationFrame(this._tickBound);
  }

  play() {
    if (this.isPlaying) return;
    if (this.currentMinute >= this.endMinute) {
      this.currentMinute = this.startMinute;
    }
    this.isPlaying = true;
    this._lastTimestamp = null;
    this.onStateChange(true);
    this._rafId = requestAnimationFrame(this._tickBound);
  }

  pause() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._lastTimestamp = null;
    this.onStateChange(false);
  }

  toggle() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  setSpeed(minutesPerSecond) {
    this.speed = Number(minutesPerSecond) || 1;
  }

  seek(minute) {
    this.currentMinute = Math.max(
      this.startMinute,
      Math.min(this.endMinute, Number(minute))
    );
    this.onTick(this.currentMinute, this.isPlaying);
  }

  reset() {
    this.pause();
    this.currentMinute = this.startMinute;
    this.onTick(this.currentMinute, this.isPlaying);
  }
}
