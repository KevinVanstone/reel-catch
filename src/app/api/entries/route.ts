import { NextRequest, NextResponse } from "next/server";
import {
  createFishingEntry,
  getFishingEntries,
  saveFishingPhotos,
} from "@/lib/fishing-store";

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

export async function GET() {
  const entries = await getFishingEntries();
  return NextResponse.json({ entries });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const date = textValue(formData, "date");

  if (!date) {
    return NextResponse.json(
      { message: "A fishing date is required." },
      { status: 400 },
    );
  }

  const id = crypto.randomUUID();
  const photos = await saveFishingPhotos(id, photoFiles(formData));
  const entry = await createFishingEntry({
    id,
    date,
    tideInformation: textValue(formData, "tideInformation"),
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
  });

  return NextResponse.json({ entry }, { status: 201 });
}
