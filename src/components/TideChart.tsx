import type { FishingEntry } from "@/lib/types";

const WIDTH = 320;
const HEIGHT = 132;
const BASELINE = 110;
const CURVE_TOP = 22;
const CURVE_BOTTOM = 90;
const SAMPLE_STEP = 0.25;

type TidePoint = {
  time: number;
  height: number;
  label: string;
};

type Window = {
  start: number;
  end: number;
};

function clockHours(value: string) {
  const match = value.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);

  if (!match) {
    return null;
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();

  if (meridiem === "pm" && hours < 12) {
    hours += 12;
  }

  if (meridiem === "am" && hours === 12) {
    hours = 0;
  }

  if (hours > 24 || minutes > 59) {
    return null;
  }

  return hours + minutes / 60;
}

function heightMetres(value: string) {
  const match = value.match(/-?\d*\.?\d+/);
  return match ? Number(match[0]) : null;
}

function tidePoints(entry: FishingEntry) {
  const points: TidePoint[] = [];

  for (const event of entry.tideEvents) {
    const time = clockHours(event.time || event.details);
    const height = heightMetres(event.height);

    if (time !== null && height !== null) {
      points.push({ time, height, label: event.height });
    }
  }

  return points.sort((a, b) => a.time - b.time);
}

function timeWindow(start: string, end: string): Window | null {
  const from = clockHours(start);
  const to = clockHours(end);

  if (from === null || to === null || to <= from) {
    return null;
  }

  return { start: from, end: to };
}

// Tide tables only list the day's highs and lows, so the curve before the
// first one and after the last one is extended by repeating the nearest swing.
function extendedPoints(points: TidePoint[]) {
  const extended = [...points];
  const firstGap = points[1].time - points[0].time;
  const lastGap = points[points.length - 1].time - points[points.length - 2].time;

  if (firstGap <= 0 || lastGap <= 0) {
    return extended;
  }

  for (let step = 1; extended[0].time > 0 && step < 12; step += 1) {
    extended.unshift({
      time: points[0].time - firstGap * step,
      height: points[step % 2 === 1 ? 1 : 0].height,
      label: "",
    });
  }

  for (let step = 1; extended[extended.length - 1].time < 24 && step < 12; step += 1) {
    extended.push({
      time: points[points.length - 1].time + lastGap * step,
      height: points[points.length - (step % 2 === 1 ? 2 : 1)].height,
      label: "",
    });
  }

  return extended;
}

function heightAt(points: TidePoint[], time: number) {
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index];
    const to = points[index + 1];

    if (time >= from.time && time <= to.time) {
      const progress = (time - from.time) / (to.time - from.time);
      return from.height + ((to.height - from.height) * (1 - Math.cos(Math.PI * progress))) / 2;
    }
  }

  return points[points.length - 1].height;
}

function xFor(time: number) {
  return (time / 24) * WIDTH;
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

export default function TideChart({ entry }: { entry: FishingEntry }) {
  const points = tidePoints(entry);
  const hasCurve = points.length >= 2;
  const fished = timeWindow(entry.fishingStart, entry.fishingEnd);
  const bite = timeWindow(entry.biteWindowStart, entry.biteWindowEnd);

  if (!hasCurve && !fished && !bite) {
    return null;
  }

  const heights = points.map((point) => point.height);
  const lowest = Math.min(...heights);
  const highest = Math.max(...heights);
  const range = highest - lowest || 1;
  const yFor = (height: number) =>
    CURVE_BOTTOM - ((height - lowest) / range) * (CURVE_BOTTOM - CURVE_TOP);
  const curve = hasCurve ? extendedPoints(points) : [];

  function pathBetween(start: number, end: number) {
    const times: number[] = [];

    for (let time = start; time < end; time += SAMPLE_STEP) {
      times.push(time);
    }

    times.push(end);

    return times
      .map(
        (time, index) =>
          `${index === 0 ? "M" : "L"} ${round(xFor(time))} ${round(yFor(heightAt(curve, time)))}`,
      )
      .join(" ");
  }

  // Without a tide curve the chart is only a time-of-day strip, so it is cropped
  // to the band above the axis.
  const top = hasCurve ? 0 : BASELINE - 26;
  const firstTime = points[0]?.time ?? 0;
  const lastTime = points[points.length - 1]?.time ?? 0;
  const summary = [
    hasCurve
      ? `Tides: ${entry.tideEvents
          .map((event) => `${event.time} ${event.height}`.trim())
          .join(", ")}.`
      : "",
    fished ? `Fished ${entry.fishingStart} to ${entry.fishingEnd}.` : "",
    bite ? `Bite was on ${entry.biteWindowStart} to ${entry.biteWindowEnd}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <figure className="tide-chart">
      <svg
        aria-label={summary}
        className="tide-chart__plot"
        role="img"
        viewBox={`0 ${top} ${WIDTH} ${HEIGHT - top}`}
      >
        {fished ? (
          <rect
            className="tide-chart__fished"
            height={BASELINE - top}
            width={round(xFor(fished.end) - xFor(fished.start))}
            x={round(xFor(fished.start))}
            y={top}
          />
        ) : null}
        {bite ? (
          <rect
            className="tide-chart__bite"
            height={5}
            width={round(xFor(bite.end) - xFor(bite.start))}
            x={round(xFor(bite.start))}
            y={BASELINE - 5}
          />
        ) : null}
        <line className="tide-chart__axis" x1={0} x2={WIDTH} y1={BASELINE} y2={BASELINE} />
        {[6, 12, 18].map((hour) => (
          <line
            className="tide-chart__axis"
            key={hour}
            x1={xFor(hour)}
            x2={xFor(hour)}
            y1={BASELINE - 4}
            y2={BASELINE + 4}
          />
        ))}
        {hasCurve ? (
          <>
            {firstTime > 0 ? (
              <path className="tide-chart__curve tide-chart__curve--estimated" d={pathBetween(0, firstTime)} />
            ) : null}
            <path className="tide-chart__curve" d={pathBetween(firstTime, lastTime)} />
            {lastTime < 24 ? (
              <path className="tide-chart__curve tide-chart__curve--estimated" d={pathBetween(lastTime, 24)} />
            ) : null}
            {points.map((point, index) => {
              const neighbour = points[index + 1] ?? points[index - 1];
              const isHigh = point.height >= neighbour.height;
              const x = xFor(point.time);
              const y = yFor(point.height);

              return (
                <g key={`${point.time}-${point.height}`}>
                  <circle className="tide-chart__point" cx={round(x)} cy={round(y)} r={3.5} />
                  <text
                    className="tide-chart__label"
                    textAnchor="middle"
                    x={round(Math.min(Math.max(x, 22), WIDTH - 22))}
                    y={round(isHigh ? y - 8 : y + 14)}
                  >
                    {point.label}
                  </text>
                </g>
              );
            })}
          </>
        ) : null}
        <text className="tide-chart__tick" x={0} y={HEIGHT - 4}>
          12 am
        </text>
        <text className="tide-chart__tick" textAnchor="middle" x={xFor(6)} y={HEIGHT - 4}>
          6 am
        </text>
        <text className="tide-chart__tick" textAnchor="middle" x={xFor(12)} y={HEIGHT - 4}>
          noon
        </text>
        <text className="tide-chart__tick" textAnchor="middle" x={xFor(18)} y={HEIGHT - 4}>
          6 pm
        </text>
      </svg>
      <figcaption className="tide-chart__legend">
        {fished ? (
          <span className="tide-chart__key">
            <span className="tide-chart__swatch tide-chart__swatch--fished" />
            Fished
          </span>
        ) : null}
        {bite ? (
          <span className="tide-chart__key">
            <span className="tide-chart__swatch tide-chart__swatch--bite" />
            Bite was on
          </span>
        ) : null}
        {hasCurve ? (
          <span className="tide-chart__key">
            <span className="tide-chart__swatch tide-chart__swatch--estimated" />
            Estimated tide
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
