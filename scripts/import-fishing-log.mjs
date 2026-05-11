import { readFile, writeFile } from "fs/promises";
import path from "path";

const OUTPUT_FILE = path.join(process.cwd(), "data", "entries.json");

const MONTHS = new Map([
  ["jan", 1],
  ["january", 1],
  ["feb", 2],
  ["february", 2],
  ["mar", 3],
  ["march", 3],
  ["apr", 4],
  ["april", 4],
  ["may", 5],
  ["jun", 6],
  ["june", 6],
  ["jul", 7],
  ["july", 7],
  ["aug", 8],
  ["august", 8],
  ["sep", 9],
  ["sept", 9],
  ["september", 9],
  ["oct", 10],
  ["october", 10],
  ["nov", 11],
  ["november", 11],
  ["dec", 12],
  ["december", 12],
]);

function optionValue(name, fallback = "") {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
}

const SOURCE_NAME = optionValue("--source", "Fishing Log 2023.csv");
const SOURCE_FILE = path.join(process.cwd(), SOURCE_NAME);
const SOURCE_YEAR = Number(optionValue("--year", "2023"));
const SHOULD_MERGE = process.argv.includes("--merge");

function parseCsv(input) {
  const rows = [];
  let row = [];
  let value = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const nextChar = input[index + 1];

    if (char === '"' && inQuotes && nextChar === '"') {
      value += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(value);
      value = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }

      row.push(value);
      rows.push(row);
      row = [];
      value = "";
      continue;
    }

    value += char;
  }

  if (value || row.length > 0) {
    row.push(value);
    rows.push(row);
  }

  return rows;
}

function compact(values) {
  return values
    .map((value) => value.trim())
    .filter(Boolean);
}

function slug(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeHeader(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function columnMap(headerRow) {
  const headers = headerRow.map(normalizeHeader);
  const first = (...names) =>
    names.map((name) => headers.indexOf(name)).find((index) => index >= 0) ?? -1;
  const all = (name) =>
    headers
      .map((header, index) => (header === name ? index : -1))
      .filter((index) => index >= 0);

  return {
    day: first("day"),
    tides: [first("1st tide"), first("2nd tide"), first("3rd tide"), first("4th tide")],
    fishingCycle: first("fishing"),
    major: first("major", "major fishing"),
    minor: first("minor", "minor fishing"),
    waterLevel: first("water level"),
    pool: first("pool"),
    level: first("level"),
    fished: first("fished?"),
    bite: first("bite"),
    saw: first("saw"),
    hits: first("hits"),
    hookedUp: first("hooked up"),
    landed: first("landed"),
    weight: first("weight"),
    bestLure: first("best lure"),
    notes: all("notes"),
  };
}

function cell(row, index) {
  return index >= 0 ? row[index]?.trim() ?? "" : "";
}

function meaningful(value) {
  const cleaned = value.trim().toLowerCase();
  return Boolean(cleaned && cleaned !== "n/a" && cleaned !== "none" && cleaned !== "?");
}

function numberFromCell(value) {
  const cleaned = value.trim().toLowerCase();

  if (!meaningful(cleaned)) {
    return 0;
  }

  const range = cleaned.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
  if (range) {
    return Number(range[2]);
  }

  const match = cleaned.match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function normalizeTime(raw, fallbackPeriod = "") {
  const value = raw
    .trim()
    .toLowerCase()
    .replace(/^~/, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\./g, "")
    .replace(/:(am|pm)$/, "$1")
    .replace(/\s+/g, "");

  if (!meaningful(value) || value.includes("?")) {
    return "";
  }

  const match = value.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!match) {
    return "";
  }

  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const period = match[3] ?? fallbackPeriod;

  if (period === "pm" && hour !== 12) {
    hour += 12;
  }

  if (period === "am" && hour === 12) {
    hour = 0;
  }

  if (hour > 23 || minute > 59) {
    return "";
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function parseRange(value) {
  const cleaned = value
    .replace(/briefly/i, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\./g, "")
    .trim();

  if (!meaningful(cleaned)) {
    return ["", ""];
  }

  if (/^hour before/i.test(cleaned) && !/(am|pm)/i.test(cleaned)) {
    return ["", ""];
  }

  const rangeMatch = cleaned.match(
    /(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)(?:\s*-\s*)(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|\?)/i,
  );

  if (!rangeMatch) {
    return ["", ""];
  }

  const parts = [rangeMatch[1], rangeMatch[2]];
  const startPeriod = parts[0].toLowerCase().match(/(am|pm)/)?.[1] ?? "";
  const endPeriod = parts[1].toLowerCase().match(/(am|pm)/)?.[1] ?? "";
  const startHour = Number(parts[0].match(/\d{1,2}/)?.[0] ?? "0");
  const endHour = Number(parts[1].match(/\d{1,2}/)?.[0] ?? "0");
  const inferredStartPeriod =
    endPeriod === "am" ||
    (endPeriod === "pm" &&
      startHour > 0 &&
      (startHour <= 4 || startHour < endHour))
      ? endPeriod
      : "";
  const start = normalizeTime(parts[0], startPeriod || inferredStartPeriod);
  const end = normalizeTime(parts[1], endPeriod || startPeriod);

  return [start, end];
}

function monthNumber(value) {
  return MONTHS.get(value.trim().toLowerCase()) ?? 0;
}

function parseDayLabel(label, state) {
  const lower = label.toLowerCase().replace(",", "");
  const numeric = lower.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);

  if (numeric) {
    const year = Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
    const month = Number(numeric[1]);
    const day = Number(numeric[2]);
    state.month = month;
    state.day = day;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  let month = state.month;
  let day = 0;
  let hasExplicitMonth = false;

  for (const [name, candidateMonth] of MONTHS) {
    const match = lower.match(new RegExp(`\\b${name}\\b\\s*(\\d{1,2})`));
    if (match) {
      month = candidateMonth;
      day = Number(match[1]);
      hasExplicitMonth = true;
      break;
    }

    const reversed = lower.match(new RegExp(`\\b(\\d{1,2})\\b.*\\b${name}\\b`));
    if (reversed) {
      month = candidateMonth;
      day = Number(reversed[1]);
      hasExplicitMonth = true;
      break;
    }
  }

  if (!day) {
    const match = lower.match(/\b(\d{1,2})\b/);
    day = match ? Number(match[1]) : 0;
  }

  if (!day || !month) {
    return null;
  }

  if (!hasExplicitMonth && state.day && day < state.day) {
    month += 1;
  }

  state.month = month;
  state.day = day;

  return `${SOURCE_YEAR}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function tideInformation(row, columns, location, chart) {
  const tideLabels = ["1st Tide", "2nd Tide", "3rd Tide", "4th Tide"];
  const tideLines = [
    ["Location", location],
    ...columns.tides.map((index, tideIndex) => [tideLabels[tideIndex], cell(row, index)]),
    ["Fishing cycle", cell(row, columns.fishingCycle)],
    ["Water level", cell(row, columns.waterLevel)],
    ["Pool", cell(row, columns.pool)],
    ["Level", cell(row, columns.level)],
    ["Major fishing", cell(row, columns.major)],
    ["Minor fishing", cell(row, columns.minor)],
    ["Chart", chart],
  ]
    .filter(([, value]) => value?.trim())
    .map(([label, value]) => `${label}: ${value.trim()}`);

  return tideLines.join("\n");
}

function notesFor(row, columns, location, chart) {
  const noteValues = columns.notes
    .map((index) => cell(row, index))
    .filter((value, index, values) => meaningful(value) && values.indexOf(value) === index);

  const noteLines = compact([
    `Location: ${location}`,
    chart ? `Chart: ${chart}` : "",
    `Original day label: ${cell(row, columns.day)}`,
    cell(row, columns.fished) ? `Raw fished time: ${cell(row, columns.fished)}` : "",
    cell(row, columns.bite) ? `Raw bite window: ${cell(row, columns.bite)}` : "",
    cell(row, columns.saw) ? `Raw saw: ${cell(row, columns.saw)}` : "",
    cell(row, columns.hits) ? `Raw hits: ${cell(row, columns.hits)}` : "",
    cell(row, columns.hookedUp)
      ? `Raw hooked up: ${cell(row, columns.hookedUp)}`
      : "",
    cell(row, columns.landed) ? `Raw landed: ${cell(row, columns.landed)}` : "",
    cell(row, columns.weight) ? `Weight: ${cell(row, columns.weight)}` : "",
    ...noteValues,
  ]);

  return noteLines.join("\n");
}

function shouldImport(row, columns) {
  const relevantIndexes = [
    columns.fished,
    columns.bite,
    columns.saw,
    columns.hits,
    columns.hookedUp,
    columns.landed,
    columns.weight,
    columns.bestLure,
    ...columns.notes,
  ];

  return relevantIndexes.some((index) => meaningful(cell(row, index)));
}

async function readExistingEntries() {
  try {
    return JSON.parse(await readFile(OUTPUT_FILE, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function main() {
  const source = await readFile(SOURCE_FILE, "utf8");
  const rows = parseCsv(source);
  const state = { month: 0, day: 0 };
  let columns = null;
  let location = "";
  let chart = "";
  let imported = 0;

  const entries = [];

  for (const row of rows) {
    const firstCell = cell(row, 0);
    const firstCellLower = firstCell.toLowerCase();

    if (firstCellLower === "achievement" || firstCellLower === "achivement") {
      break;
    }

    if (firstCell === "Day") {
      columns = columnMap(row);
      continue;
    }

    if (!firstCell && cell(row, 1)) {
      const section = cell(row, 1);
      const sectionMonth = monthNumber(section);

      if (sectionMonth) {
        state.month = sectionMonth;
        continue;
      }

      location = section;
      chart =
        row
          .find((value) => value.trim().startsWith("Chart:"))
          ?.trim()
          .replace(/^Chart:\s*/i, "") ?? "";
      continue;
    }

    if (!columns || !firstCell || !shouldImport(row, columns)) {
      continue;
    }

    const date = parseDayLabel(firstCell, state);
    if (!date) {
      continue;
    }

    const [fishingStart, fishingEnd] = parseRange(cell(row, columns.fished));
    const [biteWindowStart, biteWindowEnd] = parseRange(cell(row, columns.bite));
    const fishOn = numberFromCell(cell(row, columns.hookedUp));
    const hits =
      columns.hits >= 0 ? numberFromCell(cell(row, columns.hits)) : fishOn;
    const bestLure = cell(row, columns.bestLure);
    imported += 1;

    entries.push({
      id: `import-${date}-${slug(location).slice(0, 24)}-${String(imported).padStart(2, "0")}`,
      date,
      tideInformation: tideInformation(row, columns, location, chart),
      fishingStart,
      fishingEnd,
      biteWindowStart,
      biteWindowEnd,
      fishSeenCaught: numberFromCell(cell(row, columns.saw)),
      hits,
      fishOn,
      fishLanded: numberFromCell(cell(row, columns.landed)),
      bestLure: meaningful(bestLure) && bestLure !== "0" ? bestLure : "",
      notes: notesFor(row, columns, location, chart),
      photos: [],
      createdAt: `${date}T12:00:00.000Z`,
      updatedAt: `${date}T12:00:00.000Z`,
    });
  }

  const existingEntries = SHOULD_MERGE ? await readExistingEntries() : [];
  const importedYearPrefix = `import-${SOURCE_YEAR}-`;
  const mergedEntries = [
    ...existingEntries.filter((entry) => !entry.id?.startsWith(importedYearPrefix)),
    ...entries,
  ];

  mergedEntries.sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    return dateCompare || b.createdAt.localeCompare(a.createdAt);
  });

  await writeFile(OUTPUT_FILE, `${JSON.stringify(mergedEntries, null, 2)}\n`);
  console.log(
    `${SHOULD_MERGE ? "Merged" : "Imported"} ${entries.length} entries from ${SOURCE_NAME} into ${OUTPUT_FILE}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
