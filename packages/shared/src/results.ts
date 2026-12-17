import { MAX_SCORE } from './tiers.config';

/** Players who must have finished today before the result screen draws the score curve. */
export const CURVE_MIN_SAMPLE = 30;

/** Below CURVE_MIN_SAMPLE a curve is a few spikes that mostly show the player's own run. */
export function showsCurve(sample: number): boolean {
  return sample >= CURVE_MIN_SAMPLE;
}

export interface CurvePaths {
  /** Open path along the top of the curve. */
  line: string;
  /** Same curve closed down to the baseline, for the fill. */
  area: string;
}

const round = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max);

/** [1, 2, 1] smoothing so a handful of runs still reads as a curve, not a bar chart. */
export function smoothHistogram(histogram: readonly number[]): number[] {
  return histogram.map((v, i) => {
    const left = histogram[i - 1] ?? 0;
    const right = histogram[i + 1] ?? 0;
    return (left + 2 * v + right) / 4;
  });
}

/**
 * SVG paths for the result-screen bell curve: bin centers, scaled so the tallest bin
 * touches the top, joined with Catmull-Rom curves. x grows with score (0 at the left).
 */
export function curvePaths(
  histogram: readonly number[],
  width: number,
  height: number,
): CurvePaths {
  const ys = smoothHistogram(histogram);
  const peak = Math.max(...ys, 0);
  const step = width / ys.length;
  const pts = ys.map((v, i) => ({
    x: (i + 0.5) * step,
    y: peak > 0 ? height - (v / peak) * height : height,
  }));
  pts.unshift({ x: 0, y: height });
  pts.push({ x: width, y: height });

  let line = `M${round(pts[0]!.x)} ${round(pts[0]!.y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    // Control points clamped to the chart so the curve never overshoots the box.
    const c1y = clamp(p1.y + (p2.y - p0.y) / 6, height);
    const c2y = clamp(p2.y - (p3.y - p1.y) / 6, height);
    line +=
      ` C${round(p1.x + (p2.x - p0.x) / 6)} ${round(c1y)}` +
      ` ${round(p2.x - (p3.x - p1.x) / 6)} ${round(c2y)}` +
      ` ${round(p2.x)} ${round(p2.y)}`;
  }
  return { line, area: `${line} L${width} ${height} L0 ${height} Z` };
}

/** Horizontal position of a score on the curve. */
export function scoreX(score: number, width: number, maxScore = MAX_SCORE): number {
  return round((Math.min(Math.max(score, 0), maxScore) / maxScore) * width);
}
