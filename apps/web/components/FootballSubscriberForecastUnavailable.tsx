import FootballNumbersUnavailable from "@/components/FootballNumbersUnavailable";
import SportHubShell from "@/components/pro/SportHubShell";

export default function FootballSubscriberForecastUnavailable({
  sport,
  title,
}: {
  sport: "nfl" | "cfb";
  title: string;
}) {
  const cfb = sport === "cfb";
  return (
    <SportHubShell
      sportKey={sport}
      sportName={cfb ? "CFB" : "NFL"}
      base={cfb ? "/pro/cfb" : "/pro/nfl"}
      title={title}
      summary="Coming soon"
    >
      <FootballNumbersUnavailable sport={sport} title={title} />
    </SportHubShell>
  );
}
