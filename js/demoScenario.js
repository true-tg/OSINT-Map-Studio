/**
 * demoScenario.js — Тестовий сценарій повітряної атаки (22–23 грудня 2026)
 * Час задається у хвилинах від початку доби:
 * 22:45 = 1365, 23:00 = 1380, 00:00 = 1440, 00:30 = 1470
 */

export const DEMO_SCENARIO = {
  title: 'Комбінований удар по Україні',
  date: '22–23 грудня 2026',
  startMinute: 1365, // 22:45
  endMinute: 1475,   // 00:35

  // Динамічні субтитри по часу
  subtitles: [
    {
      start: 1365,
      end: 1378,
      text: '22:45. У повітрі зафіксовано групу Ту-22М3 над Курською обл. та рух БпЛА «Shahed» з півдня.',
    },
    {
      start: 1378,
      end: 1396,
      text: '22:58. Три Ту-22М3 здійснюють пуски КР Х-22/32 у напрямку Києва та Вишгорода.',
    },
    {
      start: 1396,
      end: 1418,
      text: '23:16. Серія балістичних пусків 48Н6 / Іскандер-М з Брянської та Курської областей по Києву.',
    },
    {
      start: 1418,
      end: 1442,
      text: '23:38. Пуск гіперзвукових ГКР 3М22 «Циркон» та ПКР П-800 «Онікс» з території Криму.',
    },
    {
      start: 1442,
      end: 1475,
      text: '00:02. Зліт Ту-160 та підліт крилатих ракет Х-101 через Полтавщину і Черкащину.',
    },
  ],

  // Наземні пускові установки
  launchers: [
    {
      id: 'pu_bastion_crimea',
      label: 'ПУ БРК «Бастіон-П»',
      launchLabel: 'ГКР 3М22 «Циркон» х2',
      coords: [33.55, 45.35],
      activeFrom: 1410,
      activeUntil: 1460,
      launchWindow: [1418, 1435],
    },
    {
      id: 'pu_s400_bryansk',
      label: 'ЗРК С-400 / Іскандер',
      launchLabel: 'БР 48Н6 х6',
      coords: [34.36, 52.8],
      activeFrom: 1385,
      activeUntil: 1440,
      launchWindow: [1396, 1412],
    },
  ],

  // Стратегічна / тактична авіація
  aircraft: [
    {
      id: 'ac_tu22_group',
      label: 'Ту-22М3 х3',
      launchLabel: 'КР Х-22/32 х3',
      logTime: '22:45',
      base: 'АЕ «Оленья»',
      startTime: 1365,
      endTime: 1435,
      launchWindow: [1378, 1394],
      waypoints: [
        [39.8, 53.5],
        [37.2, 52.3],
        [35.4, 51.6],
        [37.5, 50.8],
        [40.5, 50.2],
      ],
    },
    {
      id: 'ac_tu160_group',
      label: 'Ту-160 х3',
      launchLabel: 'КР Х-101 х6',
      logTime: '00:02',
      base: 'АЕ «Українка»',
      startTime: 1430,
      endTime: 1475,
      launchWindow: [1442, 1462],
      waypoints: [
        [46.2, 51.5],
        [43.8, 50.4],
        [41.5, 49.4],
        [42.8, 48.0],
      ],
    },
  ],

  // Ракети та БпЛА
  missiles: [
    // БпЛА «Shahed» з півдня та півночі
    {
      id: 'm_shahed_south',
      type: 'shahed',
      count: 6,
      spread: 0.75,
      staggerMinutes: 1.5,
      startTime: 1366,
      endTime: 1445,
      fadeOutMinutes: 10,
      waypoints: [
        [33.8, 46.2],
        [32.4, 47.7],
        [31.9, 49.0],
        [30.52, 50.45],
      ],
    },
    // КР Х-22/32 по Києву та Вишгороду
    {
      id: 'm_kh22_kyiv',
      type: 'kh22',
      count: 3,
      spread: 0.35,
      staggerMinutes: 0.4,
      startTime: 1378,
      endTime: 1390,
      fadeOutMinutes: 14,
      waypoints: [
        [36.2, 52.0],
        [33.6, 51.4],
        [31.5, 50.9],
        [30.48, 50.58], // Вишгород / Київ
      ],
    },
    // Балістика 48Н6 / Іскандер-М
    {
      id: 'm_ballistic_kyiv',
      type: 'ballistic48n6',
      count: 6,
      spread: 0.45,
      arcOffset: 0.65,
      staggerMinutes: 0.35,
      startTime: 1396,
      endTime: 1403,
      fadeOutMinutes: 12,
      waypoints: [
        [34.36, 52.8],
        [30.52, 50.45], // Київ
      ],
    },
    // ГКР «Циркон» з Криму
    {
      id: 'm_zircon_crimea',
      type: 'zircon',
      count: 2,
      spread: 0.25,
      arcOffset: -0.4,
      staggerMinutes: 0.4,
      startTime: 1418,
      endTime: 1425,
      fadeOutMinutes: 14,
      waypoints: [
        [33.55, 45.35],
        [30.52, 50.45], // Київ
      ],
    },
    // ПКР П-800 «Онікс» на Одесу
    {
      id: 'm_onyx_odesa',
      type: 'onyx',
      count: 3,
      spread: 0.3,
      staggerMinutes: 0.3,
      startTime: 1420,
      endTime: 1428,
      fadeOutMinutes: 12,
      waypoints: [
        [33.55, 45.35],
        [32.1, 45.8],
        [30.72, 46.48], // Одеса
      ],
    },
    // КР Х-101 через Полтавщину та Черкащину
    {
      id: 'm_kh101_wave',
      type: 'kh101',
      count: 6,
      spread: 0.65,
      staggerMinutes: 0.45,
      startTime: 1442,
      endTime: 1464,
      fadeOutMinutes: 14,
      waypoints: [
        [41.5, 49.4],
        [36.8, 49.2],
        [34.55, 49.59],
        [32.06, 49.44],
        [30.52, 50.45],
      ],
    },
  ],
};
