"use client";

interface SparklineProps {
  values: number[];
  /** Overall trend determines stroke color: positive = leaf-600, negative = blush */
  positive?: boolean;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Minimal inline SVG sparkline. No external chart library.
 * Renders a polyline over `values`. Stroke uses Servyn design tokens:
 * - positive / neutral → `--sv-leaf-600`
 * - negative → `--sv-blush` (token-mapped color)
 */
export function Sparkline({
  values,
  positive = true,
  width = 72,
  height = 24,
  className,
}: SparklineProps) {
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const pad = 2;
  const plotW = width - pad * 2;
  const plotH = height - pad * 2;

  const points = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * plotW;
      const y = pad + plotH - ((v - min) / range) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const strokeColor = positive
    ? "var(--sv-leaf-600)"
    : "var(--sv-blush-d)";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polyline
        points={points}
        stroke={strokeColor}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
        opacity={0.8}
      />
    </svg>
  );
}
