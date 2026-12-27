/**
 * mapEngine.js — Векторна карта MapLibre GL JS (без API-ключів).
 * Виправлено сервер шрифтових гліфів для гарантованого рендеру назв міст.
 * Додано керування видимістю меж областей (oblasts-layer) та фільтром 25 міст України.
 */

const WORLD_GEOJSON_URL =
  'https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json';
const UKRAINE_REGIONS_URL =
  'https://raw.githubusercontent.com/geo-data/ukraine-geojson/master/ua-regions.geojson';

// Вшитий масив усіх 25 ключових міст України
export const UKRAINE_CITIES = [
  { name: 'Київ', isCapital: true, coords: [30.5234, 50.4501] },
  { name: 'Сімферополь', isCapital: false, coords: [34.1024, 44.9521] },
  { name: 'Севастополь', isCapital: false, coords: [33.5254, 44.6167] },
  { name: 'Вінниця', isCapital: false, coords: [28.4682, 49.2331] },
  { name: 'Дніпро', isCapital: false, coords: [35.0462, 48.4647] },
  { name: 'Донецьк', isCapital: false, coords: [37.8029, 48.0159] },
  { name: 'Житомир', isCapital: false, coords: [28.6587, 50.2547] },
  { name: 'Запоріжжя', isCapital: false, coords: [35.1396, 47.8388] },
  { name: 'Івано-Франківськ', isCapital: false, coords: [24.7111, 48.9226] },
  { name: 'Кропивницький', isCapital: false, coords: [32.2623, 48.5079] },
  { name: 'Луганськ', isCapital: false, coords: [39.3078, 48.574] },
  { name: 'Луцьк', isCapital: false, coords: [25.3254, 50.7472] },
  { name: 'Львів', isCapital: false, coords: [24.0297, 49.8397] },
  { name: 'Миколаїв', isCapital: false, coords: [31.9946, 46.975] },
  { name: 'Одеса', isCapital: false, coords: [30.7233, 46.4825] },
  { name: 'Полтава', isCapital: false, coords: [34.5514, 49.5883] },
  { name: 'Рівне', isCapital: false, coords: [26.2516, 50.6199] },
  { name: 'Суми', isCapital: false, coords: [34.8003, 50.9077] },
  { name: 'Тернопіль', isCapital: false, coords: [25.5948, 49.5535] },
  { name: 'Ужгород', isCapital: false, coords: [22.2879, 48.6208] },
  { name: 'Харків', isCapital: false, coords: [36.2304, 49.9935] },
  { name: 'Херсон', isCapital: false, coords: [32.6169, 46.6354] },
  { name: 'Хмельницький', isCapital: false, coords: [26.9871, 49.4229] },
  { name: 'Черкаси', isCapital: false, coords: [32.0598, 49.4444] },
  { name: 'Чернівці', isCapital: false, coords: [25.9358, 48.2917] },
  { name: 'Чернігів', isCapital: false, coords: [31.2893, 51.4982] },
].slice(0, 25);

export const SNAP_POINTS = [
  // Аеродроми та ключові пускові райони
  { id: 'olenya', name: 'АЕ «Оленья»', type: 'airfield', coords: [33.4658, 68.1511] },
  { id: 'engels', name: 'АЕ «Енгельс-2»', type: 'airfield', coords: [46.2031, 51.4819] },
  { id: 'ukrainka', name: 'АЕ «Українка»', type: 'airfield', coords: [128.4317, 51.1714] },
  { id: 'chauda', name: 'Мис Чауда (Крим)', type: 'airfield', coords: [35.8333, 45.0083] },
  { id: 'novorossiysk', name: 'Чорне море (Новоросійськ)', type: 'airfield', coords: [37.7686, 44.65] },
  { id: 'caspian', name: 'Каспійське море (пуск)', type: 'airfield', coords: [48.5, 44.2] },
  { id: 'kursk_border', name: 'Курська обл. (кордон)', type: 'airfield', coords: [35.3, 51.55] },
  { id: 'primorsko', name: 'Приморсько-Ахтарськ', type: 'airfield', coords: [38.1814, 46.045] },
  // Усі міста України для магнітного прилипання
  ...UKRAINE_CITIES.map((c) => ({
    id: `city_${c.name}`,
    name: c.name,
    type: 'city',
    coords: c.coords,
  })),
];

const CITIES_GEOJSON = {
  type: 'FeatureCollection',
  features: UKRAINE_CITIES.map((c) => ({
    type: 'Feature',
    properties: { name: c.name, isCapital: c.isCapital },
    geometry: { type: 'Point', coordinates: c.coords },
  })),
};

const AUX_PLACES_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: 'БРЯНСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [34.3637, 53.2436] } },
    { type: 'Feature', properties: { name: 'КУРСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [36.1926, 51.7304] } },
    { type: 'Feature', properties: { name: 'БЄЛГОРОДСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [36.5873, 50.5954] } },
    { type: 'Feature', properties: { name: 'РОСТОВСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [39.7015, 47.2357] } },
    { type: 'Feature', properties: { name: 'ВОЛОГДА', kind: 'region' }, geometry: { type: 'Point', coordinates: [39.8915, 59.2205] } },
    { type: 'Feature', properties: { name: 'АЕ «Оленья»', kind: 'airbase' }, geometry: { type: 'Point', coordinates: [33.4658, 68.1511] } },
    { type: 'Feature', properties: { name: 'АЕ «Енгельс-2»', kind: 'airbase' }, geometry: { type: 'Point', coordinates: [46.2031, 51.4819] } },
    { type: 'Feature', properties: { name: 'АЕ «Українка»', kind: 'airbase' }, geometry: { type: 'Point', coordinates: [128.4317, 51.1714] } },
  ],
};

export class MapEngine {
  constructor(containerId) {
    this.containerId = containerId;
    this.map = null;
    this.onRenderCallback = null;
    this.is3D = false;
    this.layersLoaded = false;
    this.pendingLayerState = null;
  }

  onRender(callback) {
    this.onRenderCallback = callback;
  }

  init() {
    this.map = new maplibregl.Map({
      container: this.containerId,
      center: [31.8, 49.0],
      zoom: 5.1,
      minZoom: 2.0,
      maxZoom: 14.0,
      pitch: 0,
      bearing: 0,
      dragRotate: true,
      pitchWithRotate: true,
      attributionControl: false,
      preserveDrawingBuffer: true,
      style: {
        version: 8,
        // Робочий публічний сервер шрифтових PBF-гліфів для гарантованого рендеру symbol-шарів
        glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        sources: {},
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#0B0D10' },
          },
        ],
      },
    });

    this.map.on('load', async () => {
      await this.loadVectorBorders();
      this.setupTerrainSource();
      this.addNativePlacesLayers();
      this.layersLoaded = true;
      if (this.pendingLayerState) {
        this.applyLayerSettings(this.pendingLayerState);
      }
      if (this.onRenderCallback) this.onRenderCallback();
    });

    this.map.on('render', () => {
      if (this.onRenderCallback) this.onRenderCallback();
    });

    return this.map;
  }

  async loadVectorBorders() {
    try {
      const worldRes = await fetch(WORLD_GEOJSON_URL);
      const worldData = await worldRes.json();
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
        paint: { 'fill-color': '#14171C' },
      });
      this.map.addLayer({
        id: 'countries-other-border',
        type: 'line',
        source: 'countries-other',
        paint: { 'line-color': '#232830', 'line-width': 0.8 },
      });

      this.map.addSource('ukraine-country', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: ukraineFeatures },
      });
      this.map.addLayer({
        id: 'ukraine-fill',
        type: 'fill',
        source: 'ukraine-country',
        paint: { 'fill-color': '#1D2229' },
      });

      // Шар меж областей України (oblasts-layer)
      try {
        const regRes = await fetch(UKRAINE_REGIONS_URL);
        if (regRes.ok) {
          const regData = await regRes.json();
          this.map.addSource('ukraine-regions', { type: 'geojson', data: regData });
          this.map.addLayer({
            id: 'oblasts-layer',
            type: 'line',
            source: 'ukraine-regions',
            layout: { visibility: 'visible' },
            paint: { 'line-color': '#2C333E', 'line-width': 1 },
          });
        }
      } catch (e) {
        console.warn('Області України не завантажились:', e);
      }

      this.map.addLayer({
        id: 'ukraine-border',
        type: 'line',
        source: 'ukraine-country',
        paint: { 'line-color': '#A0AAB8', 'line-width': 1.5 },
      });
    } catch (err) {
      console.error('Помилка завантаження кордонів:', err);
    }
  }

  setupTerrainSource() {
    try {
      if (!this.map.getSource('terrain-dem')) {
        this.map.addSource('terrain-dem', {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 12,
        });
      }
    } catch (err) {
      console.warn('Terrain DEM джерело недоступне:', err);
    }
  }

  addNativePlacesLayers() {
    // 1. Локальне джерело 25 міст України
    this.map.addSource('cities-source', {
      type: 'geojson',
      data: CITIES_GEOJSON,
    });

    // Подвійне кільце для Києва
    this.map.addLayer({
      id: 'cities-capital-ring',
      type: 'circle',
      source: 'cities-source',
      filter: ['==', ['get', 'isCapital'], true],
      paint: {
        'circle-radius': 7.5,
        'circle-color': 'rgba(255, 255, 255, 0.14)',
        'circle-stroke-width': 1.6,
        'circle-stroke-color': '#FFFFFF',
      },
    });

    // Точки міст (cities-dots)
    this.map.addLayer({
      id: 'cities-dots',
      type: 'circle',
      source: 'cities-source',
      paint: {
        'circle-radius': ['case', ['get', 'isCapital'], 3.8, 3],
        'circle-color': ['case', ['get', 'isCapital'], '#FFFFFF', '#8E9BAE'],
        'circle-stroke-width': 1,
        'circle-stroke-color': '#0B0D10',
      },
    });

    // Підписи міст (cities-labels)
    this.map.addLayer({
      id: 'cities-labels',
      type: 'symbol',
      source: 'cities-source',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Semibold'],
        'text-size': ['case', ['get', 'isCapital'], 13, 12],
        'text-offset': [0, 0.9],
        'text-anchor': 'top',
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': ['case', ['get', 'isCapital'], '#FFFFFF', '#DCE3EC'],
        'text-halo-color': '#0B0D10',
        'text-halo-width': 1.5,
      },
    });

    // 2. Регіони РФ / РБ та стратегічні аеродроми
    this.map.addSource('aux-places', {
      type: 'geojson',
      data: AUX_PLACES_GEOJSON,
    });

    this.map.addLayer({
      id: 'aux-airbase-dots',
      type: 'circle',
      source: 'aux-places',
      filter: ['==', ['get', 'kind'], 'airbase'],
      paint: {
        'circle-radius': 4.5,
        'circle-color': '#F59E0B',
        'circle-stroke-width': 1,
        'circle-stroke-color': '#0B0D10',
      },
    });

    this.map.addLayer({
      id: 'aux-places-labels',
      type: 'symbol',
      source: 'aux-places',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Regular'],
        'text-size': ['match', ['get', 'kind'], 'airbase', 11, 10],
        'text-offset': ['match', ['get', 'kind'], 'region', ['literal', [0, 0]], ['literal', [0.7, 0]]],
        'text-anchor': ['match', ['get', 'kind'], 'region', 'center', 'left'],
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': ['match', ['get', 'kind'], 'airbase', '#FCD34D', '#64748B'],
        'text-halo-color': '#0B0D10',
        'text-halo-width': 1.5,
      },
    });
  }

  /**
   * Застосування налаштувань шарів (межі областей, режим міст та фільтр обраних міст)
   */
  applyLayerSettings({ showOblasts, cityDisplayMode, selectedCities }) {
    this.pendingLayerState = { showOblasts, cityDisplayMode, selectedCities };
    if (!this.map || !this.layersLoaded) return;

    // 1. Межі областей
    if (this.map.getLayer('oblasts-layer')) {
      this.map.setLayoutProperty('oblasts-layer', 'visibility', showOblasts ? 'visible' : 'none');
    }

    // 2. Відображення міст
    const cityLayers = ['cities-labels', 'cities-dots', 'cities-capital-ring'];
    if (cityDisplayMode === 'none') {
      cityLayers.forEach((id) => {
        if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', 'none');
      });
    } else if (cityDisplayMode === 'all') {
      cityLayers.forEach((id) => {
        if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', 'visible');
      });
      if (this.map.getLayer('cities-labels')) this.map.setFilter('cities-labels', null);
      if (this.map.getLayer('cities-dots')) this.map.setFilter('cities-dots', null);
      if (this.map.getLayer('cities-capital-ring')) {
        this.map.setFilter('cities-capital-ring', ['==', ['get', 'isCapital'], true]);
      }
    } else if (cityDisplayMode === 'selected') {
      cityLayers.forEach((id) => {
        if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', 'visible');
      });
      const list = Array.isArray(selectedCities) ? selectedCities : [];
      const filterExpr = ['in', ['get', 'name'], ['literal', list]];
      if (this.map.getLayer('cities-labels')) this.map.setFilter('cities-labels', filterExpr);
      if (this.map.getLayer('cities-dots')) this.map.setFilter('cities-dots', filterExpr);
      if (this.map.getLayer('cities-capital-ring')) {
        this.map.setFilter('cities-capital-ring', [
          'all',
          ['==', ['get', 'isCapital'], true],
          filterExpr,
        ]);
      }
    }
  }

  toggle3D(enable) {
    this.is3D = typeof enable === 'boolean' ? enable : !this.is3D;
    if (!this.map) return this.is3D;

    if (this.is3D) {
      if (this.map.getSource('terrain-dem')) {
        this.map.setTerrain({ source: 'terrain-dem', exaggeration: 1.5 });
      }
      this.map.easeTo({ pitch: 52, bearing: -12, duration: 900 });
    } else {
      this.map.setTerrain(null);
      this.map.easeTo({ pitch: 0, bearing: 0, duration: 900 });
    }
    return this.is3D;
  }

  getCameraState() {
    if (!this.map) return { center: [31.8, 49.0], zoom: 5.1, pitch: 0, bearing: 0 };
    const c = this.map.getCenter();
    return {
      center: [Number(c.lng.toFixed(4)), Number(c.lat.toFixed(4))],
      zoom: Number(this.map.getZoom().toFixed(2)),
      pitch: Number(this.map.getPitch().toFixed(1)),
      bearing: Number(this.map.getBearing().toFixed(1)),
    };
  }

  resize() {
    if (this.map) this.map.resize();
  }

  fitUkraine() {
    if (this.map) {
      this.map.flyTo({
        center: [31.8, 49.0],
        zoom: 5.1,
        pitch: this.is3D ? 52 : 0,
        bearing: this.is3D ? -12 : 0,
        duration: 700,
      });
    }
  }
}
