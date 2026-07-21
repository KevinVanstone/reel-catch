import { NextRequest, NextResponse } from "next/server";
import {
  createFishingEntry,
  deleteFishingEntry,
  getFishingEntry,
  getFishingEntries,
  saveFishingPhotos,
  updateFishingEntry,
} from "@/lib/fishing-store";
import { normalizeTideInfo } from "@/lib/tide-info";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function textValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(formData: FormData, key: string) {
  const value = Number(textValue(formData, key));
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function photoFiles(formData: FormData) {
  return formData
    .getAll("photos")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

function jsonValue(formData: FormData, key: string) {
  const value = textValue(formData, key);

  if (!value) {
    return [];
  }

  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

function entryValues(formData: FormData, id: string, photos = [] as File[]) {
  const tideInfo = normalizeTideInfo({
    tideRawText: textValue(formData, "tideRawText"),
    tideLocation: textValue(formData, "tideLocation"),
    fishingCycle: textValue(formData, "fishingCycle"),
    majorFishingTimes: jsonValue(formData, "majorFishingTimes"),
    minorFishingTimes: jsonValue(formData, "minorFishingTimes"),
    tideEvents: jsonValue(formData, "tideEvents"),
  });

  return {
    id,
    date: textValue(formData, "date"),
    ...tideInfo,
    fishingStart: textValue(formData, "fishingStart"),
    fishingEnd: textValue(formData, "fishingEnd"),
    biteWindowStart: textValue(formData, "biteWindowStart"),
    biteWindowEnd: textValue(formData, "biteWindowEnd"),
    fishSeenCaught: numberValue(formData, "fishSeenCaught"),
    hits: numberValue(formData, "hits"),
    fishOn: numberValue(formData, "fishOn"),
    fishLanded: numberValue(formData, "fishLanded"),
    bestLure: textValue(formData, "bestLure"),
    notes: textValue(formData, "notes"),
    photos,
  };
}

export async function GET() {
  const entries = await getFishingEntries();
  return NextResponse.json({ entries });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const id = crypto.randomUUID();
  const entryValuesDraft = entryValues(formData, id);

  if (!entryValuesDraft.date) {
    return NextResponse.json(
      { message: "A fishing date is required." },
      { status: 400 },
    );
  }

  const photos = await saveFishingPhotos(id, photoFiles(formData));
  const entry = await createFishingEntry({
    ...entryValuesDraft,
    photos,
  });

  return NextResponse.json({ entry }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const formData = await request.formData();
  const entryId = textValue(formData, "entryId");

  if (!entryId) {
    return NextResponse.json(
      { message: "An entry id is required to update a day." },
      { status: 400 },
    );
  }

  const existingEntry = await getFishingEntry(entryId);

  if (!existingEntry) {
    return NextResponse.json(
      { message: "That fishing entry could not be found." },
      { status: 404 },
    );
  }

  const entryValuesDraft = entryValues(formData, entryId);

  if (!entryValuesDraft.date) {
    return NextResponse.json(
      { message: "A fishing date is required." },
      { status: 400 },
    );
  }

  const photos = await saveFishingPhotos(entryId, photoFiles(formData));
  const entry = await updateFishingEntry(entryId, {
    ...entryValuesDraft,
    photos,
  });

  if (!entry) {
    return NextResponse.json(
      { message: "That fishing entry could not be found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ entry });
}

export async function DELETE(request: NextRequest) {
  const entryId = request.nextUrl.searchParams.get("entryId")?.trim() ?? "";

  if (!entryId) {
    return NextResponse.json(
      { message: "An entry id is required to delete a day." },
      { status: 400 },
    );
  }

  const entry = await deleteFishingEntry(entryId);

  if (!entry) {
    return NextResponse.json(
      { message: "That fishing entry could not be found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ entry });
}
