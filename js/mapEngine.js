/**
 * mapEngine.js — Векторна карта OSINT Map Studio на базі MapLibre GL JS
 * Працює повністю без API-ключів через публічні GeoJSON-джерела.
 */

const WORLD_GEOJSON_URL =
  'https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json';
const UKRAINE_REGIONS_URL =
  'https://raw.githubusercontent.com/geo-data/ukraine-geojson/master/ua-regions.geojson';

// Міста України
const UKRAINE_CITIES = [
  { name: 'Київ', coords: [30.5234, 50.4501], capital: true },
  { name: 'Вишгород', coords: [30.4878, 50.5844] },
  { name: 'Чернігів', coords: [31.2893, 51.4982] },
  { name: 'Ніжин', coords: [31.8861, 51.0461] },
  { name: 'Суми', coords: [34.8003, 50.9077] },
  { name: 'Конотоп', coords: [33.2089, 51.2403] },
  { name: 'Прилуки', coords: [32.3939, 50.5936] },
  { name: 'Полтава', coords: [34.5514, 49.5883] },
  { name: 'Харків', coords: [36.2304, 49.9935] },
  { name: 'Дніпро', coords: [35.0462, 48.4647] },
  { name: 'Запоріжжя', coords: [35.1396, 47.8388] },
  { name: 'Черкаси', coords: [32.0598, 49.4444] },
  { name: 'Біла Церква', coords: [30.1149, 49.7989] },
  { name: 'Вінниця', coords: [28.4682, 49.2331] },
  { name: 'Житомир', coords: [28.6587, 50.2547] },
  { name: 'Коростень', coords: [28.6442, 50.9532] },
  { name: 'Рівне', coords: [26.2516, 50.6199] },
  { name: 'Луцьк', coords: [25.3254, 50.7472] },
  { name: 'Львів', coords: [24.0297, 49.8397] },
  { name: 'Хмельницький', coords: [26.9871, 49.4229] },
  { name: 'Тернопіль', coords: [25.5948, 49.5535] },
  { name: 'Кропивницький', coords: [32.2623, 48.5079] },
  { name: 'Миколаїв', coords: [31.9946, 46.975] },
  { name: 'Херсон', coords: [32.6169, 46.6354] },
  { name: 'Одеса', coords: [30.7233, 46.4825] },
];

// Регіони РФ / РБ
const FOREIGN_REGIONS = [
  { name: 'Брянська обл.', coords: [34.3637, 53.2436] },
  { name: 'Курська обл.', coords: [36.1926, 51.7304] },
  { name: 'Бєлгородська обл.', coords: [36.5873, 50.5954] },
  { name: 'Ростовська обл.', coords: [39.7015, 47.2357] },
  { name: 'Вологда', coords: [39.8915, 59.2205] },
];

// Аеродроми
const AIRBASES = [
  { name: 'АЕ «Оленья»', coords: [33.4653, 68.1517] },
  { name: 'АЕ «Енгельс-2»', coords: [46.2089, 51.4831] },
  { name: 'АЕ «Українка»', coords: [128.4319, 51.1706] },
];

function toPointFeatureCollection(items) {
  return {
    type: 'FeatureCollection',
    features: items.map((item) => ({
      type: 'Feature',
      properties: {
        name: item.name,
        capital: Boolean(item.capital),
      },
      geometry: {
        type: 'Point',
        coordinates: item.coords,
      },
    })),
  };
}

export class MapEngine {
  constructor(containerId) {
    this.containerId = containerId;
    this.map = null;
    this.onRenderCallback = null;
  }

  onCameraMove(callback) {
    this.onRenderCallback = callback;
  }

  init() {
    this.map = new maplibregl.Map({
      container: this.containerId,
      center: [31.5, 49.0],
      zoom: 5.2,
      minZoom: 2.0,
      maxZoom: 12.0,
      attributionControl: false,
      preserveDrawingBuffer: true, // Необхідно для коректного експорту відео без чорних кадрів
      style: {
        version: 8,
        glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        sources: {},
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: {
              // Вода / океани
              'background-color': '#0B0D10',
            },
          },
        ],
      },
    });

    this.map.on('load', async () => {
      await this.loadVectorLayers();
      this.addMarkersAndLabels();
      if (this.onRenderCallback) this.onRenderCallback();
    });

    // Миттєве перемальовування Canvas-шару при зумі чи панорамуванні карти
    ['move', 'zoom', 'resize', 'pitch', 'rotate'].forEach((evt) => {
      this.map.on(evt, () => {
        if (this.onRenderCallback) this.onRenderCallback();
      });
    });

    return this.map;
  }

  async loadVectorLayers() {
    try {
      // 1. Завантаження кордонів країн світу
      const worldRes = await fetch(WORLD_GEOJSON_URL);
      const worldData = await worldRes.json();

      // Відокремлюємо Україну
      const ukraineFeatures = worldData.features.filter(
        (f) => f.id === 'UKR' || f.properties?.name === 'Ukraine'
      );
      const otherCountries = worldData.features.filter(
        (f) => f.id !== 'UKR' && f.properties?.name !== 'Ukraine'
      );

      this.map.addSource('countries-other', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: otherCountries },
      });

      this.map.addLayer({
        id: 'countries-other-fill',
        type: 'fill',
        source: 'countries-other',
        paint: {
          'fill-color': '#14171C',
        },
      });

      this.map.addLayer({
        id: 'countries-other-border',
        type: 'line',
        source: 'countries-other',
        paint: {
          'line-color': '#232830',
          'line-width': 0.8,
        },
      });

      this.map.addSource('ukraine-country', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: ukraineFeatures },
      });

      this.map.addLayer({
        id: 'ukraine-fill',
        type: 'fill',
        source: 'ukraine-country',
        paint: {
          'fill-color': '#1D2229',
        },
      });

      // 2. Адміністративні межі областей України
      try {
        const regRes = await fetch(UKRAINE_REGIONS_URL);
        if (regRes.ok) {
          const regData = await regRes.json();
          this.map.addSource('ukraine-regions', {
            type: 'geojson',
            data: regData,
          });
          this.map.addLayer({
            id: 'ukraine-regions-line',
            type: 'line',
            source: 'ukraine-regions',
            paint: {
              'line-color': '#2C333E',
              'line-width': 0.8,
            },
          });
        }
      } catch (e) {
        console.warn('Не вдалося завантажити контури областей:', e);
      }

      // Зовнішній виділений контур України (поверх областей)
      this.map.addLayer({
        id: 'ukraine-border',
        type: 'line',
        source: 'ukraine-country',
        paint: {
          'line-color': '#A0AAB8',
          'line-width': 1.5,
        },
      });
    } catch (error) {
      console.error('Помилка завантаження GeoJSON карти:', error);
    }
  }

  addMarkersAndLabels() {
    // HTML-маркери забезпечують бездоганне відображення кирилиці без залежності від PBF-шрифтів
    // 1. Міста України
    UKRAINE_CITIES.forEach((city) => {
      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.gap = '5px';
      el.style.pointerEvents = 'none';
      el.style.whiteSpace = 'nowrap';

      const dot = document.createElement('span');
      if (city.capital) {
        dot.style.width = '10px';
        dot.style.height = '10px';
        dot.style.borderRadius = '50%';
        dot.style.background = '#FFFFFF';
        dot.style.boxShadow = '0 0 0 3px rgba(255, 255, 255, 0.25), 0 0 8px rgba(0, 0, 0, 0.9)';
      } else {
        dot.style.width = '4px';
        dot.style.height = '4px';
        dot.style.borderRadius = '50%';
        dot.style.background = '#CBD5E1';
      }

      const label = document.createElement('span');
      label.textContent = city.name;
      label.style.fontFamily = "'Inter', sans-serif";
      label.style.fontSize = city.capital ? '12px' : '10px';
      label.style.fontWeight = city.capital ? '700' : '500';
      label.style.color = city.capital ? '#FFFFFF' : '#CBD5E1';
      label.style.textShadow = '0 1px 4px #000, 0 0 2px #000';

      el.appendChild(dot);
      el.appendChild(label);

      new maplibregl.Marker({ element: el, anchor: 'left' })
        .setLngLat(city.coords)
        .addTo(this.map);
    });

    // 2. Регіони РФ / РБ
    FOREIGN_REGIONS.forEach((reg) => {
      const el = document.createElement('div');
      el.textContent = reg.name.toUpperCase();
      el.style.fontFamily = "'Inter', sans-serif";
      el.style.fontSize = '9.5px';
      el.style.fontWeight = '600';
      el.style.letterSpacing = '0.06em';
      el.style.color = '#64748B';
      el.style.textShadow = '0 1px 3px #000';
      el.style.pointerEvents = 'none';
      el.style.whiteSpace = 'nowrap';

      new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(reg.coords)
        .addTo(this.map);
    });

    // 3. Аеродроми (квадратна іконка бази)
    AIRBASES.forEach((base) => {
      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.gap = '6px';
      el.style.pointerEvents = 'none';
      el.style.whiteSpace = 'nowrap';

      const icon = document.createElement('span');
      icon.style.width = '9px';
      icon.style.height = '9px';
      icon.style.border = '1.5px solid #F59E0B';
      icon.style.background = 'rgba(245, 158, 11, 0.25)';
      icon.style.display = 'inline-block';

      const label = document.createElement('span');
      label.textContent = base.name;
      label.style.fontFamily = "'Inter', sans-serif";
      label.style.fontSize = '10px';
      label.style.fontWeight = '600';
      label.style.color = '#FCD34D';
      label.style.textShadow = '0 1px 4px #000';

      el.appendChild(icon);
      el.appendChild(label);

      new maplibregl.Marker({ element: el, anchor: 'left' })
        .setLngLat(base.coords)
        .addTo(this.map);
    });
  }

  resize() {
    if (this.map) {
      this.map.resize();
    }
  }

  fitUkraine() {
    if (this.map) {
      this.map.flyTo({
        center: [31.5, 49.0],
        zoom: 5.2,
        duration: 800,
      });
    }
  }
}
