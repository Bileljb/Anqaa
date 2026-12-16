import { SPRITES, type SpriteId } from '@anqa/content/sprites';

interface Rect {
  x: number;
  y: number;
  w: number;
  color: string;
}

const cache = new Map<string, Rect[]>();

/** Horizontal runs of one color per row, so a 16×16 sprite is a few dozen rects. */
function runs(id: SpriteId, frame: number): Rect[] {
  const key = `${id}:${frame}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const def = SPRITES[id];
  const out: Rect[] = [];
  def.frames[frame]!.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const color = def.palette[ch];
      if (color) out.push({ x, y, w: end - x, color });
      x = end;
    }
  });
  cache.set(key, out);
  return out;
}

interface Props {
  id: SpriteId;
  frame?: number;
  /** Rendered size in CSS pixels (a multiple of 16 keeps the pixels square). */
  size: number;
  className?: string;
}

/**
 * A pixel-art sprite for the HTML UI, as crisp-edged SVG built from the same grids the canvas
 * scene uses. Server-renderable and decorative (aria-hidden): the tier name is always in text.
 */
export function Sprite({ id, frame = 0, size, className }: Props) {
  const def = SPRITES[id];
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${def.width} ${def.height}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
    >
      {runs(id, frame).map((r) => (
        <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.color} />
      ))}
    </svg>
  );
}
