import type { FishingEntry, TideDirection, TideEvent } from "./types";

export const TIDE_EVENT_LABELS = [
  "1st Tide",
  "2nd Tide",
  "3rd Tide",
  "4th Tide",
] as const;

type TideInfoFields = Pick<
  FishingEntry,
  | "tideInformation"
  | "tideRawText"
  | "tideLocation"
  | "fishingCycle"
  | "majorFishingTimes"
  | "minorFishingTimes"
  | "tideEvents"
>;

const TIME_PATTERN = /~?\d{1,2}:\d{2}\s?(?:am|pm|AM|PM)?/g;
const HEIGHT_PATTERN = /-?\d*\.?\d+\s*m\b/i;

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanTime(value: string) {
  return value.replace(/\s+/g, " ").replace(/(\d)([ap]m)\b/gi, "$1 $2").trim();
}

function uniqueStrings(values: string[]) {
  return values.filter((value, index) => value && values.indexOf(value) === index);
}

function timeValues(value: string) {
  return uniqueStrings(
    Array.from(value.matchAll(TIME_PATTERN), (match) => cleanTime(match[0])),
  );
}

export function emptyTideEvent(index: number): TideEvent {
  return {
    label: TIDE_EVENT_LABELS[index] ?? `Tide ${index + 1}`,
    time: "",
    height: "",
    direction: "",
    details: "",
  };
}

function normalizeDirection(value: unknown): TideDirection {
  return value === "high" || value === "low" ? value : "";
}

function normalizeTideEvent(value: unknown, index: number): TideEvent {
  if (!value || typeof value !== "object") {
    return emptyTideEvent(index);
  }

  const record = value as Record<string, unknown>;

  return {
    label: stringValue(record.label) || emptyTideEvent(index).label,
    time: cleanTime(stringValue(record.time)),
    height: stringValue(record.height),
    direction: normalizeDirection(record.direction),
    details: stringValue(record.details),
  };
}

function normalizeTideEvents(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((event, index) => normalizeTideEvent(event, index))
    .filter(
      (event) =>
        event.time || event.height || event.details || event.label !== emptyTideEvent(0).label,
    );
}

function parseDirection(value: string): TideDirection {
  if (value.includes("▲")) {
    return "high";
  }

  if (value.includes("▼")) {
    return "low";
  }

  return "";
}

function eventFromValue(label: string, value: string, index: number): TideEvent {
  const compact = value.replace(/\s+/g, " ").trim();
  const time = timeValues(compact)[0] ?? "";
  const height = compact.match(HEIGHT_PATTERN)?.[0] ?? "";

  return {
    label: label || emptyTideEvent(index).label,
    time,
    height,
    direction: parseDirection(compact),
    details: compact,
  };
}

function parseCompactTideEvents(value: string) {
  const matches = Array.from(
    value.matchAll(/(~?\d{1,2}:\d{2}\s?(?:am|pm|AM|PM)?)\s+(-?\d*\.?\d+\s*m\b)/gi),
  );

  if (matches.length === 0) {
    return [];
  }

  return matches.map((match, index) => ({
    label: TIDE_EVENT_LABELS[index] ?? `Tide ${index + 1}`,
    time: cleanTime(match[1]),
    height: match[2].replace(/\s+/g, " ").trim(),
    direction: "" as TideDirection,
    details: `${cleanTime(match[1])} ${match[2].replace(/\s+/g, " ").trim()}`,
  }));
}

function parseCompactTideInfo(rawText: string) {
  const segments = rawText
    .split(/\t+/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return null;
  }

  const tideIndex = segments.findIndex((segment) => HEIGHT_PATTERN.test(segment));
  const nonTideSegments = segments.filter((_, index) => index !== tideIndex);
  const tideEvents =
    tideIndex >= 0 ? parseCompactTideEvents(segments[tideIndex]) : [];

  return {
    tideLocation: "",
    fishingCycle: "",
    majorFishingTimes: timeValues(nonTideSegments[0] ?? ""),
    minorFishingTimes: timeValues(nonTideSegments[1] ?? ""),
    tideEvents,
  };
}

function parseLabeledTideInfo(rawText: string) {
  const result = {
    tideLocation: "",
    fishingCycle: "",
    majorFishingTimes: [] as string[],
    minorFishingTimes: [] as string[],
    tideEvents: [] as TideEvent[],
  };
  let activeSection: "major" | "minor" | "" = "";

  for (const rawLine of rawText.split("\n")) {
    const line = rawLine.trim();

    if (!line) {
      continue;
    }

    const labeledLine = line.match(/^([^:]+):\s*(.*)$/);

    if (!labeledLine) {
      const times = timeValues(line);

      if (activeSection === "major") {
        result.majorFishingTimes.push(...times);
      } else if (activeSection === "minor") {
        result.minorFishingTimes.push(...times);
      }

      continue;
    }

    const [, label, rawValue] = labeledLine;
    const normalizedLabel = label.trim().toLowerCase();
    const value = rawValue.trim();

    if (normalizedLabel === "location") {
      result.tideLocation = value;
      activeSection = "";
      continue;
    }

    if (normalizedLabel === "fishing cycle") {
      result.fishingCycle = value;
      activeSection = "";
      continue;
    }

    if (normalizedLabel === "major fishing") {
      result.majorFishingTimes.push(...timeValues(value));
      activeSection = "major";
      continue;
    }

    if (normalizedLabel === "minor fishing") {
      result.minorFishingTimes.push(...timeValues(value));
      activeSection = "minor";
      continue;
    }

    if (/^\d+(st|nd|rd|th)\s+tide$/i.test(normalizedLabel)) {
      result.tideEvents.push(
        eventFromValue(label.trim(), value, result.tideEvents.length),
      );
      activeSection = "";
    }
  }

  return result;
}

function buildTideInformation({
  tideLocation,
  fishingCycle,
  majorFishingTimes,
  minorFishingTimes,
  tideEvents,
  tideRawText,
}: Omit<TideInfoFields, "tideInformation">) {
  const lines = [
    tideLocation ? `Location: ${tideLocation}` : "",
    ...tideEvents.map((event, index) => {
      const fallbackLabel = event.label || TIDE_EVENT_LABELS[index] || `Tide ${index + 1}`;
      const parts = [event.time, event.direction === "high" ? "▲" : "", event.direction === "low" ? "▼" : "", event.height]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      if (parts) {
        return `${fallbackLabel}: ${parts}`;
      }

      return event.details
        ? `${fallbackLabel}: ${event.details}`
        : "";
    }),
    fishingCycle ? `Fishing cycle: ${fishingCycle}` : "",
    majorFishingTimes.length > 0
      ? `Major fishing: ${majorFishingTimes.join("\n")}`
      : "",
    minorFishingTimes.length > 0
      ? `Minor fishing: ${minorFishingTimes.join("\n")}`
      : "",
  ].filter(Boolean);

  return lines.length > 0 ? lines.join("\n") : tideRawText;
}

export function formatTideEvent(event: TideEvent) {
  if (event.details) {
    return event.details;
  }

  return [event.time, event.direction === "high" ? "▲" : "", event.direction === "low" ? "▼" : "", event.height]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTideInfo(
  input: Partial<TideInfoFields>,
): TideInfoFields {
  const tideRawText = stringValue(input.tideRawText) || stringValue(input.tideInformation);
  const compactParse =
    tideRawText.includes("\t") && !tideRawText.includes("\n")
      ? parseCompactTideInfo(tideRawText)
      : null;
  const parsed = compactParse ?? parseLabeledTideInfo(tideRawText);
  const majorFishingTimes = uniqueStrings(
    (Array.isArray(input.majorFishingTimes)
      ? input.majorFishingTimes
      : parsed.majorFishingTimes
    ).map((value) => cleanTime(stringValue(value))).filter(Boolean),
  );
  const minorFishingTimes = uniqueStrings(
    (Array.isArray(input.minorFishingTimes)
      ? input.minorFishingTimes
      : parsed.minorFishingTimes
    ).map((value) => cleanTime(stringValue(value))).filter(Boolean),
  );
  const tideEvents = (
    normalizeTideEvents(input.tideEvents).length > 0
      ? normalizeTideEvents(input.tideEvents)
      : parsed.tideEvents
  ).map((event, index) => normalizeTideEvent(event, index)).filter((event) => {
    return event.time || event.height || event.details;
  });
  const tideLocation = stringValue(input.tideLocation) || parsed.tideLocation;
  const fishingCycle = stringValue(input.fishingCycle) || parsed.fishingCycle;

  return {
    tideRawText,
    tideLocation,
    fishingCycle,
    majorFishingTimes,
    minorFishingTimes,
    tideEvents,
    tideInformation: buildTideInformation({
      tideRawText,
      tideLocation,
      fishingCycle,
      majorFishingTimes,
      minorFishingTimes,
      tideEvents,
    }),
  };
}
