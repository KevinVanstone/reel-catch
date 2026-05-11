import { promises as fs } from "fs";
import path from "path";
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

export async function getFishingEntries(): Promise<FishingEntry[]> {
  await ensureStorage();

  try {
    const file = await fs.readFile(ENTRIES_PATH, "utf8");
    const entries = JSON.parse(file);

    if (!Array.isArray(entries)) {
      return [];
    }

    return sortEntries(entries as FishingEntry[]);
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
  entry: Omit<FishingEntry, "createdAt" | "updatedAt">,
) {
  const now = new Date().toISOString();
  const entries = await getFishingEntries();
  const savedEntry: FishingEntry = {
    ...entry,
    createdAt: now,
    updatedAt: now,
  };

  await writeFishingEntries([savedEntry, ...entries]);

  return savedEntry;
}
