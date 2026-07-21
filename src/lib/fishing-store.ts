import { promises as fs } from "fs";
import path from "path";
import { normalizeTideInfo } from "./tide-info";
import type { FishingEntry, FishingPhoto } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const ENTRIES_PATH = path.join(DATA_DIR, "entries.json");
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "fishing");

async function ensureStorage() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

function sortEntries(entries: FishingEntry[]) {
  return entries.sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    return dateCompare || b.createdAt.localeCompare(a.createdAt);
  });
}

type FishingEntryInput = Omit<FishingEntry, "createdAt" | "updatedAt">;

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

function numberValue(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function normalizePhotos(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value as FishingPhoto[];
}

function normalizeFishingEntry(entry: unknown) {
  const raw = entry as Partial<FishingEntry> & Record<string, unknown>;
  const tideInfo = normalizeTideInfo({
    tideInformation: stringValue(raw.tideInformation),
    tideRawText: stringValue(raw.tideRawText),
    tideLocation: stringValue(raw.tideLocation),
    fishingCycle: stringValue(raw.fishingCycle),
    majorFishingTimes: raw.majorFishingTimes,
    minorFishingTimes: raw.minorFishingTimes,
    tideEvents: raw.tideEvents,
  });

  return {
    id: stringValue(raw.id),
    date: stringValue(raw.date),
    ...tideInfo,
    fishingStart: stringValue(raw.fishingStart),
    fishingEnd: stringValue(raw.fishingEnd),
    biteWindowStart: stringValue(raw.biteWindowStart),
    biteWindowEnd: stringValue(raw.biteWindowEnd),
    fishSeenCaught: numberValue(raw.fishSeenCaught),
    hits: numberValue(raw.hits),
    fishOn: numberValue(raw.fishOn),
    fishLanded: numberValue(raw.fishLanded),
    bestLure: stringValue(raw.bestLure),
    notes: stringValue(raw.notes),
    photos: normalizePhotos(raw.photos),
    createdAt: stringValue(raw.createdAt),
    updatedAt: stringValue(raw.updatedAt),
  } satisfies FishingEntry;
}

export async function getFishingEntries(): Promise<FishingEntry[]> {
  await ensureStorage();

  try {
    const file = await fs.readFile(ENTRIES_PATH, "utf8");
    const entries = JSON.parse(file);

    if (!Array.isArray(entries)) {
      return [];
    }

    return sortEntries(entries.map((entry) => normalizeFishingEntry(entry)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function writeFishingEntries(entries: FishingEntry[]) {
  await ensureStorage();
  const tmpPath = `${ENTRIES_PATH}.tmp`;

  await fs.writeFile(tmpPath, JSON.stringify(sortEntries(entries), null, 2));
  await fs.rename(tmpPath, ENTRIES_PATH);
}

function cleanFileName(name: string) {
  const fallback = "fishing-photo";
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return cleaned || fallback;
}

export async function saveFishingPhotos(entryId: string, files: File[]) {
  const entryUploadDir = path.join(UPLOAD_DIR, entryId);
  await fs.mkdir(entryUploadDir, { recursive: true });

  const photos: FishingPhoto[] = [];

  for (const file of files) {
    if (file.size === 0) {
      continue;
    }

    const photoId = crypto.randomUUID();
    const fileName = `${photoId}-${cleanFileName(file.name)}`;
    const filePath = path.join(entryUploadDir, fileName);
    const arrayBuffer = await file.arrayBuffer();

    await fs.writeFile(filePath, Buffer.from(arrayBuffer));

    photos.push({
      id: photoId,
      fileName,
      originalName: file.name,
      url: `/uploads/fishing/${entryId}/${fileName}`,
      size: file.size,
      type: file.type,
    });
  }

  return photos;
}

export async function createFishingEntry(
  entry: FishingEntryInput,
) {
  const now = new Date().toISOString();
  const entries = await getFishingEntries();
  const savedEntry = normalizeFishingEntry({
    ...entry,
    createdAt: now,
    updatedAt: now,
  });

  await writeFishingEntries([savedEntry, ...entries]);

  return savedEntry;
}

export async function getFishingEntry(entryId: string) {
  const entries = await getFishingEntries();
  return entries.find((entry) => entry.id === entryId);
}

export async function updateFishingEntry(
  entryId: string,
  entry: Omit<FishingEntryInput, "id">,
) {
  const now = new Date().toISOString();
  const entries = await getFishingEntries();
  const existingEntry = entries.find((current) => current.id === entryId);

  if (!existingEntry) {
    return null;
  }

  const updatedEntry = normalizeFishingEntry({
    ...existingEntry,
    ...entry,
    id: entryId,
    photos: [...existingEntry.photos, ...entry.photos],
    updatedAt: now,
  });

  await writeFishingEntries(
    entries.map((current) => (current.id === entryId ? updatedEntry : current)),
  );

  return updatedEntry;
}

export async function deleteFishingEntry(entryId: string) {
  const entries = await getFishingEntries();
  const entryToDelete = entries.find((entry) => entry.id === entryId);

  if (!entryToDelete) {
    return null;
  }

  await writeFishingEntries(
    entries.filter((entry) => entry.id !== entryId),
  );

  await fs.rm(path.join(UPLOAD_DIR, entryId), { recursive: true, force: true });

  return entryToDelete;
}
