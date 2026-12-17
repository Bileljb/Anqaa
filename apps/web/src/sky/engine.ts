import { MAX_ALTITUDE } from '@anqa/shared';
import { PLAYER_FRAME } from '@anqa/content/sprites';
import { HORIZON_GLOW, SKY_STOPS, hexToRgb } from '@anqa/content/theme';
import { makeCanvas, type SpriteAtlas } from './atlas';
import { birdY, clamp01, riseAltitude } from './motion';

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
/** Most a cloud may show behind the content column, so text stays readable over it. */
const CLOUD_ALPHA_BEHIND_CONTENT = 0.25;
const STAR_COUNT = 70;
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
export type BurstTier = keyof typeof BURSTS;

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

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const mod = (a: number, n: number) => ((a % n) + n) % n;

function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${c(ar, br)},${c(ag, bg)},${c(ab, bb)})`;
}

/** Top and bottom sky colors at an altitude fraction, interpolated between SKY_STOPS. */
function skyAt(a: number): { top: string; bottom: string } {
  let i = 0;
  while (i < SKY_STOPS.length - 2 && a > SKY_STOPS[i + 1]!.at) i++;
  const lo = SKY_STOPS[i]!;
  const hi = SKY_STOPS[i + 1]!;
  const t = clamp01((a - lo.at) / (hi.at - lo.at));
  return { top: mix(lo.top, hi.top, t), bottom: mix(lo.bottom, hi.bottom, t) };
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
      ctx.fillStyle = y > h * 0.62 ? '#8a78b8' : '#c6b8e2';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/**
 * The persistent sky behind the play screens (§9): altitude-shifting gradient, three parallax
 * cloud layers, twinkling stars, ambient motes and the player's bird. Plain canvas 2D, no game
 * library. With reduced motion it draws a single static frame per change and no particles.
 */
export class SkyEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private target = 0;
  /** Altitude the bird is drawn at, rising from `birdFrom` to `target`. */
  private bird = 0;
  private birdFrom = 0;
  private riseT = 0;
  private cam = 0;
  private flap = 0;
  private reduced: boolean;
  private clouds: Cloud[][] = [];
  private stars: { x: number; y: number; phase: number; speed: number }[] = [];
  private motes: Particle[] = [];
  private embers: Particle[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private atlas: SpriteAtlas,
    reducedMotion: boolean,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.reduced = reducedMotion;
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
      y: Math.floor(rand(0, h * 0.85)),
      phase: rand(0, Math.PI * 2),
      speed: rand(0.8, 2.4),
    }));
    // At most 30 ambient particles on a phone-sized screen.
    const moteCount = this.reduced ? 0 : this.canvas.clientWidth < 768 ? 24 : 40;
    this.motes = Array.from({ length: moteCount }, () => this.mote(rand(0, h)));
    this.draw();
  }

  setAltitude(meters: number, instant = false): void {
    if (meters > this.target + 1) this.flap = 1.1;
    const target = Math.min(meters, MAX_ALTITUDE);
    if (target !== this.target) {
      this.birdFrom = this.bird;
      this.riseT = 0;
    }
    this.target = target;
    if (instant || this.reduced) this.bird = this.birdFrom = this.cam = this.target;
    if (this.reduced) this.draw();
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    this.w = 0;
    this.resize();
    if (reduced) {
      this.stop();
      this.setAltitude(this.target, true);
    } else this.start();
  }

  /** Pixel burst from the bird on a gem or Anqa reveal; none with reduced motion. */
  burst(tier: BurstTier): void {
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

  start(): void {
    if (this.running || this.reduced || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onVisibility = () => (document.hidden ? this.stop() : this.start());

  private frame = (now: number) => {
    if (!this.running) return;
    // A frame's timestamp can precede the performance.now() taken in start().
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private mote(y: number): Particle {
    const life = rand(4, 9);
    return {
      x: rand(0, this.w),
      y,
      vx: rand(-1.5, 1.5),
      vy: rand(-5, -1.5),
      life,
      maxLife: life,
      color: Math.random() < 0.5 ? '#ffd9a0' : '#c6b8e2',
      size: 1,
    };
  }

  private update(dt: number): void {
    this.time += dt;
    const prevCam = this.cam;
    // The bird eases up to its new height; the camera follows more slowly, so the world
    // scrolls past.
    this.riseT += dt;
    this.bird = riseAltitude(this.birdFrom, this.target, this.riseT);
    this.cam += (this.target - this.cam) * (1 - Math.exp(-dt * 1.6));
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
  }

  private birdPos(): { x: number; y: number } {
    const { height } = this.atlas.size('player');
    const bob = this.reduced ? 0 : Math.sin(this.time * 2.2) * 1.2;
    const sway = this.reduced ? 0 : Math.sin(this.time * 0.7) * 3;
    return {
      x: Math.round(this.w * 0.3 + sway),
      y: Math.round(birdY(this.bird, this.h, height) + bob),
    };
  }

  private draw(): void {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    const a = clamp01(this.cam / MAX_ALTITUDE);
    const sky = skyAt(a);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(1, sky.bottom);
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Dusk glow on the horizon, fading out over the first ~1500 m.
    const glow = 1 - clamp01(a / 0.22);
    if (glow > 0) {
      const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
      const [r, gg, b] = hexToRgb(HORIZON_GLOW);
      g.addColorStop(0, `rgba(${r},${gg},${b},0)`);
      g.addColorStop(1, `rgba(${r},${gg},${b},${0.9 * glow})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
    }

    // Stars come out with altitude and twinkle.
    const starVis = clamp01((a - 0.12) / 0.5);
    if (starVis > 0) {
      ctx.fillStyle = '#fff6dc';
      for (const s of this.stars) {
        const tw = this.reduced ? 0.8 : 0.55 + 0.45 * Math.sin(this.time * s.speed + s.phase);
        ctx.globalAlpha = starVis * tw * (1 - s.y / h) ** 0.5;
        ctx.fillRect(s.x, s.y, 1, 1);
      }
    }

    // Clouds thin out the higher the bird climbs.
    const span = h + 40;
    const cloudFade = 1 - 0.65 * a;
    // The centered content column, in scene pixels (the whole width on a phone).
    const colW = Math.min(w, CONTENT_COLUMN_PX / PIXEL);
    const colStart = (w - colW) / 2;
    CLOUD_LAYERS.forEach((layer, i) => {
      const alpha = layer.alpha * cloudFade;
      const behind = Math.min(alpha, CLOUD_ALPHA_BEHIND_CONTENT);
      const scroll = this.cam * SCROLL_PER_M * layer.parallax;
      for (const c of this.clouds[i]!) {
        // Eases to the cap as the cloud drifts over the column, instead of popping.
        const cw = c.sprite.width;
        const overlap = Math.min(c.x + cw, colStart + colW) - Math.max(c.x, colStart);
        ctx.globalAlpha = alpha + (behind - alpha) * clamp01(overlap / cw);
        const y = mod(c.y + scroll, span) - 20;
        ctx.drawImage(c.sprite, Math.round(c.x), Math.round(y));
      }
    });

    for (const m of this.motes) {
      ctx.globalAlpha = 0.45 * Math.sin((m.life / m.maxLife) * Math.PI);
      ctx.fillStyle = m.color;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }

    const { x, y } = this.birdPos();
    const climbing = this.flap > 0 || this.target - this.bird > 8;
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
}
