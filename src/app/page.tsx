import FishingJournal from "@/components/FishingJournal";
import { getFishingEntries } from "@/lib/fishing-store";

export const dynamic = "force-dynamic";

export default async function Home() {
  const entries = await getFishingEntries();

  return <FishingJournal initialEntries={entries} />;
}
