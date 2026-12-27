/**
 * mapEngine.js — Векторна карта MapLibre GL JS (без API-ключів).
 * Включає нативні GeoJSON-шари міст/аеродромів, базу SNAP_POINTS,
 * 2D/3D режим із рельєфом (terrain) та preserveDrawingBuffer для відеоекспорту.
 */

const WORLD_GEOJSON_URL =
  'https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json';
const UKRAINE_REGIONS_URL =
  'https://raw.githubusercontent.com/geo-data/ukraine-geojson/master/ua-regions.geojson';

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
  // Міста України
  { id: 'kyiv', name: 'Київ', type: 'city', coords: [30.5234, 50.4501] },
  { id: 'vyshhorod', name: 'Вишгород', type: 'city', coords: [30.4878, 50.5844] },
  { id: 'chernihiv', name: 'Чернігів', type: 'city', coords: [31.2893, 51.4982] },
  { id: 'nizhyn', name: 'Ніжин', type: 'city', coords: [31.8861, 51.0461] },
  { id: 'sumy', name: 'Суми', type: 'city', coords: [34.8003, 50.9077] },
  { id: 'konotop', name: 'Конотоп', type: 'city', coords: [33.2089, 51.2403] },
  { id: 'pryluky', name: 'Прилуки', type: 'city', coords: [32.3939, 50.5936] },
  { id: 'poltava', name: 'Полтава', type: 'city', coords: [34.5514, 49.5883] },
  { id: 'kharkiv', name: 'Харків', type: 'city', coords: [36.2304, 49.9935] },
  { id: 'dnipro', name: 'Дніпро', type: 'city', coords: [35.0462, 48.4647] },
  { id: 'zaporizhzhia', name: 'Запоріжжя', type: 'city', coords: [35.1396, 47.8388] },
  { id: 'cherkasy', name: 'Черкаси', type: 'city', coords: [32.0598, 49.4444] },
  { id: 'bila_tserkva', name: 'Біла Церква', type: 'city', coords: [30.1149, 49.7989] },
  { id: 'vinnytsia', name: 'Вінниця', type: 'city', coords: [28.4682, 49.2331] },
  { id: 'zhytomyr', name: 'Житомир', type: 'city', coords: [28.6587, 50.2547] },
  { id: 'korosten', name: 'Коростень', type: 'city', coords: [28.6442, 50.9532] },
  { id: 'rivne', name: 'Рівне', type: 'city', coords: [26.2516, 50.6199] },
  { id: 'lutsk', name: 'Луцьк', type: 'city', coords: [25.3254, 50.7472] },
  { id: 'lviv', name: 'Львів', type: 'city', coords: [24.0297, 49.8397] },
  { id: 'khmelnytskyi', name: 'Хмельницький', type: 'city', coords: [26.9871, 49.4229] },
  { id: 'ternopil', name: 'Тернопіль', type: 'city', coords: [25.5948, 49.5535] },
  { id: 'kropyvnytskyi', name: 'Кропивницький', type: 'city', coords: [32.2623, 48.5079] },
  { id: 'mykolaiv', name: 'Миколаїв', type: 'city', coords: [31.9946, 46.975] },
  { id: 'kherson', name: 'Херсон', type: 'city', coords: [32.6169, 46.6354] },
  { id: 'odesa', name: 'Одеса', type: 'city', coords: [30.7233, 46.4825] },
];

const PLACES_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    ...SNAP_POINTS.filter((p) => p.type === 'city').map((p) => ({
      type: 'Feature',
      properties: { name: p.name, kind: p.id === 'kyiv' ? 'capital' : 'city' },
      geometry: { type: 'Point', coordinates: p.coords },
    })),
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
  }

  onRender(callback) {
    this.onRenderCallback = callback;
  }

  init() {
    this.map = new maplibregl.Map({
      container: this.containerId,
      center: [31.8, 49.3],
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
        glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        sources: {},
        layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#0B0D10' } }],
      },
    });

    this.map.on('load', async () => {
      await this.loadVectorBorders();
      this.setupTerrainSource();
      this.addNativePlacesLayers();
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
      const ukraineFeatures = worldData.features.filter((f) => f.id === 'UKR' || f.properties?.name === 'Ukraine');
      const otherCountries = worldData.features.filter((f) => f.id !== 'UKR' && f.properties?.name !== 'Ukraine');

      this.map.addSource('countries-other', { type: 'geojson', data: { type: 'FeatureCollection', features: otherCountries } });
      this.map.addLayer({ id: 'countries-other-fill', type: 'fill', source: 'countries-other', paint: { 'fill-color': '#14171C' } });
      this.map.addLayer({ id: 'countries-other-border', type: 'line', source: 'countries-other', paint: { 'line-color': '#232830', 'line-width': 0.8 } });

      this.map.addSource('ukraine-country', { type: 'geojson', data: { type: 'FeatureCollection', features: ukraineFeatures } });
      this.map.addLayer({ id: 'ukraine-fill', type: 'fill', source: 'ukraine-country', paint: { 'fill-color': '#1D2229' } });

      try {
        const regRes = await fetch(UKRAINE_REGIONS_URL);
        if (regRes.ok) {
          const regData = await regRes.json();
          this.map.addSource('ukraine-regions', { type: 'geojson', data: regData });
          this.map.addLayer({ id: 'ukraine-regions-line', type: 'line', source: 'ukraine-regions', paint: { 'line-color': '#2C333E', 'line-width': 0.8 } });
        }
      } catch (e) {
        console.warn('Області України не завантажились:', e);
      }

      this.map.addLayer({ id: 'ukraine-border', type: 'line', source: 'ukraine-country', paint: { 'line-color': '#A0AAB8', 'line-width': 1.5 } });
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
    if (!this.map) return { center: [31.8, 49.3], zoom: 5.1, pitch: 0, bearing: 0 };
    const c = this.map.getCenter();
    return {
      center: [Number(c.lng.toFixed(4)), Number(c.lat.toFixed(4))],
      zoom: Number(this.map.getZoom().toFixed(2)),
      pitch: Number(this.map.getPitch().toFixed(1)),
      bearing: Number(this.map.getBearing().toFixed(1)),
    };
  }

  addNativePlacesLayers() {
    this.map.addSource('places', { type: 'geojson', data: PLACES_GEOJSON });

    this.map.addLayer({
      id: 'places-capital-ring',
      type: 'circle',
      source: 'places',
      filter: ['==', ['get', 'kind'], 'capital'],
      paint: { 'circle-radius': 8, 'circle-color': 'rgba(255,255,255,0.12)', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#FFFFFF' },
    });

    this.map.addLayer({
      id: 'places-points',
      type: 'circle',
      source: 'places',
      filter: ['!=', ['get', 'kind'], 'region'],
      paint: {
        'circle-radius': ['match', ['get', 'kind'], 'capital', 4, 'airbase', 4.5, 2.6],
        'circle-color': ['match', ['get', 'kind'], 'capital', '#FFFFFF', 'airbase', '#F59E0B', '#CBD5E1'],
        'circle-stroke-width': 1,
        'circle-stroke-color': '#0B0D10',
      },
    });

    this.map.addLayer({
      id: 'places-labels',
      type: 'symbol',
      source: 'places',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Open Sans Semibold', 'Arial Unicode MS Regular'],
        'text-size': ['match', ['get', 'kind'], 'capital', 13, 'region', 10, 'airbase', 11, 10.5],
        'text-offset': ['match', ['get', 'kind'], 'region', ['literal', [0, 0]], ['literal', [0.8, 0]]],
        'text-anchor': ['match', ['get', 'kind'], 'region', 'center', 'left'],
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': ['match', ['get', 'kind'], 'capital', '#FFFFFF', 'airbase', '#FCD34D', 'region', '#64748B', '#CBD5E1'],
        'text-halo-color': '#0B0D10',
        'text-halo-width': 1.5,
      },
    });
  }

  resize() {
    if (this.map) this.map.resize();
  }

  fitUkraine() {
    if (this.map) {
      this.map.flyTo({
        center: [31.8, 49.3],
        zoom: 5.1,
        pitch: this.is3D ? 52 : 0,
        bearing: this.is3D ? -12 : 0,
        duration: 700,
      });
    }
  }
}
