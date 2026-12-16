import { SPRITES, type SpriteDef, type SpriteId } from '@anqa/content/sprites';
import { hexToRgb } from '@anqa/content/theme';

/**
 * Sprite frames pre-rendered once to offscreen canvases at one pixel per cell; the scene scales
 * them up with smoothing off. The scene only talks to this interface, so the grid source can be
 * swapped for a PNG sprite sheet (sheetAtlas) without touching the drawing code.
 */
export interface SpriteAtlas {
  frame(id: SpriteId, index: number): CanvasImageSource;
  frameCount(id: SpriteId): number;
  size(id: SpriteId): { width: number; height: number };
}

export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function renderGrid(def: SpriteDef, rows: ReadonlyArray<string>): HTMLCanvasElement {
  const canvas = makeCanvas(def.width, def.height);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(def.width, def.height);
  rows.forEach((row, y) => {
    for (let x = 0; x < def.width; x++) {
      const color = def.palette[row[x]!];
      if (!color) continue;
      const [r, g, b] = hexToRgb(color);
      img.data.set([r, g, b, 255], (y * def.width + x) * 4);
    }
  });
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function fromFrames(
  frames: Record<SpriteId, CanvasImageSource[]>,
  sizes: Record<SpriteId, { width: number; height: number }>,
): SpriteAtlas {
  return {
    frame: (id, index) => frames[id][index % frames[id].length]!,
    frameCount: (id) => frames[id].length,
    size: (id) => sizes[id],
  };
}

/** Atlas built from the code-defined grids in @anqa/content/sprites. */
export function gridAtlas(defs: Readonly<Record<SpriteId, SpriteDef>> = SPRITES): SpriteAtlas {
  const ids = Object.keys(defs) as SpriteId[];
  const frames = Object.fromEntries(
    ids.map((id) => [id, defs[id].frames.map((rows) => renderGrid(defs[id], rows))]),
  ) as Record<SpriteId, CanvasImageSource[]>;
  const sizes = Object.fromEntries(
    ids.map((id) => [id, { width: defs[id].width, height: defs[id].height }]),
  ) as Record<SpriteId, { width: number; height: number }>;
  return fromFrames(frames, sizes);
}

/** Where each sprite sits in a sheet: frames laid out left to right from (x, y). */
export type SheetLayout = Record<
  SpriteId,
  { x: number; y: number; width: number; height: number; frames: number }
>;

/** Atlas sliced from a loaded PNG sprite sheet, for when drawn art replaces the grids. */
export function sheetAtlas(sheet: CanvasImageSource, layout: SheetLayout): SpriteAtlas {
  const ids = Object.keys(layout) as SpriteId[];
  const frames = Object.fromEntries(
    ids.map((id) => {
      const { x, y, width, height, frames: count } = layout[id];
      return [
        id,
        Array.from({ length: count }, (_, i) => {
          const c = makeCanvas(width, height);
          c.getContext('2d')!.drawImage(
            sheet,
            x + i * width,
            y,
            width,
            height,
            0,
            0,
            width,
            height,
          );
          return c;
        }),
      ];
    }),
  ) as Record<SpriteId, CanvasImageSource[]>;
  return fromFrames(frames, layout);
}
