import { MAX_ALTITUDE, ZONE_IDS, zoneWeights, type ZoneId } from '@anqa/shared';
import { PLAYER_FRAME, type SpriteId } from '@anqa/content/sprites';
import {
  AURORA_ALPHA,
  AURORA_COLORS,
  CLOUD_ALPHA_BEHIND_CONTENT,
  CLOUD_LIGHT,
  CLOUD_SHADE,
  HORIZON_GLOW,
  HORIZON_GLOW_ALPHA,
  OUTCOME_COLOR,
  SHIMMER_ALPHA,
  ZONE_SKY,
  hexToRgb,
} from '@anqa/content/theme';
import { makeCanvas, type SpriteAtlas } from './atlas';
import { birdY, clamp01, easeOutCubic, riseAltitude } from './motion';

/** CSS pixels per scene pixel: the scene renders small and is scaled up pixelated. */
export const PIXEL = 3;
/** Scene pixels the nearest cloud layer scrolls per metre climbed. */
const SCROLL_PER_M = 0.25;
const CLOUD_LAYERS = [
  { parallax: 0.2, alpha: 0.28, count: 4, scale: 0.6, drift: 1.5 },
  { parallax: 0.5, alpha: 0.42, count: 3, scale: 0.85, drift: 3 },
  { parallax: 1, alpha: 0.6, count: 3, scale: 1.15, drift: 5 },
];
/** Width of the content column in CSS pixels (`max-w-md` on <main>). */
const CONTENT_COLUMN_PX = 448;
const STAR_COUNT = 120;
/** Frame interval on low-end devices (about 30 fps). */
const LOW_END_FRAME_MS = 1000 / 30;

/** What each zone puts in the sky (§9.1); blended across borders by `zoneWeights`. */
const ZONE_LOOK: Readonly<
  Record<
    ZoneId,
    {
      clouds: number;
      stars: number;
      shooting: number;
      aurora: number;
      embers: number;
      glow: number;
    }
  >
> = {
  clouds: { clouds: 1, stars: 0, shooting: 0, aurora: 0, embers: 0, glow: 1 },
  heights: { clouds: 0.35, stars: 0.3, shooting: 0, aurora: 0, embers: 0, glow: 0 },
  stars: { clouds: 0.06, stars: 1, shooting: 1, aurora: 0, embers: 0, glow: 0 },
  throne: { clouds: 0, stars: 0.85, shooting: 0.3, aurora: 1, embers: 1, glow: 0 },
};
type Look = (typeof ZONE_LOOK)[ZoneId] & { top: string; bottom: string };

const EMBER_MOTE_COLORS = ['#ffb238', '#f2702f', '#fff1a8'];
/** Pixel bursts on rare reveals: the Anqa's embers, and a shorter violet spray for a gem. */
const BURSTS = {
  legend: {
    colors: ['#ffc93c', '#f46036', '#fff1a8', '#d7263d'],
    phone: 36,
    wide: 60,
    life: [0.7, 1.4],
    speed: [15, 55],
  },
  gem: {
    colors: ['#d39bff', '#f1dcff', '#a46de0'],
    phone: 20,
    wide: 32,
    life: [0.4, 0.8],
    speed: [12, 40],
  },
} as const;

/** Length of the Anqa sequence and of the gem twinkle, in seconds (§9.1). */
const MOMENT_S = { legend: 1.2, gem: 0.6 } as const;
/** How long the reduced-motion "brighter sky" stays after a reveal. */
const STILL_MS = 3000;
/** Half-width of the Anqa shimmer column, in scene pixels. */
const SHIMMER_HALF = 5;

/** Special moments the scene can play; solo and party screens trigger the same ones. */
export type SceneMoment = 'legend' | 'gem' | 'zone-crossing';

/** Another player's bird (party rooms): drawn at its own altitude, marked with its colour. */
export interface OtherBird {
  altitude: number;
  color: string;
  sprite: SpriteId;
}
/** Horizontal positions (fractions of the width) of up to four other birds. */
const OTHER_X = [0.5, 0.66, 0.82, 0.14];

interface Cloud {
  x: number;
  y: number;
  sprite: HTMLCanvasElement;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}
interface Rise {
  from: number;
  target: number;
  shown: number;
  t: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const mod = (a: number, n: number) => ((a % n) + n) % n;
const rgb = ([r, g, b]: number[]) => `rgb(${Math.round(r!)},${Math.round(g!)},${Math.round(b!)})`;

/** The sky at an altitude: zone colors and features, weighted by `zoneWeights`. */
function lookAt(meters: number): Look {
  const w = zoneWeights(meters);
  const sum = (f: (id: ZoneId) => number) => ZONE_IDS.reduce((s, id) => s + w[id] * f(id), 0);
  const color = (pick: (id: ZoneId) => string) =>
    rgb([0, 1, 2].map((i) => sum((id) => hexToRgb(pick(id))[i]!)));
  return {
    top: color((id) => ZONE_SKY[id].top),
    bottom: color((id) => ZONE_SKY[id].bottom),
    clouds: sum((id) => ZONE_LOOK[id].clouds),
    stars: sum((id) => ZONE_LOOK[id].stars),
    shooting: sum((id) => ZONE_LOOK[id].shooting),
    aurora: sum((id) => ZONE_LOOK[id].aurora),
    embers: sum((id) => ZONE_LOOK[id].embers),
    glow: sum((id) => ZONE_LOOK[id].glow),
  };
}

/** A soft two-tone pixel cloud built from overlapping circles. */
function cloudSprite(scale: number): HTMLCanvasElement {
  const w = Math.round(rand(22, 38) * scale);
  const h = Math.round(rand(8, 12) * scale);
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const puffs = Array.from({ length: 5 }, (_, i) => ({
    x: (w * (i + 0.5)) / 5 + rand(-2, 2),
    y: h * rand(0.45, 0.65),
    r: h * rand(0.3, 0.5),
  }));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = puffs.some((p) => (x - p.x) ** 2 + (y - p.y) ** 2 <= p.r ** 2);
      if (!inside || y >= h - 1) continue;
      ctx.fillStyle = y > h * 0.62 ? CLOUD_SHADE : CLOUD_LIGHT;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/** True on devices likely to struggle at 60 fps (few cores or little memory). */
function isLowEnd(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
}

/**
 * The sky behind the play screens (§9, §9.1). Everything is derived from the local altitude:
 * the zone palette, clouds, stars, shooting stars, the throne aurora and embers, blended across
 * zone borders. Draws the local bird and up to four other birds (party rooms), and plays
 * special moments on request. Plain canvas 2D, no game library. With reduced motion it draws
 * a single static frame per change and no particles.
 */
export class SkyEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private raf = 0;
  private last = 0;
  private lastDraw = 0;
  private time = 0;
  private running = false;
  private readonly minFrameMs: number;
  /** The local bird; the camera (and so the sky) follows it more slowly. */
  private bird: Rise = { from: 0, target: 0, shown: 0, t: 0 };
  private cam = 0;
  private flap = 0;
  private others: (OtherBird & { rise: Rise })[] = [];
  private reduced: boolean;
  private clouds: Cloud[][] = [];
  private stars: { x: number; y: number; phase: number; speed: number }[] = [];
  private motes: Particle[] = [];
  private embers: Particle[] = [];
  private shooting: { x: number; y: number; life: number } | null = null;
  /** The reveal moment playing, and how far in (seconds). */
  private moment: { kind: 'legend' | 'gem'; t: number } | null = null;
  /** Reduced motion: a static brighter sky after a reveal instead of the animation. */
  private still: 'legend' | 'gem' | null = null;
  private stillTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private canvas: HTMLCanvasElement,
    private atlas: SpriteAtlas,
    reducedMotion: boolean,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.reduced = reducedMotion;
    this.minFrameMs = isLowEnd() ? LOW_END_FRAME_MS : 0;
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  resize(): void {
    const w = Math.max(1, Math.ceil(this.canvas.clientWidth / PIXEL));
    const h = Math.max(1, Math.ceil(this.canvas.clientHeight / PIXEL));
    if (w === this.w && h === this.h) return;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.ctx.imageSmoothingEnabled = false;
    this.clouds = CLOUD_LAYERS.map((layer) =>
      Array.from({ length: layer.count }, () => ({
        x: rand(-20, w),
        y: rand(0, h + 40),
        sprite: cloudSprite(layer.scale),
      })),
    );
    this.stars = Array.from({ length: STAR_COUNT }, () => ({
      x: Math.floor(rand(0, w)),
      y: Math.floor(rand(0, h * 0.9)),
      phase: rand(0, Math.PI * 2),
      speed: rand(0.8, 2.4),
    }));
    // At most 30 ambient particles on a phone-sized screen.
    const moteCount = this.reduced ? 0 : this.canvas.clientWidth < 768 ? 24 : 40;
    this.motes = Array.from({ length: moteCount }, () => this.mote(rand(0, h)));
    this.draw();
  }

  /** The local player's altitude; the background and zone follow it. */
  setAltitude(meters: number, instant = false): void {
    if (meters > this.bird.target + 1) this.flap = 1.1;
    this.retarget(this.bird, meters, instant);
    if (instant || this.reduced) this.cam = this.bird.target;
    if (this.reduced) this.draw();
  }

  /** Other players' birds (party rooms), at most four. */
  setOthers(others: readonly OtherBird[]): void {
    this.others = others.slice(0, OTHER_X.length).map((o, i) => {
      const rise = this.others[i]?.rise ?? { from: 0, target: 0, shown: 0, t: 0 };
      this.retarget(rise, o.altitude, false);
      return { ...o, rise };
    });
    if (this.reduced) this.draw();
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    this.w = 0;
    this.resize();
    if (reduced) {
      this.stop();
      this.setAltitude(this.bird.target, true);
    } else this.start();
  }

  /**
   * Plays a special moment. Anqa: clouds part from the centre, stars brighten and a gold
   * shimmer column rises behind the bird (1.2 s); gem: a brief star twinkle. With reduced
   * motion both become a static brighter sky for a few seconds. Zone crossings are shown by
   * the component's banner.
   */
  play(moment: SceneMoment): void {
    if (moment !== 'legend' && moment !== 'gem') return;
    if (this.reduced) {
      this.still = moment;
      clearTimeout(this.stillTimer);
      this.stillTimer = setTimeout(() => {
        this.still = null;
        this.draw();
      }, STILL_MS);
      this.draw();
      return;
    }
    this.moment = { kind: moment, t: 0 };
    this.burst(moment);
  }

  start(): void {
    if (this.running || this.reduced || document.hidden) return;
    this.running = true;
    this.last = this.lastDraw = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy(): void {
    this.stop();
    clearTimeout(this.stillTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onVisibility = () => (document.hidden ? this.stop() : this.start());

  private retarget(rise: Rise, meters: number, instant: boolean): void {
    const target = Math.min(Math.max(meters, 0), MAX_ALTITUDE);
    if (target !== rise.target) Object.assign(rise, { from: rise.shown, target, t: 0 });
    if (instant || this.reduced) Object.assign(rise, { from: target, shown: target });
  }

  private frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    // Low-end devices: skip frames to hold about 30 fps.
    if (now - this.lastDraw < this.minFrameMs) return;
    this.lastDraw = now;
    // A frame's timestamp can precede the performance.now() taken in start().
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.update(dt);
    this.draw();
  };

  /** Pixel burst from the bird on a gem or Anqa reveal; none with reduced motion. */
  private burst(tier: 'legend' | 'gem'): void {
    if (this.reduced) return;
    const b = BURSTS[tier];
    const { x, y } = this.birdPos();
    const count = this.canvas.clientWidth < 768 ? b.phone : b.wide;
    for (let i = 0; i < count; i++) {
      const angle = rand(-Math.PI, 0);
      const speed = rand(b.speed[0], b.speed[1]);
      const life = rand(b.life[0], b.life[1]);
      this.embers.push({
        x: x + rand(-3, 3),
        y: y + rand(-3, 3),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        color: b.colors[i % b.colors.length]!,
        size: Math.random() < 0.3 ? 2 : 1,
      });
    }
  }

  /** An ambient mote; in the throne zone, mostly slow embers instead. */
  private mote(y: number): Particle {
    const ember = Math.random() < lookAt(this.cam).embers;
    const life = ember ? rand(6, 11) : rand(4, 9);
    return {
      x: rand(0, this.w),
      y,
      vx: rand(-1.5, 1.5),
      vy: ember ? rand(-2.5, -0.8) : rand(-5, -1.5),
      life,
      maxLife: life,
      color: ember
        ? EMBER_MOTE_COLORS[Math.floor(rand(0, EMBER_MOTE_COLORS.length))]!
        : Math.random() < 0.5
          ? '#ffd9a0'
          : CLOUD_LIGHT,
      size: 1,
    };
  }

  private update(dt: number): void {
    this.time += dt;
    const prevCam = this.cam;
    // Birds ease up to their new heights; the camera follows more slowly, so the world
    // scrolls past.
    for (const rise of [this.bird, ...this.others.map((o) => o.rise)]) {
      rise.t += dt;
      rise.shown = riseAltitude(rise.from, rise.target, rise.t);
    }
    this.cam += (this.bird.target - this.cam) * (1 - Math.exp(-dt * 1.6));
    this.flap = Math.max(0, this.flap - dt);
    const scrolled = (this.cam - prevCam) * SCROLL_PER_M;

    CLOUD_LAYERS.forEach((layer, i) => {
      for (const c of this.clouds[i]!) {
        c.x -= layer.drift * dt;
        if (c.x < -c.sprite.width) c.x = this.w + rand(0, 20);
      }
    });
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt + scrolled * 0.8;
      m.life -= dt;
      if (m.life <= 0 || m.y < -2 || m.y > this.h + 2) Object.assign(m, this.mote(this.h + 1));
    }
    for (const e of this.embers) {
      e.vx *= 1 - dt * 1.5;
      e.vy = e.vy * (1 - dt * 1.5) - 6 * dt;
      e.x += e.vx * dt;
      // Embers lag the climb a little so the burst stays around the bird.
      e.y += e.vy * dt + scrolled * 0.3;
      e.life -= dt;
    }
    this.embers = this.embers.filter((e) => e.life > 0);
    if (this.moment) {
      this.moment.t += dt;
      if (this.moment.t >= MOMENT_S[this.moment.kind]) this.moment = null;
    }

    // A rare shooting star in the star zones (about one every 14 s at full strength).
    const { shooting } = lookAt(this.cam);
    if (this.shooting) {
      this.shooting.x -= 70 * dt;
      this.shooting.y += 28 * dt;
      this.shooting.life -= dt;
      if (this.shooting.life <= 0) this.shooting = null;
    } else if (shooting > 0.05 && Math.random() < dt * 0.07 * shooting) {
      this.shooting = { x: rand(this.w * 0.4, this.w), y: rand(0, this.h * 0.35), life: 0.7 };
    }
  }

  private birdPos(): { x: number; y: number } {
    const { height } = this.atlas.size('player');
    const bob = this.reduced ? 0 : Math.sin(this.time * 2.2) * 1.2;
    const sway = this.reduced ? 0 : Math.sin(this.time * 0.7) * 3;
    return {
      x: Math.round(this.w * 0.3 + sway),
      y: Math.round(birdY(this.bird.shown, this.h, height) + bob),
    };
  }

  private draw(): void {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    const look = lookAt(this.cam);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, look.top);
    grad.addColorStop(1, look.bottom);
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Dusk glow on the horizon in the clouds zone.
    if (look.glow > 0) {
      const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
      const [r, gg, b] = hexToRgb(HORIZON_GLOW);
      g.addColorStop(0, `rgba(${r},${gg},${b},0)`);
      g.addColorStop(1, `rgba(${r},${gg},${b},${HORIZON_GLOW_ALPHA * look.glow})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
    }

    // 0 → 1 → 0 over the moment; a fixed level for the reduced-motion still.
    const m = this.moment;
    const swell = m ? Math.sin(Math.PI * clamp01(m.t / MOMENT_S[m.kind])) : 0;
    const legend = m?.kind === 'legend' ? swell : this.still === 'legend' ? 0.8 : 0;
    const gem = m?.kind === 'gem' ? swell : this.still === 'gem' ? 0.5 : 0;

    this.drawAurora(look.aurora);
    this.drawStars(look.stars, Math.max(legend, gem * 0.6), gem > 0 && !this.reduced);
    this.drawShootingStar();
    this.drawClouds(look.clouds, m?.kind === 'legend' ? swell : 0);
    if (legend > 0) this.drawShimmer(legend, m ? easeOutCubic(m.t / (MOMENT_S.legend * 0.7)) : 1);

    for (const m of this.motes) {
      ctx.globalAlpha = 0.45 * Math.sin((m.life / m.maxLife) * Math.PI);
      ctx.fillStyle = m.color;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }

    this.drawOthers();
    const { x, y } = this.birdPos();
    const climbing = this.flap > 0 || this.bird.target - this.bird.shown > 8;
    const cycle = [PLAYER_FRAME.up, PLAYER_FRAME.level, PLAYER_FRAME.down, PLAYER_FRAME.level];
    const index =
      climbing && !this.reduced ? cycle[mod(Math.floor(this.time * 14), 4)]! : PLAYER_FRAME.level;
    const { width, height } = this.atlas.size('player');
    ctx.globalAlpha = 1;
    ctx.drawImage(this.atlas.frame('player', index), x - width / 2, y - height / 2);

    for (const e of this.embers) {
      ctx.globalAlpha = clamp01(e.life / e.maxLife);
      ctx.fillStyle = e.color;
      ctx.fillRect(Math.round(e.x), Math.round(e.y), e.size, e.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Two faint pixel bands, gold and teal, near the top of the throne sky. */
  private drawAurora(strength: number): void {
    if (strength < 0.01) return;
    const { ctx, w, h } = this;
    AURORA_COLORS.forEach((color, band) => {
      ctx.fillStyle = color;
      const base = h * (0.07 + 0.06 * band);
      for (let x = 0; x < w; x += 2) {
        const dy = Math.round(3 * Math.sin(x * 0.045 + this.time * 0.35 + band * 2));
        const pulse = 0.55 + 0.45 * Math.sin(x * 0.09 - this.time * 0.5 + band);
        ctx.globalAlpha = AURORA_ALPHA * strength * pulse;
        ctx.fillRect(x, Math.round(base) + dy, 2, 2);
      }
    });
  }

  /**
   * Star i shows once the density passes i / STAR_COUNT, fading in over one star's step.
   * `boost` brightens every star (reveal moments); `flicker` makes them twinkle fast (gem).
   */
  private drawStars(density: number, boost = 0, flicker = false): void {
    if (density <= 0 && boost <= 0) return;
    const { ctx, h } = this;
    ctx.fillStyle = '#fff6dc';
    this.stars.forEach((s, i) => {
      const vis = Math.max(clamp01(density * STAR_COUNT - i), boost);
      if (vis <= 0) return;
      const speed = flicker ? s.speed * 8 : s.speed;
      const tw = this.reduced ? 0.8 : 0.55 + 0.45 * Math.sin(this.time * speed + s.phase);
      ctx.globalAlpha = vis * tw * (1 - s.y / h) ** 0.5;
      ctx.fillRect(s.x, s.y, 1, 1);
    });
  }

  private drawShootingStar(): void {
    const s = this.shooting;
    if (!s) return;
    const { ctx } = this;
    ctx.fillStyle = '#fff6dc';
    const fade = clamp01(s.life / 0.7);
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = fade * (1 - i / 6);
      ctx.fillRect(Math.round(s.x + i * 2.5), Math.round(s.y - i), 1, 1);
    }
  }

  /** `part` (0–1) slides the clouds apart from the centre for the Anqa sequence. */
  private drawClouds(density: number, part = 0): void {
    if (density < 0.01) return;
    const { ctx, w, h } = this;
    const span = h + 40;
    // The centered content column, in scene pixels (the whole width on a phone).
    const colW = Math.min(w, CONTENT_COLUMN_PX / PIXEL);
    const colStart = (w - colW) / 2;
    CLOUD_LAYERS.forEach((layer, i) => {
      const alpha = layer.alpha * density;
      const behind = Math.min(alpha, CLOUD_ALPHA_BEHIND_CONTENT);
      const scroll = this.cam * SCROLL_PER_M * layer.parallax;
      for (const c of this.clouds[i]!) {
        // Eases to the cap as the cloud drifts over the column, instead of popping.
        const cw = c.sprite.width;
        const overlap = Math.min(c.x + cw, colStart + colW) - Math.max(c.x, colStart);
        ctx.globalAlpha = alpha + (behind - alpha) * clamp01(overlap / cw);
        const y = mod(c.y + scroll, span) - 20;
        const away = Math.sign(c.x + cw / 2 - w / 2) || 1;
        ctx.drawImage(c.sprite, Math.round(c.x + away * part * w * 0.35), Math.round(y));
      }
    });
  }

  /**
   * The Anqa's gold shimmer column behind the centre of the screen, risen to `rise` (0–1) of
   * the height. Fill and sparkles together stay within SHIMMER_ALPHA, which the contrast
   * tests check text against.
   */
  private drawShimmer(strength: number, rise: number): void {
    const { ctx, w, h } = this;
    const cx = Math.round(w / 2);
    const top = Math.round(h * (1 - clamp01(rise)));
    ctx.fillStyle = OUTCOME_COLOR.legend;
    ctx.globalAlpha = SHIMMER_ALPHA * 0.5 * strength;
    ctx.fillRect(cx - SHIMMER_HALF, top, SHIMMER_HALF * 2, h - top);
    if (this.reduced) return;
    // Sparkles flicker about 12 times a second, in a fixed pixel pattern per tick.
    const tick = Math.floor(this.time * 12);
    ctx.globalAlpha = SHIMMER_ALPHA * 0.5 * strength;
    for (let y = top; y < h; y++) {
      for (let x = cx - SHIMMER_HALF; x < cx + SHIMMER_HALF; x++) {
        const hash = Math.abs((x * 73856093) ^ (y * 19349663) ^ (tick * 83492791)) % 100;
        if (hash < 14) ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  /** Other players' birds at their own altitudes, each with a colour mark below it. */
  private drawOthers(): void {
    const { ctx, w, h } = this;
    this.others.forEach((o, i) => {
      const { width, height } = this.atlas.size(o.sprite);
      const x = Math.round(w * OTHER_X[i]!);
      const y = Math.round(birdY(o.rise.shown, h, height));
      ctx.globalAlpha = 1;
      ctx.drawImage(this.atlas.frame(o.sprite, 0), x - width / 2, y - height / 2);
      ctx.fillStyle = o.color;
      ctx.fillRect(x - 2, Math.round(y + height / 2) + 1, 5, 1);
    });
  }
}
