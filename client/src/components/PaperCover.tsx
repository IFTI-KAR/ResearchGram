import { memo, useId, useMemo } from 'react';
import { fieldTheme, type PatternKind } from '../lib/fields';
import { compactNumber, hashString, seeded } from '../lib/format';
import { sourceShortLabel } from '../lib/sources';
import type { Paper } from '../types/paper';

type CoverPaper = Pick<Paper, 'id' | 'title' | 'field' | 'topics' | 'source' | 'year'> & {
  citations?: number;
};

function Pattern({ kind, id, seed }: { kind: PatternKind; id: string; seed: number }) {
  const common = { fill: 'none', stroke: '#fff', strokeWidth: 0.35 } as const;
  switch (kind) {
    case 'dots':
      return (
        <>
          <defs>
            <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="0.7" fill="#fff" />
            </pattern>
          </defs>
          <rect width="100" height="100" fill={`url(#${id})`} />
        </>
      );
    case 'grid':
      return (
        <>
          <defs>
            <pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M10 0H0V10" {...common} />
            </pattern>
          </defs>
          <rect width="100" height="100" fill={`url(#${id})`} />
        </>
      );
    case 'waves':
      return (
        <>
          <defs>
            <pattern id={id} width="20" height="9" patternUnits="userSpaceOnUse">
              <path d="M0 4.5Q5 0 10 4.5T20 4.5" {...common} />
            </pattern>
          </defs>
          <rect width="100" height="100" fill={`url(#${id})`} />
        </>
      );
    case 'hex':
      return (
        <>
          <defs>
            <pattern id={id} width="17.32" height="30" patternUnits="userSpaceOnUse">
              <path
                d="M8.66 0L17.32 5V15L8.66 20L0 15V5Z M8.66 20V30 M0 15L-8.66 20 M17.32 15L26 20"
                {...common}
              />
            </pattern>
          </defs>
          <rect width="100" height="100" fill={`url(#${id})`} />
        </>
      );
    case 'plus':
      return (
        <>
          <defs>
            <pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M6 3.5V8.5M3.5 6H8.5" {...common} strokeWidth={0.6} />
            </pattern>
          </defs>
          <rect width="100" height="100" fill={`url(#${id})`} />
        </>
      );
    case 'lines':
      return (
        <>
          <defs>
            <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M0 6L6 0" {...common} />
            </pattern>
          </defs>
          <rect width="100" height="100" fill={`url(#${id})`} />
        </>
      );
    case 'rings': {
      const rnd = seeded(seed);
      const cx = 20 + rnd() * 60;
      const cy = 20 + rnd() * 60;
      return (
        <g>
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={cx} cy={cy} r={8 + i * 11} {...common} />
          ))}
        </g>
      );
    }
    case 'stars': {
      const rnd = seeded(seed);
      return (
        <g fill="#fff">
          {Array.from({ length: 46 }, (_, i) => (
            <circle
              key={i}
              cx={rnd() * 100}
              cy={rnd() * 100}
              r={0.25 + rnd() * 0.7}
              opacity={0.35 + rnd() * 0.65}
            />
          ))}
        </g>
      );
    }
  }
}

function titleSize(len: number, compact: boolean): number {
  const base = len < 40 ? 10.5 : len < 70 ? 8.6 : len < 110 ? 7.2 : len < 160 ? 6.2 : 5.3;
  return compact ? base * 0.92 : base;
}

/**
 * Square "cover" that replaces a photo: topic-coloured gradient + pattern with the title
 * set in big bold type (like an Instagram text post). Sizes scale with container units.
 */
export const PaperCover = memo(function PaperCover({
  paper,
  compact = false,
  className = 'aspect-square',
}: {
  paper: CoverPaper;
  compact?: boolean;
  className?: string;
}) {
  const theme = fieldTheme(paper.field);
  const uid = useId().replace(/:/g, '');
  const { angle, glow } = useMemo(() => {
    const rnd = seeded(hashString(paper.id));
    return {
      angle: 115 + Math.floor(rnd() * 70),
      glow: { x: 10 + rnd() * 80, y: 10 + rnd() * 80 },
    };
  }, [paper.id]);
  const patternSeed = useMemo(() => hashString(paper.id + 'p'), [paper.id]);
  const badge = paper.topics[0] ?? theme.label;
  const size = titleSize(paper.title.length, compact);

  return (
    <div
      className={`relative w-full overflow-hidden text-white ${className}`}
      style={{
        background: `linear-gradient(${angle}deg, ${theme.from}, ${theme.to})`,
        containerType: 'inline-size',
      }}
    >
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.16]"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <Pattern kind={theme.pattern} id={`p${uid}`} seed={patternSeed} />
      </svg>
      <div
        className="absolute inset-0"
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle at ${glow.x}% ${glow.y}%, rgba(255,255,255,0.22), transparent 55%)`,
        }}
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10"
        aria-hidden="true"
      />

      <div className="absolute inset-0 flex flex-col justify-between p-[7cqw]">
        <div className="flex items-start justify-between gap-2">
          <span
            className="max-w-[68%] truncate rounded-full bg-black/30 font-semibold backdrop-blur-sm"
            style={{ fontSize: '3.4cqw', padding: '1.2cqw 3.2cqw' }}
          >
            {badge}
          </span>
          <span
            className="rounded-full bg-white/20 font-medium backdrop-blur-sm"
            style={{ fontSize: '3.2cqw', padding: '1.2cqw 2.8cqw' }}
          >
            {sourceShortLabel(paper.source)}
          </span>
        </div>
        <h3
          className="font-extrabold [text-wrap:balance] [overflow-wrap:anywhere]"
          style={{
            fontSize: `${size}cqw`,
            lineHeight: 1.1,
            letterSpacing: '-0.025em',
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: compact ? 6 : 8,
            overflow: 'hidden',
            textShadow: '0 1px 12px rgba(0,0,0,0.25)',
          }}
        >
          {paper.title}
        </h3>
        <div
          className="flex items-center justify-between gap-2 font-medium text-white/90"
          style={{ fontSize: '3.4cqw' }}
        >
          <span className="flex min-w-0 items-center gap-[1.5cqw] truncate">
            <theme.icon
              className="shrink-0"
              style={{ width: '4.6cqw', height: '4.6cqw' }}
              aria-hidden="true"
            />
            <span className="truncate">{theme.label}</span>
          </span>
          <span className="shrink-0 tabular-nums">
            {(paper.citations ?? 0) > 0 ? `${compactNumber(paper.citations ?? 0)} cit` : ''}
            {(paper.citations ?? 0) > 0 && paper.year ? ' · ' : ''}
            {paper.year ?? ''}
          </span>
        </div>
      </div>
    </div>
  );
});
