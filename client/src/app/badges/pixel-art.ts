// Pixel art for the badges. Each icon is 12 by 12; each letter is a color from PALETTE,
// and "." is see-through. The badge frame around it is drawn in code.

export const PALETTE: Record<string, string> = {
  k: '#2a1f4a', // outline
  w: '#ffffff',
  l: '#ded8f0', // light gray
  s: '#a59fc4', // gray
  y: '#ffd447',
  o: '#ff9a3c',
  r: '#ff5a6e',
  m: '#ff8ad8', // pink
  p: '#c4abff', // lavender
  v: '#7c5cd6', // violet
  g: '#3fd68f',
  b: '#5b8cff',
  c: '#8fe3ff', // sky
  n: '#a66d43', // brown
};

export const ICONS: Record<string, string[]> = {
  check: [
    '............',
    '..........kk',
    '.........kgk',
    '........kggk',
    '.......kggk.',
    'kk....kggk..',
    'kgk..kggk...',
    'kggkkggk....',
    '.kgggggk....',
    '..kgggk.....',
    '...kgk......',
    '....k.......',
  ],
  clapper: [
    '............',
    'kkkkkkkkkkkk',
    'kwwkkwwkkwwk',
    'kkkkkkkkkkkk',
    'kkwwkkwwkkwk',
    'kkkkkkkkkkkk',
    'kllllllllllk',
    'klsssssssslk',
    'kllllllllllk',
    'klsssssslllk',
    'kllllllllllk',
    'kkkkkkkkkkkk',
  ],
  tv: [
    '..k.....k...',
    '...k...k....',
    '....k.k.....',
    'kkkkkkkkkkkk',
    'kccbbbbbbbsk',
    'kcbbbbbbbbsk',
    'kbbbbbbbbbsk',
    'kbbbbbbbbbsk',
    'kbbbbbbbbbsk',
    'kkkkkkkkkkkk',
    '.kk......kk.',
    '............',
  ],
  book: [
    '............',
    '.kkkk..kkkk.',
    'kwwwwkkwwwwk',
    'kwllwkkwllwk',
    'kwwwwkkwwwwk',
    'kwllwkkwllwk',
    'kwwwwkkwwwwk',
    'kwllwkkwllwk',
    'kwwwwkkwwwwk',
    'kkkkkvvkkkkk',
    '....kvvk....',
    '.....kk.....',
  ],
  controller: [
    '............',
    '............',
    '.kkkkkkkkkk.',
    'kllllllllllk',
    'kllkllllrllk',
    'klkkkllbllyk',
    'kllkllllgllk',
    'kllllllllllk',
    'klllkkkklllk',
    'kllk....kllk',
    '.kk......kk.',
    '............',
  ],
  squares: [
    'kkkkk..kkkkk',
    'krrrk..kbbbk',
    'krwrk..kbwbk',
    'krrrk..kbbbk',
    'kkkkk..kkkkk',
    '............',
    '............',
    'kkkkk..kkkkk',
    'kgggk..kyyyk',
    'kgwgk..kywyk',
    'kgggk..kyyyk',
    'kkkkk..kkkkk',
  ],
  trophy: [
    '............',
    '.kkkkkkkkkk.',
    'kkwyyyyyyokk',
    'kykwyyyyyoky',
    'kykwyyyyyoky',
    'kkkkwyyyokkk',
    '...kkyyyokk.',
    '.....kyok...',
    '.....kyok...',
    '...kkkkkkk..',
    '...kyyyyyk..',
    '...kkkkkkk..',
  ],
  bubble: [
    '............',
    '.kkkkkkkkkk.',
    'kwwwwwwwwwwk',
    'kwkkkkkkkwwk',
    'kwwwwwwwwwwk',
    'kwkkkkkwwwwk',
    'kwwwwwwwwwwk',
    'kwkkkkkkwwwk',
    'kwwwwwwwwwwk',
    '.kkkwkkkkkk.',
    '...kwk......',
    '...kk.......',
  ],
  heart: [
    '............',
    '..kk....kk..',
    '.krrk..krrk.',
    'krwrrkkrrrrk',
    'krwrrrrrrrrk',
    'krrrrrrrrrrk',
    '.krrrrrrrrk.',
    '..krrrrrrk..',
    '...krrrrk...',
    '....krrk....',
    '.....kk.....',
    '............',
  ],
  loop: [
    '............',
    '....kkkk.k..',
    '..kkggggkgk.',
    '.kggkkkkggk.',
    '.kgk...kgggk',
    'kgk....kkkkk',
    'kgk.........',
    'kgk.....kgk.',
    '.kgk...kgk..',
    '.kggkkkggk..',
    '..kkggggkk..',
    '....kkkk....',
  ],
  star: [
    '.....kk.....',
    '....kyyk....',
    '....kyyk....',
    'kkkkkyykkkkk',
    'kyyyywyyyyyk',
    '.kyyyyyyyyk.',
    '..kyyyyyyk..',
    '..kyyyyyyk..',
    '.kyyykkyyyk.',
    '.kyyk..kyyk.',
    'kyk......kyk',
    'kk........kk',
  ],
  cloud: [
    '............',
    '....kkkk....',
    '..kkllllkk..',
    '.kllllllllk.',
    '.klllllllllk',
    'kllllllllllk',
    'ksssssssssk.',
    '.kkkkkkkkk..',
    '..b...b...b.',
    '.b...b...b..',
    '...b...b....',
    '..b...b.....',
  ],
  popcorn: [
    '..ww.ww.ww..',
    '.wwwwwwwwww.',
    '.wywwywwyww.',
    'kkkkkkkkkkkk',
    'krrwwrrwwrrk',
    '.krrwwrrwwk.',
    '.krrwwrrwwk.',
    '.krrwwrrwwk.',
    '..krwwrrwk..',
    '..krwwrrwk..',
    '..kkkkkkkk..',
    '............',
  ],
  flame: [
    '.....k......',
    '....kok.....',
    '....kook....',
    '...koook..k.',
    '..kooooook.k',
    '.koooyooooko',
    '.kooyyyoook.',
    'kooyywyyook.',
    'kooyywwyook.',
    'kooyyyyyook.',
    '.kooyyyook..',
    '..kkkkkkk...',
  ],
  calendar: [
    '..k....k....',
    'kkkkkkkkkkkk',
    'krrrrrrrrrrk',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwwk',
    'kwkkwkkwkkwk',
    'kwwwwwwwwwwk',
    'kwkkwkkwkkwk',
    'kwwwwwwwwwwk',
    'kwkkwkkwggwk',
    'kwwwwwwwwwwk',
    'kkkkkkkkkkkk',
  ],
  flag: [
    'kk..........',
    'kkkk........',
    'kkgkkk......',
    'kkggggkk....',
    'kkgggwggkk..',
    'kkggggggggk.',
    'kkgggggkk...',
    'kkggkkk.....',
    'kkkk........',
    'kk..........',
    'kk..........',
    'kkkk........',
  ],
  list: [
    '.kkkkkkkkkk.',
    '.kwwwwwwwwk.',
    '.kwvwkkkkwk.',
    '.kwwwwwwwwk.',
    '.kwvwkkkwwk.',
    '.kwwwwwwwwk.',
    '.kwvwkkkkwk.',
    '.kwwwwwwwwk.',
    '.kwvwkkwwwk.',
    '.kwwwwwwwwk.',
    '.kkkkkkkkkk.',
    '............',
  ],
  butterfly: [
    '...k....k...',
    '.kk.k..k.kk.',
    'kmmk.kk.kmmk',
    'kmwmkkkkmwmk',
    'kmmmmkkmmmmk',
    '.kmmmkkmmmk.',
    '.kbbbkkbbbk.',
    'kbbbbkkbbbbk',
    'kbwbk..kbwbk',
    '.kkk....kkk.',
    '............',
    '............',
  ],
  crown: [
    '............',
    '............',
    'k....kk....k',
    'kk..kyyk..kk',
    'kyk.kyyk.kyk',
    'kyykkyykkyyk',
    'kyyyyyyyyyyk',
    'kyyryybyyryk',
    'kyyyyyyyyyyk',
    'kkkkkkkkkkkk',
    '............',
    '............',
  ],
  plug: [
    '...k....k...',
    '...k....k...',
    '..kkkkkkkk..',
    '..kllllllk..',
    '..klsssslk..',
    '..kllllllk..',
    '...kllllk...',
    '....kllk....',
    '.....kk.....',
    '.....kgk....',
    '......kgk...',
    '.......kk...',
  ],
  sakura: [
    '.....kk.....',
    '....kmwk....',
    '.kk.kmmk.kk.',
    'kmwkkmmkkmmk',
    'kmmmmkkmmmmk',
    '.kmmkyykmmk.',
    '..kkyyyykk..',
    '.kmmkyykmmk.',
    'kmmmmkkmmmmk',
    'kmmk.kk.kmmk',
    '.kk......kk.',
    '............',
  ],
  onigiri: [
    '.....kk.....',
    '....kwwk....',
    '....kwwk....',
    '...kwwwlk...',
    '...kwwwlk...',
    '..kwwwwwlk..',
    '..kwwwwwlk..',
    '.kwwkkkkwlk.',
    '.kwwkkkkwlk.',
    'kwwwkkkkwllk',
    'kkkkkkkkkkkk',
    '............',
  ],
  dango: [
    '.....nn.....',
    '....kkkk....',
    '...kmwmmk...',
    '...kmmmmk...',
    '....kkkk....',
    '...kwwwlk...',
    '...kwwllk...',
    '....kkkk....',
    '...kgwggk...',
    '...kggggk...',
    '....kkkk....',
    '.....nn.....',
  ],
  ramen: [
    '...s....s...',
    '..s....s....',
    '...s....s.kn',
    '..s....s.kn.',
    'kkkkkkkkkkkk',
    'kymmmyyyyyyk',
    'kymwmyyywyyk',
    'krrrrrrrrrrk',
    '.krrrrrrrrk.',
    '.krrrrrrrrk.',
    '..kkkkkkkk..',
    '....kkkk....',
  ],
};

// Frame colors: tier 0 is for badges without tiers
const FRAMES = [
  { ring: '#a07cf0', dark: '#6a49c4', light: '#d7c8ff' },
  { ring: '#d08a4c', dark: '#8f5527', light: '#f3c08f' }, // bronze
  { ring: '#c9d1de', dark: '#7d8799', light: '#f4f7fb' }, // silver
  { ring: '#f5c542', dark: '#b8861b', light: '#fff0a8' }, // gold
];
const PRISM = ['#e040b0', '#a066ee', '#5b8cff', '#2fd0c8', '#4be39a', '#ffd447'];
const INSIDE = '#f6f2ff';
const OUTLINE = '#2a1f4a';

export const SIZE = 18;

export interface Run {
  x: number;
  y: number;
  w: number;
  fill: string;
}

// The badge shape: an 18x18 square with its corners cut off, three pixels deep
function frameColor(x: number, y: number, tier: number, tiered: boolean): string | null {
  const cut = (a: number, b: number) => a + b; // distance from a corner, in pixel steps
  const corners = [cut(x, y), cut(SIZE - 1 - x, y), cut(x, SIZE - 1 - y), cut(SIZE - 1 - x, SIZE - 1 - y)];
  const nearest = Math.min(...corners);
  if (nearest < 3) return null; // outside the cut corners
  const edge = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y);
  if (edge === 0 || nearest === 3) return OUTLINE;

  const ring = edge <= 2 || nearest <= 5;
  if (!ring) return INSIDE;

  if (tiered && tier === 4) {
    // Prismatic: the rating colors run around the ring
    const angle = Math.atan2(y - 8.5, x - 8.5) + Math.PI;
    return PRISM[Math.floor((angle / (2 * Math.PI)) * PRISM.length) % PRISM.length];
  }
  const f = FRAMES[tiered ? tier : 0] ?? FRAMES[0];
  // Light on the top-left, dark on the bottom-right, for a little depth
  if (x + y < SIZE - 1 && (edge === 1 || nearest === 4)) return f.light;
  if (x + y > SIZE - 1 && (edge === 2 || nearest === 5)) return f.dark;
  return f.ring;
}

const cache = new Map<string, Run[]>();

// The badge as rows of same-colored runs, ready to draw as SVG rectangles
export function badgeRuns(icon: string, tier: number, tiered: boolean): Run[] {
  const key = `${icon}:${tier}:${tiered}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const art = ICONS[icon] ?? ICONS['star'];
  const runs: Run[] = [];
  for (let y = 0; y < SIZE; y++) {
    let current: Run | null = null;
    for (let x = 0; x < SIZE; x++) {
      let fill = frameColor(x, y, tier, tiered);
      // The icon sits in the middle 12x12
      const ix = x - 3;
      const iy = y - 3;
      if (fill && ix >= 0 && ix < 12 && iy >= 0 && iy < 12) {
        const ch = art[iy]?.[ix] ?? '.';
        if (ch !== '.') fill = PALETTE[ch] ?? fill;
      }
      if (current && current.fill === fill) {
        current.w++;
      } else {
        if (current?.fill) runs.push(current);
        current = fill ? { x, y, w: 1, fill } : null;
      }
    }
    if (current?.fill) runs.push(current);
  }
  cache.set(key, runs);
  return runs;
}
