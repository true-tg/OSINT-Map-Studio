/**
 * storageManager.js — Система проєктів, автозбереження в localStorage,
 * стек Undo (15 кроків) та база швидких пресетів координат (Quick Spawn).
 */

const STORAGE_KEY = 'osint_map_studio_autosave_v1';
const MAX_HISTORY = 15;

export const QUICK_SPAWN_PRESETS = [
  { id: 'olenya', label: 'АЕ «Оленья»', type: 'base', coords: [33.4653, 68.1517] },
  { id: 'engels', label: 'АЕ «Енгельс-2»', type: 'base', coords: [46.2089, 51.4831] },
  { id: 'ukrainka', label: 'АЕ «Українка»', type: 'base', coords: [128.4319, 51.1706] },
  { id: 'savasleyka', label: 'АЕ «Саваслейка»', type: 'base', coords: [42.3092, 55.4425] },
  { id: 'kyiv', label: 'м. Київ', type: 'city', coords: [30.5234, 50.4501] },
  { id: 'odesa', label: 'м. Одеса', type: 'city', coords: [30.7233, 46.4825] },
  { id: 'kharkiv', label: 'м. Харків', type: 'city', coords: [36.2304, 49.9935] },
  { id: 'dnipro', label: 'м. Дніпро', type: 'city', coords: [35.0462, 48.4647] },
];

export class StorageManager {
  constructor() {
    this.history = [];
    this._saveTimer = null;
  }

  /**
   * Зберегти знімок стану в стек Undo (максимум 15 кроків)
   */
  pushHistory(stateObj) {
    try {
      const snapshot = JSON.stringify(stateObj);
      if (this.history.length > 0 && this.history[this.history.length - 1] === snapshot) {
        return;
      }
      this.history.push(snapshot);
      if (this.history.length > MAX_HISTORY) {
        this.history.shift();
      }
    } catch (e) {
      console.warn('Не вдалося зберегти крок Undo:', e);
    }
  }

  /**
   * Повернути попередній стан зі стеку Undo
   */
  undo() {
    if (this.history.length < 2) return null;
    this.history.pop(); // поточний
    const prev = this.history[this.history.length - 1];
    try {
      return JSON.parse(prev);
    } catch {
      return null;
    }
  }

  /**
   * Автозбереження в localStorage із захистом від переповнення
   */
  autoSave(projectData) {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      try {
        const serialized = JSON.stringify({
          version: '1.0',
          savedAt: new Date().toISOString(),
          ...projectData,
        });
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch (err) {
        console.warn('Автозбереження недоступне (можливе переповнення localStorage):', err);
      }
    }, 350);
  }

  loadAutoSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return this.validateProject(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  clearAutoSave() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      this.history = [];
    } catch {
      // ігноруємо
    }
  }

  /**
   * Експорт проєкту у файл osint-scenario-YYYY-MM-DD.json
   */
  exportJson(projectData) {
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `osint-scenario-${dateStr}.json`;
    const payload = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      ...projectData,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /**
   * Валідація структури імпортованого JSON
   */
  validateProject(data) {
    if (!data || typeof data !== 'object') return false;
    if (data.scenario && typeof data.scenario !== 'object') return false;
    return true;
  }

  /**
   * Читання та валідація файлу з <input type="file">
   */
  importJsonFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Файл не вибрано'));
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!this.validateProject(parsed)) {
            reject(new Error('Невірна структура файлу проєкту JSON'));
            return;
          }
          resolve(parsed);
        } catch (err) {
          reject(new Error('Помилка розбору JSON: ' + err.message));
        }
      };
      reader.onerror = () => reject(new Error('Не вдалося прочитати файл'));
      reader.readAsText(file, 'utf-8');
    });
  }
}
