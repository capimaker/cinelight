// Catálogo de elementos disponibles en la biblioteca.
// Cada entrada: id (usado por la fábrica de assets), nombre visible e icono.

export const CATALOG = [
  {
    category: 'Cámaras',
    items: [
      { id: 'cam-komodo',  name: 'RED Komodo-X',     icon: '🎥' },
      { id: 'cam-alexa',   name: 'ARRI Alexa 35',    icon: '🎥' },
      { id: 'cam-pyxis6',  name: 'BM PYXIS 6K',      icon: '🎥' },
      { id: 'cam-pyxis12', name: 'BM PYXIS 12K',     icon: '🎥' },
    ],
  },
  {
    category: 'Aputure',
    items: [
      { id: 'ap-1200d',     name: 'LS 1200d Pro',       icon: '🔆' },
      { id: 'ap-600d',      name: 'LS 600d Pro',        icon: '🔆' },
      { id: 'ap-300x',      name: 'LS 300x bicolor',    icon: '🔅' },
      { id: 'ap-nova',      name: 'Nova P300c RGB',     icon: '🟥' },
      { id: 'ap-dome',      name: 'COB + Light Dome',   icon: '💡' },
      { id: 'ap-lantern',   name: 'COB + Lantern 90',   icon: '🏮' },
      { id: 'ap-spotlight', name: 'Spotlight Max',      icon: '🎯' },
      { id: 'ap-mc',        name: 'MC Pro RGB',         icon: '🔋' },
    ],
  },
  {
    category: 'amaran',
    items: [
      { id: 'am-200x', name: 'COB 200x S',       icon: '🔆' },
      { id: 'am-t4c',  name: 'T4c tubo RGB',     icon: '🪄' },
      { id: 'am-f22c', name: 'F22c panel flex',  icon: '🟧' },
    ],
  },
  {
    category: 'Luces clásicas',
    items: [
      { id: 'fresnel',    name: 'Fresnel tungsteno', icon: '🔦' },
      { id: 'softbox',    name: 'Softbox',           icon: '💡' },
      { id: 'ledtube',    name: 'Tubo LED',          icon: '🪄' },
      { id: 'chinaball',  name: 'China ball',        icon: '🏮' },
      { id: 'parcan',     name: 'PAR / Spot duro',   icon: '🔆' },
      { id: 'sun',        name: 'Sol / HMI',         icon: '☀️' },
      { id: 'practical',  name: 'Lámpara de pie',    icon: '🛋️' },
    ],
  },
  {
    category: 'Control de luz · Grip',
    items: [
      { id: 'flag',        name: 'Bandera negra',     icon: '🏴' },
      { id: 'floppy',      name: 'Floppy 4×4',        icon: '⬛' },
      { id: 'diff-frame',  name: 'Marco difusión 4×4', icon: '⬜' },
      { id: 'butterfly',   name: 'Butterfly 6×6',     icon: '🦋' },
      { id: 'reflector5',  name: 'Reflector 5-en-1',  icon: '🪞' },
      { id: 'polyboard',   name: 'Poly bounce',       icon: '📄' },
      { id: 'cstand',      name: 'C-Stand + bandera', icon: '🚩' },
      { id: 'sandbag',     name: 'Saco de arena',     icon: '🧳' },
    ],
  },
  {
    category: 'Set de rodaje',
    items: [
      { id: 'director-chair', name: 'Silla de director', icon: '🪑' },
      { id: 'video-village',  name: 'Video village',     icon: '📺' },
      { id: 'dolly',          name: 'Dolly con vías',    icon: '🛤️' },
      { id: 'boom-mic',       name: 'Pértiga + micro',   icon: '🎙️' },
    ],
  },
  {
    category: 'Personajes',
    items: [
      { id: 'actor-a', name: 'Actor A',  icon: '🧍', color: 0x4f8cff },
      { id: 'actor-b', name: 'Actor B',  icon: '🧍', color: 0xff7a4f },
      { id: 'actor-c', name: 'Actor C',  icon: '🧍', color: 0x6fd66f },
      { id: 'actor-sitting', name: 'Actor sentado', icon: '🪑', color: 0xc77aff },
    ],
  },
  {
    category: 'Decorado',
    items: [
      { id: 'wall',        name: 'Pared',           icon: '🧱' },
      { id: 'wall-door',   name: 'Pared + puerta',  icon: '🚪' },
      { id: 'wall-window', name: 'Pared + ventana', icon: '🪟' },
      { id: 'column',      name: 'Columna',         icon: '🏛️' },
      { id: 'streetlamp',  name: 'Farola',          icon: '🛣️' },
      { id: 'bench',       name: 'Banco',           icon: '🪑' },
      { id: 'car',         name: 'Coche',           icon: '🚗' },
    ],
  },
  {
    category: 'Atrezo',
    items: [
      { id: 'table',     name: 'Mesa',        icon: '🟫' },
      { id: 'chair',     name: 'Silla',       icon: '🪑' },
      { id: 'sofa',      name: 'Sofá',        icon: '🛋️' },
      { id: 'bed',       name: 'Cama',        icon: '🛏️' },
      { id: 'shelf',     name: 'Estantería',  icon: '📚' },
      { id: 'rug',       name: 'Alfombra',    icon: '🟥' },
      { id: 'tv',        name: 'TV + mueble', icon: '📺' },
      { id: 'applebox',  name: 'Apple box',   icon: '📦' },
      { id: 'plant',     name: 'Planta',      icon: '🪴' },
    ],
  },
];

// Objetivos disponibles (mm) y sensores (altura útil en mm para encuadre 16:9).
export const FOCAL_LENGTHS = [12, 14, 16, 18, 21, 25, 27, 32, 35, 40, 50, 65, 75, 85, 100, 135];

export const SENSORS = {
  'ff':   { name: 'Full Frame (36×20.3)', height: 20.25 },
  's35':  { name: 'Super 35 (24.9×14)',   height: 14.0 },
  'mft':  { name: 'Micro 4/3 (17.3×9.7)', height: 9.73 },
};

// Entornos disponibles (implementados en environments.js).
export const ENVIRONMENT_LIST = [
  { id: 'studio',   name: '🎬 Estudio' },
  { id: 'city',     name: '🌃 Ciudad (noche)' },
  { id: 'park',     name: '🌳 Parque' },
  { id: 'mountain', name: '🌲 Bosque' },
  { id: 'beach',    name: '🏖️ Playa' },
];
