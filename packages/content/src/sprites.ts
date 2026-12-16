/**
 * Original pixel-art sprites for the sky theme (§9), as a palette plus string grids: one
 * character per pixel, `.` transparent. The web app pre-renders these once (canvas scene) or
 * turns them into SVG (HTML UI). Everything that draws a sprite goes through its id and frame
 * index, so a PNG sprite sheet with the same ids and frame counts can replace the grids later.
 */
import type { Outcome } from '@anqa/shared';

export type SpriteId = 'player' | Outcome;

export interface SpriteDef {
  /** Cell width and height of every frame. */
  width: number;
  height: number;
  palette: Readonly<Record<string, string>>;
  /** One grid per animation frame; each row is a string of `width` palette keys or `.`. */
  frames: ReadonlyArray<ReadonlyArray<string>>;
}

const BLANK = '................';

/** The climbing ember-bird: frames are wings up, level (also the glide pose), down. */
const PLAYER_BODY_TAIL = [
  '.offfffffffrroo.',
  '..orwwfffffrryo.',
  '...orwwfffrro.yo',
  '....oorrrroo..yo',
  '......oooo....o.',
  BLANK,
  BLANK,
  BLANK,
];

const player: SpriteDef = {
  width: 16,
  height: 16,
  palette: { o: '#2a0e1a', r: '#e2474b', f: '#ff8a3d', y: '#ffd166', w: '#fff3c4', e: '#120308' },
  frames: [
    [
      BLANK,
      '........oo......',
      '.......oyyo.....',
      '......oyffo.....',
      '......oyfro.....',
      '..ooo.oyfro.....',
      '.offeooyro......',
      'yyfffooyroooo...',
      ...PLAYER_BODY_TAIL,
    ],
    [
      BLANK,
      BLANK,
      BLANK,
      BLANK,
      BLANK,
      '..ooo...........',
      '.offeo.oooooo...',
      'yyfffooyyfffro..',
      ...PLAYER_BODY_TAIL,
    ],
    [
      BLANK,
      BLANK,
      BLANK,
      BLANK,
      BLANK,
      '..ooo...........',
      '.offeo..........',
      'yyfffoooooooo...',
      '.offfffffffrroo.',
      '..orwwfffoyrryo.',
      '...orwwfoyfro.yo',
      '....oorofyro..yo',
      '.......oyro...o.',
      '........oo......',
      BLANK,
      BLANK,
    ],
  ],
};

/** حمامة: round, pale, small pink beak. */
const common: SpriteDef = {
  width: 16,
  height: 16,
  palette: { o: '#2b2d42', w: '#eef1f7', g: '#b8bfd0', d: '#7d869c', b: '#e89aa6', e: '#14141f' },
  frames: [
    [
      BLANK,
      '..........oo....',
      '.........owwo...',
      '........owwgo...',
      '.......owwwgo...',
      '...oo..owwgo....',
      '..owwo.owwgo....',
      '.oewwwoowgo.....',
      'bbwwwwwwwwoooo..',
      '.owwwwwwwwwwwwo.',
      '..owwwwwwwwggdo.',
      '...owwwwwwgdoo..',
      '....ooggggoo....',
      '......oooo......',
      BLANK,
      BLANK,
    ],
  ],
};

/** عصفور: small, brown, barred wing, perky tail. */
const familiar: SpriteDef = {
  width: 16,
  height: 16,
  palette: {
    o: '#2b1d14',
    b: '#a0703f',
    d: '#5e3a1f',
    l: '#e0c08f',
    w: '#f3e6cf',
    k: '#3b2a1e',
    e: '#0d0d0d',
  },
  frames: [
    [
      BLANK,
      BLANK,
      BLANK,
      '.....oooo.......',
      '....obbbbo......',
      '...oebbbbbo.....',
      '..kowwbbdbbo...o',
      '...owwlbdbdbo.od',
      '...owllbdbdbbodo',
      '...owlllbdbdbdo.',
      '....owllllbbbo..',
      '.....oollllloo..',
      '.......ooooo....',
      '........o..o....',
      BLANK,
      BLANK,
    ],
  ],
};

/** صقر: slate back, barred cream chest, dark moustache, swept wings. */
const rare: SpriteDef = {
  width: 16,
  height: 16,
  palette: {
    o: '#1c2230',
    s: '#5b6f8f',
    l: '#93a7c4',
    c: '#efe4cc',
    k: '#8a7a5c',
    y: '#f2c14e',
    e: '#0d0d0d',
    m: '#2a3142',
  },
  frames: [
    [
      BLANK,
      '...........oo...',
      '..........osso..',
      '.........oslso..',
      '........osllso..',
      '..ooo..oslsso...',
      '.osseo.oslso....',
      'yymscsooslo.....',
      '.omcccssssoo....',
      '..ockckcssssoo..',
      '...occkcsslssoo.',
      '....occcssslloso',
      '.....oooossoo.oo',
      '........oo......',
      BLANK,
      BLANK,
    ],
  ],
};

/** نسر: broad dark wings raised, white head, heavy yellow hooked beak, white tail. */
const gem: SpriteDef = {
  width: 16,
  height: 16,
  palette: {
    o: '#1a120c',
    b: '#5a3a22',
    d: '#3a2414',
    h: '#f5f1e8',
    g: '#cfc6b4',
    y: '#f2b632',
    e: '#2a1a00',
  },
  frames: [
    [
      BLANK,
      '.o.o.......o.o.o',
      '.obobo....obobo.',
      '..obbbo..obbbo..',
      '..obdbbo.obdbo..',
      '...obdbbobdbbo..',
      '....obdbbbbbo...',
      '..oooobbbbbo....',
      '.ohhhobbbbbbo...',
      'yyehhhobbbbbbo..',
      'yoyghhobbbbbdo..',
      '.o.oggobbbbdo...',
      '....oooobbdoo...',
      '.......ohhhho...',
      '........oooo....',
      BLANK,
    ],
  ],
};

/** عنقاء: flame crest, gold and red plumage, long trailing plumes. */
const legend: SpriteDef = {
  width: 16,
  height: 16,
  palette: { o: '#3a0d0a', r: '#d7263d', f: '#f46036', y: '#ffc93c', w: '#fff1a8', e: '#1a0505' },
  frames: [
    [
      '....y.y.........',
      '...yfy.y.....y..',
      '...orfo.....yfy.',
      '..orrrfo...yffo.',
      '.oerrffo..yfrro.',
      'yyorffwo.yfrro..',
      '.oorfwwoofrro...',
      '...orfwwfffro...',
      '...orffwwffro...',
      '....orfffwfroo..',
      '.....orrfffffoo.',
      '......oorrfyyyfo',
      '........oofy.yff',
      '..........fy..yf',
      '...........y...y',
      BLANK,
    ],
  ],
};

/** Hourglass for a prompt that ran out of time. */
const timeout: SpriteDef = {
  width: 16,
  height: 16,
  palette: { o: '#1d2333', g: '#9fb0cc', s: '#e8c27a', f: '#8a6a4a' },
  frames: [
    [
      BLANK,
      '..ffffffffffff..',
      '...oggggggggo...',
      '...ogssssssgo...',
      '....ogssssgo....',
      '.....ogssgo.....',
      '......ogso......',
      '.......oo.......',
      '......ogso......',
      '.....oggsgo.....',
      '....oggssggo....',
      '...ogssssssgo...',
      '...oooooooooo...',
      '..ffffffffffff..',
      BLANK,
      BLANK,
    ],
  ],
};

export const SPRITES: Readonly<Record<SpriteId, SpriteDef>> = {
  player,
  common,
  familiar,
  rare,
  gem,
  legend,
  timeout,
};

/** Player frame indexes. */
export const PLAYER_FRAME = { up: 0, level: 1, down: 2 } as const;
