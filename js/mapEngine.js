const WORLD_GEOJSON_URL =
'https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json';
const UKRAINE_REGIONS_URL =
'https://raw.githubusercontent.com/geo-data/ukraine-geojson/master/ua-regions.geojson';

const PLACES_GEOJSON = {
type: 'FeatureCollection',
features: [
{ type: 'Feature', properties: { name: 'Київ', kind: 'capital' }, geometry: { type: 'Point', coordinates: [30.5234, 50.4501] } },
{ type: 'Feature', properties: { name: 'Вишгород', kind: 'city' }, geometry: { type: 'Point', coordinates: [30.4878, 50.5844] } },
{ type: 'Feature', properties: { name: 'Чернігів', kind: 'city' }, geometry: { type: 'Point', coordinates: [31.2893, 51.4982] } },
{ type: 'Feature', properties: { name: 'Ніжин', kind: 'city' }, geometry: { type: 'Point', coordinates: [31.8861, 51.0461] } },
{ type: 'Feature', properties: { name: 'Суми', kind: 'city' }, geometry: { type: 'Point', coordinates: [34.8003, 50.9077] } },
{ type: 'Feature', properties: { name: 'Конотоп', kind: 'city' }, geometry: { type: 'Point', coordinates: [33.2089, 51.2403] } },
{ type: 'Feature', properties: { name: 'Прилуки', kind: 'city' }, geometry: { type: 'Point', coordinates: [32.3939, 50.5936] } },
{ type: 'Feature', properties: { name: 'Полтава', kind: 'city' }, geometry: { type: 'Point', coordinates: [34.5514, 49.5883] } },
{ type: 'Feature', properties: { name: 'Харків', kind: 'city' }, geometry: { type: 'Point', coordinates: [36.2304, 49.9935] } },
{ type: 'Feature', properties: { name: 'Дніпро', kind: 'city' }, geometry: { type: 'Point', coordinates: [35.0462, 48.4647] } },
{ type: 'Feature', properties: { name: 'Запоріжжя', kind: 'city' }, geometry: { type: 'Point', coordinates: [35.1396, 47.8388] } },
{ type: 'Feature', properties: { name: 'Черкаси', kind: 'city' }, geometry: { type: 'Point', coordinates: [32.0598, 49.4444] } },
{ type: 'Feature', properties: { name: 'Біла Церква', kind: 'city' }, geometry: { type: 'Point', coordinates: [30.1149, 49.7989] } },
{ type: 'Feature', properties: { name: 'Вінниця', kind: 'city' }, geometry: { type: 'Point', coordinates: [28.4682, 49.2331] } },
{ type: 'Feature', properties: { name: 'Житомир', kind: 'city' }, geometry: { type: 'Point', coordinates: [28.6587, 50.2547] } },
{ type: 'Feature', properties: { name: 'Коростень', kind: 'city' }, geometry: { type: 'Point', coordinates: [28.6442, 50.9532] } },
{ type: 'Feature', properties: { name: 'Рівне', kind: 'city' }, geometry: { type: 'Point', coordinates: [26.2516, 50.6199] } },
{ type: 'Feature', properties: { name: 'Луцьк', kind: 'city' }, geometry: { type: 'Point', coordinates: [25.3254, 50.7472] } },
{ type: 'Feature', properties: { name: 'Львів', kind: 'city' }, geometry: { type: 'Point', coordinates: [24.0297, 49.8397] } },
{ type: 'Feature', properties: { name: 'Хмельницький', kind: 'city' }, geometry: { type: 'Point', coordinates: [26.9871, 49.4229] } },
{ type: 'Feature', properties: { name: 'Тернопіль', kind: 'city' }, geometry: { type: 'Point', coordinates: [25.5948, 49.5535] } },
{ type: 'Feature', properties: { name: 'Кропивницький', kind: 'city' }, geometry: { type: 'Point', coordinates: [32.2623, 48.5079] } },
{ type: 'Feature', properties: { name: 'Миколаїв', kind: 'city' }, geometry: { type: 'Point', coordinates: [31.9946, 46.975] } },
{ type: 'Feature', properties: { name: 'Херсон', kind: 'city' }, geometry: { type: 'Point', coordinates: [32.6169, 46.6354] } },
{ type: 'Feature', properties: { name: 'Одеса', kind: 'city' }, geometry: { type: 'Point', coordinates: [30.7233, 46.4825] } },
{ type: 'Feature', properties: { name: 'БРЯНСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [34.3637, 53.2436] } },
{ type: 'Feature', properties: { name: 'КУРСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [36.1926, 51.7304] } },
{ type: 'Feature', properties: { name: 'БЄЛГОРОДСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [36.5873, 50.5954] } },
{ type: 'Feature', properties: { name: 'РОСТОВСЬКА ОБЛ.', kind: 'region' }, geometry: { type: 'Point', coordinates: [39.7015, 47.2357] } },
{ type: 'Feature', properties: { name: 'ВОЛОГДА', kind: 'region' }, geometry: { type: 'Point', coordinates: [39.8915, 59.2205] } },
{ type: 'Feature', properties: { name: 'АЕ «Оленья»', kind: 'airbase' }, geometry: { type: 'Point', coordinates: [33.4653, 68.1517] } },
{ type: 'Feature', properties: { name: 'АЕ «Енгельс-2»', kind: 'airbase' }, geometry: { type: 'Point', coordinates: [46.2089, 51.4831] } },
{ type: 'Feature', properties: { name: 'АЕ «Українка»', kind: 'airbase' }, geometry: { type: 'Point', coordinates: [128.4319, 51.1706] } },
],
};

// Єдина база точок прив'язки (Snapping) для малювання та редагування вузлів
export const SNAP_POINTS = [
...PLACES_GEOJSON.features.map((f, idx) => ({
id: place_${idx},
name: f.properties.name,
type: f.properties.kind === 'airbase' ? 'airfield' : 'city',
coords: f.geometry.coordinates,
})),
{ id: 'launch_chauda', name: 'Мис Чауда (Крим)', type: 'airfield', coords: [35.8333, 45.0083] },
{ id: 'launch_black_sea', name: 'Чорне море (Новоросійськ)', type: 'airfield', coords: [37.7686, 44.65] },
{ id: 'launch_caspian', name: 'Каспійське море (район пуску)', type: 'airfield', coords: [48.5, 44.2] },
{ id: 'launch_kursk_border', name: 'Курська обл. (прикордоння)', type: 'airfield', coords: [35.3, 51.55] },
{ id: 'launch_primorsko', name: 'Приморсько-Ахтарськ', type: 'airfield', coords: [38.1814, 46.045] },
];

export class MapEngine {
constructor(containerId) {
this.containerId = containerId;
this.map = null;
this.onRenderCallback = null;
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
maxZoom: 12.0,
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

resize() { if (this.map) this.map.resize(); }
fitUkraine() { if (this.map) this.map.flyTo({ center: [31.8, 49.3], zoom: 5.1, duration: 700 }); }
}
