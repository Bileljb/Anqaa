import { MAX_SCORE, curvePaths, scoreX, showsCurve } from '@anqa/shared';
import { ar, fmt, plural } from '@/i18n/ar';

const W = 320;
const H = 110;
/** Room above the curve for the "you" label. */
const TOP = 26;

export function BellCurve({
  score,
  percentile,
  histogram,
  sample,
}: {
  score: number;
  percentile: number;
  histogram: number[];
  sample: number;
}) {
  return (
    <section className="flex flex-col items-center gap-2 rounded-2xl bg-white/5 p-4 text-center">
      {sample <= 1 ? (
        <p className="text-lg font-bold text-dawn">{ar.results.firstToFinish}</p>
      ) : (
        <>
          <p className="text-lg font-bold">{fmt(ar.results.betterThan, { p: percentile })}</p>
          <p className="text-sm text-ink-soft">{plural(ar.results.sample, sample)}</p>
        </>
      )}
      {showsCurve(sample) && <Curve score={score} histogram={histogram} />}
    </section>
  );
}

function Curve({ score, histogram }: { score: number; histogram: number[] }) {
  const { line, area } = curvePaths(histogram, W, H);
  const x = scoreX(score, W);
  // Keep the label inside the box near either edge.
  const labelX = Math.min(Math.max(x, 18), W - 18);

  return (
    <svg
      viewBox={`0 0 ${W} ${H + TOP + 18}`}
      className="mt-2 w-full"
      role="img"
      aria-label={ar.results.distribution}
    >
      <defs>
        <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-dawn)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--color-dawn)" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <g transform={`translate(0 ${TOP})`}>
        <path d={area} fill="url(#curve-fill)" />
        <path d={line} fill="none" stroke="var(--color-dawn)" strokeWidth="2" />
        <line x1="0" y1={H} x2={W} y2={H} stroke="currentColor" strokeOpacity="0.2" />
        <line
          x1={x}
          y1={-6}
          x2={x}
          y2={H}
          stroke="var(--color-flame)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx={x} cy={H} r="4" fill="var(--color-flame)" />
        <text
          x={labelX}
          y={-10}
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="var(--color-flame)"
        >
          {ar.results.you}
        </text>
        <text x="0" y={H + 15} fontSize="11" fill="var(--color-ink-soft)">
          0
        </text>
        <text x={W} y={H + 15} fontSize="11" textAnchor="end" fill="var(--color-ink-soft)">
          {MAX_SCORE}
        </text>
      </g>
    </svg>
  );
}
