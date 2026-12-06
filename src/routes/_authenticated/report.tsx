import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Screen } from "@/components/voicecare/AppShell";
import { dayKey, profileQuery, sessionsQuery } from "@/lib/voicecare/data";
import { featureChanges, formatValue } from "@/lib/voicecare/metrics";

export const Route = createFileRoute("/_authenticated/report")({
  head: () => ({
    meta: [
      { title: "Doctor visit report — VoiceCare" },
      { name: "description", content: "A printable summary of your check-ins to share at your next appointment." },
      { property: "og:title", content: "Doctor visit report — VoiceCare" },
      { property: "og:description", content: "A printable summary of your check-ins." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Report,
});

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function Report() {
  const { data } = useQuery(sessionsQuery);
  const profile = useQuery(profileQuery);
  const voice = data?.voice ?? [];
  const taps = data?.taps ?? [];
  const changes = featureChanges(voice, taps);
  const all = [...voice, ...taps].map((r) => r.recorded_at).sort();
  const firstAt = all[0];
  const lastAt = all[all.length - 1];
  const activeDays = new Set(all.map(dayKey)).size;
  const spanDays = firstAt && lastAt ? Math.round((Date.parse(lastAt) - Date.parse(firstAt)) / 86400000) + 1 : 0;
  const notable = changes.filter((c) => c.direction === "worse" || c.direction === "better");

  return (
    <Screen nav={false}>
      <div className="px-6 pb-12 pt-6">
        <div className="no-print flex items-center justify-between">
          <Link to="/summary" className="flex items-center gap-1.5 text-base text-primary"><ArrowLeft className="h-5 w-5" aria-hidden />Back</Link>
          <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Printer className="h-4 w-4" aria-hidden />Print / Save PDF</button>
        </div>

        <p className="mt-8 text-xs font-semibold tracking-[1.1px] text-primary">VOICECARE · PATIENT SUMMARY</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Doctor visit report</h1>
        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Patient</dt><dd>{profile.data?.name} {profile.data?.email ? `(${profile.data.email})` : ""}</dd>
          <dt className="text-muted-foreground">Generated</dt><dd>{fmt(new Date().toISOString())}</dd>
          <dt className="text-muted-foreground">Tracking period</dt><dd>{firstAt && lastAt ? `${fmt(firstAt)} – ${fmt(lastAt)}` : "No data yet"}</dd>
          <dt className="text-muted-foreground">Adherence</dt><dd>{activeDays} of {spanDays} days with a check-in</dd>
          <dt className="text-muted-foreground">Tasks completed</dt><dd>{voice.length} voice · {taps.length} tapping</dd>
        </dl>

        <h2 className="mt-8 text-xl font-semibold">Summary</h2>
        <div className="mt-2 rounded-2xl bg-muted p-4 text-sm leading-relaxed">
          {voice.length + taps.length === 0 ? (
            <p>No check-ins have been recorded yet.</p>
          ) : notable.length === 0 ? (
            <p>Compared with the patient's own baseline (average of the first 3 check-ins), recent measures (average of the last 3) are broadly stable, or there is not yet enough data to compare.</p>
          ) : (
            <ul className="list-disc space-y-1 pl-5">
              {notable.map((c) => (
                <li key={c.key}><strong>{c.label}</strong> {c.direction === "worse" ? "moved in the less favourable direction" : "moved in the more favourable direction"}: {formatValue(c.baseline, c.unit)} → {formatValue(c.latest, c.unit)}.</li>
              ))}
            </ul>
          )}
        </div>

        <h2 className="mt-8 text-xl font-semibold">Measures vs. baseline</h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead><tr className="border-b border-input text-muted-foreground"><th className="py-2 font-medium">Measure</th><th className="py-2 font-medium">Baseline</th><th className="py-2 font-medium">Recent</th><th className="py-2 font-medium">Trend</th></tr></thead>
          <tbody>
            {changes.map((c) => (
              <tr key={c.key} className="border-b border-border">
                <td className="py-2.5 pr-2">{c.label}</td>
                <td className="py-2.5 pr-2">{formatValue(c.baseline, c.unit)}</td>
                <td className="py-2.5 pr-2">{formatValue(c.latest, c.unit)}</td>
                <td className="py-2.5">{c.direction === "unknown" ? "Not enough data" : c.direction === "stable" ? "Stable" : c.direction === "worse" ? "Less favourable" : "More favourable"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-8 text-xl font-semibold">Notes for the visit</h2>
        <div className="mt-2 h-28 rounded-2xl border border-input" aria-label="Space for handwritten notes" />

        <p className="mt-8 text-xs text-muted-foreground">Measurements come from at-home smartphone tasks (sustained “aah” voice sample up to 10 seconds and 30-second alternating finger tapping) and can vary with medication timing, fatigue and surroundings. This report supports, and does not replace, clinical assessment such as the MDS-UPDRS. It is not a diagnosis.</p>
      </div>
    </Screen>
  );
}
