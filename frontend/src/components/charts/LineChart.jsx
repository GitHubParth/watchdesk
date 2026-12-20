import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtCompact, fmtMoney, shortDate } from '../../utils/format.js';

function niceTicks(minVal, maxVal, count = 4) {
  if (maxVal === minVal) maxVal = minVal + 1;
  const raw = (maxVal - minVal) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const lo = Math.floor(minVal / step) * step;
  let hi = Math.ceil(maxVal / step) * step;
  if (hi <= maxVal) hi += step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

function pickXIndices(length, innerW) {
  if (length <= 1) return length ? [0] : [];
  const cap = Math.max(2, Math.min(8, Math.floor(innerW / 64)));
  if (length <= cap) return Array.from({ length }, (_, i) => i);
  const step = Math.ceil((length - 1) / (cap - 1));
  const out = [];
  for (let i = 0; i < length; i += step) out.push(i);
  if (out[out.length - 1] !== length - 1 && length - 1 - out[out.length - 1] >= Math.max(2, step * 0.6)) {
    out.push(length - 1);
  }
  return out;
}

export default function LineChart({
  points,
  metric,
  formatValue,
  strokeColor,
  annotation,
  baseline,
  summaryLabel,
}) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(620);
  const [hoverIdx, setHoverIdx] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const update = () => setWidth(Math.max(260, Math.round(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gradId = `area-${metric}-${strokeColor.replace(/[^a-z0-9]/gi, '')}`;
  const height = 228;
  const padL = 56;
  const padR = 14;
  const padT = annotation ? 26 : 12;
  const padB = 26;
  const innerW = Math.max(120, width - padL - padR);
  const innerH = height - padT - padB;

  const { yt, minY, maxY, segments, areaPaths, xPicks, peakIdx } = useMemo(() => {
    const valid = points.map((p) => p[metric]).filter((v) => v != null && Number.isFinite(v));
    if (baseline?.value != null) valid.push(baseline.value);
    if (valid.length === 0) {
      return { yt: [0, 1], minY: 0, maxY: 1, segments: [], areaPaths: [], xPicks: [], peakIdx: -1 };
    }
    const maxV = Math.max(...valid);
    const minV = Math.min(0, ...valid);
    const ticks = niceTicks(minV, maxV, 4);
    const lo = ticks[0];
    const hi = ticks[ticks.length - 1];
    const xOf = (i) => padL + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
    const yOf = (v) => padT + ((hi - v) / (hi - lo || 1)) * innerH;
    const baseY = yOf(lo);

    // Build honest segments breaking cleanly at null gaps
    const segs = [];
    let cur = [];
    let bestVal = -Infinity;
    let bestI = -1;
    points.forEach((p, i) => {
      const v = p[metric];
      if (v == null || !Number.isFinite(v)) {
        if (cur.length > 0) {
          segs.push(cur);
          cur = [];
        }
      } else {
        if (v > bestVal) {
          bestVal = v;
          bestI = i;
        }
        cur.push({ x: xOf(i), y: yOf(v), i, hasFlag: p.hasFlag });
      }
    });
    if (cur.length > 0) segs.push(cur);

    const areas = segs
      .filter((s) => s.length > 1)
      .map((s) => {
        const linePath = s.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
        const last = s[s.length - 1];
        const first = s[0];
        return `${linePath} L${last.x.toFixed(1)},${baseY.toFixed(1)} L${first.x.toFixed(1)},${baseY.toFixed(1)} Z`;
      });

    return {
      yt: ticks,
      minY: lo,
      maxY: hi,
      segments: segs,
      areaPaths: areas,
      xPicks: pickXIndices(points.length, innerW),
      peakIdx: bestI,
    };
  }, [points, metric, baseline?.value, innerW, innerH, padT]);

  const xOf = (i) => padL + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const yOf = (v) => padT + ((maxY - v) / (maxY - minY || 1)) * innerH;

  function onPointerMove(e) {
    if (!points.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left - padL;
    const ratio = Math.max(0, Math.min(1, relX / innerW));
    const idx = Math.round(ratio * Math.max(0, points.length - 1));
    setHoverIdx(idx);
  }

  const hoverPoint = hoverIdx != null ? points[hoverIdx] : null;
  const hoverVal = hoverPoint ? hoverPoint[metric] : null;
  const lastValidIdx = (() => {
    for (let i = points.length - 1; i >= 0; i--) {
      if (points[i][metric] != null && Number.isFinite(points[i][metric])) return i;
    }
    return -1;
  })();

  const tipLeft = hoverIdx != null
    ? Math.max(padL, Math.min(width - 210, xOf(hoverIdx) + (xOf(hoverIdx) > width - 230 ? -204 : 12)))
    : 0;

  return (
    <div ref={wrapRef} className="chart-wrap">
      {summaryLabel && <div className="chart-summary">{summaryLabel}</div>}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={summaryLabel || 'Daily metric time series'}
        style={{ display: 'block', overflow: 'visible', fontVariantNumeric: 'tabular-nums' }}
        onMouseMove={onPointerMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.11" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yt.map((v) => {
          const yy = yOf(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                x2={width - padR}
                y1={yy}
                y2={yy}
                stroke="var(--grid)"
                strokeWidth="1"
                shapeRendering="crispEdges"
              />
              <text x={padL - 8} y={yy + 4} textAnchor="end" fontSize="11.5" fill="var(--axis-ink)">
                {formatValue(v)}
              </text>
            </g>
          );
        })}

        {/* Baseline reference line */}
        {baseline?.value != null && Number.isFinite(baseline.value) && (
          <g>
            <line
              x1={padL}
              x2={width - padR}
              y1={yOf(baseline.value)}
              y2={yOf(baseline.value)}
              stroke="var(--faint)"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.65"
            />
            <text
              x={padL + 6}
              y={yOf(baseline.value) - 5}
              fontSize="11"
              fill="var(--faint)"
            >
              {baseline.label}
            </text>
          </g>
        )}

        {/* Shaded post-onset span for immediate visual focus */}
        {annotation && annotation.index >= 0 && annotation.index < points.length && (
          <rect
            x={xOf(annotation.index)}
            y={padT}
            width={Math.max(0, width - padR - xOf(annotation.index))}
            height={innerH}
            fill={annotation.color || '#c4242a'}
            opacity="0.045"
          />
        )}

        {/* Subtle area fade under line */}
        {areaPaths.map((d, i) => (
          <path key={i} d={d} fill={`url(#${gradId})`} />
        ))}

        {/* Onset vertical marker */}
        {annotation && annotation.index >= 0 && annotation.index < points.length && (
          <g>
            <line
              x1={xOf(annotation.index)}
              x2={xOf(annotation.index)}
              y1={padT - 10}
              y2={height - padB}
              stroke={annotation.color || 'var(--negative)'}
              strokeWidth="1"
              opacity="0.55"
              shapeRendering="crispEdges"
            />
            <text
              x={xOf(annotation.index) > width - 165 ? xOf(annotation.index) - 6 : xOf(annotation.index) + 6}
              y={padT - 9}
              textAnchor={xOf(annotation.index) > width - 165 ? 'end' : 'start'}
              fontSize="11.5"
              fontWeight="500"
              fill={annotation.color || 'var(--negative)'}
            >
              {annotation.label}
            </text>
          </g>
        )}

        {/* Straight data segments */}
        {segments.map((seg, i) =>
          seg.length > 1 ? (
            <polyline
              key={i}
              points={seg.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinejoin="miter"
              strokeLinecap="round"
            />
          ) : (
            <circle key={i} cx={seg[0].x} cy={seg[0].y} r="3" fill={strokeColor} />
          )
        )}

        {/* Quiet endpoint anchor dot */}
        {lastValidIdx >= 0 && hoverIdx == null && (
          <circle
            cx={xOf(lastValidIdx)}
            cy={yOf(points[lastValidIdx][metric])}
            r="3.5"
            fill={strokeColor}
            stroke="var(--surface)"
            strokeWidth="1.5"
          />
        )}

        {/* Subtle peak callout when hovering off */}
        {peakIdx >= 0 && peakIdx === lastValidIdx && hoverIdx == null && (
          <text
            x={xOf(peakIdx) - 6}
            y={Math.max(padT + 10, yOf(points[peakIdx][metric]) - 8)}
            textAnchor="end"
            fontSize="11"
            fontWeight="500"
            fill={strokeColor}
          >
            {formatValue(points[peakIdx][metric])}
          </text>
        )}

        {/* X axis ticks */}
        {xPicks.map((i) => {
          const xx = xOf(i);
          const anchor = i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle';
          return (
            <text
              key={i}
              x={xx}
              y={height - padB + 18}
              textAnchor={anchor}
              fontSize="11.5"
              fill={i === points.length - 1 ? 'var(--muted)' : 'var(--axis-ink)'}
            >
              {shortDate(points[i].date)}
            </text>
          );
        })}

        {/* Hover hairline + dot */}
        {hoverIdx != null && (
          <g pointerEvents="none">
            <line
              x1={xOf(hoverIdx)}
              x2={xOf(hoverIdx)}
              y1={padT}
              y2={height - padB}
              stroke="var(--axis-ink)"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.55"
            />
            {hoverVal != null && (
              <circle
                cx={xOf(hoverIdx)}
                cy={yOf(hoverVal)}
                r="4.5"
                fill={strokeColor}
                stroke="var(--surface)"
                strokeWidth="2"
              />
            )}
          </g>
        )}
      </svg>

      {hoverPoint && (
        <div className="chart-tip" style={{ left: tipLeft, top: summaryLabel ? 26 : 4 }}>
          <div className="chart-tip-head">
            <strong>{shortDate(hoverPoint.date)}, 2026</strong>
            {hoverPoint.hasFlag && <span className="chart-tip-flag">data note</span>}
          </div>
          <div className="chart-tip-row">
            <span>Error rate</span>
            <strong className="mono">
              {hoverPoint.errorRate != null ? `${hoverPoint.errorRate.toFixed(2)}%` : '—'}
            </strong>
          </div>
          <div className="chart-tip-row">
            <span>Avg p95</span>
            <strong className="mono">
              {hoverPoint.avgP95 != null ? `${Math.round(hoverPoint.avgP95)} ms` : '—'}
            </strong>
          </div>
          <div className="chart-tip-row">
            <span>Spend</span>
            <strong className="mono">
              {hoverPoint.costUsd != null ? fmtMoney(hoverPoint.costUsd, 2) : '—'}
            </strong>
          </div>
          <div className="chart-tip-row">
            <span>Requests</span>
            <strong className="mono">{fmtCompact(hoverPoint.requests)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
