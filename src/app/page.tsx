import FishingJournal from "@/components/FishingJournal";
import { getFishingEntries } from "@/lib/fishing-store";

export const dynamic = "force-dynamic";

function localDateString(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

export default async function Home() {
  const entries = await getFishingEntries();

  return <FishingJournal initialEntries={entries} today={localDateString(new Date())} />;
}
