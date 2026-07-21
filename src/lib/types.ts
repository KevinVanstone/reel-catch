export type FishingPhoto = {
  id: string;
  fileName: string;
  originalName: string;
  url: string;
  size: number;
  type: string;
};

export type TideDirection = "" | "high" | "low";

export type TideEvent = {
  label: string;
  time: string;
  height: string;
  direction: TideDirection;
  details: string;
};

export type FishingEntry = {
  id: string;
  date: string;
  tideInformation: string;
  tideRawText: string;
  tideLocation: string;
  fishingCycle: string;
  majorFishingTimes: string[];
  minorFishingTimes: string[];
  tideEvents: TideEvent[];
  fishingStart: string;
  fishingEnd: string;
  biteWindowStart: string;
  biteWindowEnd: string;
  fishSeenCaught: number;
  hits: number;
  fishOn: number;
  fishLanded: number;
  bestLure: string;
  notes: string;
  photos: FishingPhoto[];
  createdAt: string;
  updatedAt: string;
};

export type FishingEntryDraft = Omit<
  FishingEntry,
  "id" | "photos" | "createdAt" | "updatedAt"
>;
