import InjuryNewsFeedSection from "@/components/pro/InjuryNewsFeedSection";
import { fetchNflInjuryUpdates } from "@/lib/nfl-injury-updates";

export default async function TeamInjuryUpdates({ team }: { team: string }) {
  const updates = await fetchNflInjuryUpdates({ team, limit: 10 });
  return (
    <div className="mb-6 [&>section]:px-0 [&>section]:pt-0">
      <InjuryNewsFeedSection sportLabel="NFL" updates={updates} />
    </div>
  );
}
