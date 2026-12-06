import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AudioLines, Check, FileText, Minus, UserRound } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis, LabelList } from "recharts";
import { toast } from "sonner";
import { Screen } from "@/components/voicecare/AppShell";
import { dayKey, loadSampleData, sessionsQuery } from "@/lib/voicecare/data";
import { recomputeScore } from "@/lib/voicecare/score.functions";
import type { TapSession, VoiceSession } from "@/lib/voicecare/metrics";

export const Route = createFileRoute("/_authenticated/summary")({
  head: () => ({
    meta: [
      { title: "Your voice and tap data — VoiceCare" },
      { name: "description", content: "Your last 7 days of voice and tapping measures." },
      { property: "og:title", content: "Your voice and tap data — VoiceCare" },
      { property: "og:description", content: "Your last 7 days of voice and tapping measures." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Summary,
});

const short = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });

function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.now() - (n - 1 - i) * 86400000);
    return { key: dayKey(d.toISOString()), date: d };
  });
}

function byDay<T extends { recorded_at: string }>(rows: T[]) {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(dayKey(r.recorded_at), [...(m.get(dayKey(r.recorded_at)) ?? []), r]);
  return m;
}

function avg(xs: (number | null)[]) {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

function Compare({ title, value, unit, desc, latest, first, firstLabel, lowerBetter = false, pct = false }: { title: string; value: number | null; unit: string; desc: string; latest: number | null; first: number | null; firstLabel: string; lowerBetter?: boolean; pct?: boolean }) {
  const diff = latest !== null && first !== null ? latest - first : null;
  const u = pct ? "percentage points" : unit;
  return (
    <div className="rounded-3xl border border-input p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-base font-semibold">{title}</p>
        <p className="text-lg font-semibold">{value === null ? "—" : `${Math.round(value)}${pct ? "%" : " " + unit}`}</p>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
      {diff !== null && first !== null && (
        <p className="mt-2 text-sm text-muted-foreground">
          {Math.abs(Math.round(diff))} {u} {diff >= 0 ? "higher" : "lower"} · from {Math.round(first)}{pct ? "%" : ""} on {firstLabel}
          {lowerBetter ? "" : ""}
        </p>
      )}
    </div>
  );
}

function Summary() {
  const { data, isLoading } = useQuery(sessionsQuery);
  const qc = useQueryClient();
  const recompute = useServerFn(recomputeScore);
  const [loading, setLoading] = useState(false);
  const voice: VoiceSession[] = data?.voice ?? [];
  const taps: TapSession[] = data?.taps ?? [];
  const days = lastDays(7);
  const vDay = byDay(voice);
  const tDay = byDay(taps);
  const first = days[0];
  const last = days[days.length - 1];

  const chart = days.map((d) => ({ label: d.date.toLocaleDateString(undefined, { weekday: "short" }), day: d.date.getDate(), pitch: (() => { const a = avg((vDay.get(d.key) ?? []).map((r) => r.pitch_hz)); return a === null ? null : Math.round(a); })() }));
  const withPitch = chart.filter((c) => c.pitch !== null);
  const latestPitch = withPitch[withPitch.length - 1]?.pitch ?? null;
  const firstPitch = withPitch[0]?.pitch ?? null;

  const inWindow = <T extends { recorded_at: string }>(rows: T[]) => rows.filter((r) => dayKey(r.recorded_at) >= (first?.key ?? ""));
  const vw = inWindow(voice);
  const tw = inWindow(taps);
  const vFirst = vw[0] ?? null, vLast = vw[vw.length - 1] ?? null;
  const tFirst = tw[0] ?? null, tLast = tw[tw.length - 1] ?? null;
  const lbl = (r: { recorded_at: string } | null) => (r ? short(new Date(r.recorded_at)) : "");
  const recordedDays = days.filter((d) => vDay.has(d.key) || tDay.has(d.key));
  const missed = days.filter((d) => !vDay.has(d.key) && !tDay.has(d.key));

  async function sample() {
    setLoading(true);
    try {
      await loadSampleData();
      await recompute().catch(() => undefined);
      await qc.invalidateQueries({ queryKey: ["sessions"] });
    } catch {
      toast.error("Couldn't load sample data.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <div className="px-6 pt-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border"><UserRound className="h-5 w-5 text-primary" aria-hidden /></div>
        <h1 className="mt-6 text-3xl font-semibold leading-tight tracking-tight">Your voice and tap data</h1>
        <p className="mt-1 text-base text-muted-foreground">Past 7 days · {first && short(first.date)} – {last && short(last.date)}, {last?.date.getFullYear()} · Voice + tapping</p>
        <Link to="/report" className="mt-4 flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary text-base font-semibold text-primary-foreground"><FileText className="h-5 w-5" aria-hidden />Doctor visit report</Link>
      </div>

      {!isLoading && voice.length + taps.length === 0 && (
        <div className="mx-6 mt-6 rounded-3xl bg-accent p-5">
          <p className="font-semibold">No check-ins yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Do your first daily check-in from Home. Want to explore first? Load illustrative sample data (you can't undo this from the app).</p>
          <button onClick={sample} disabled={loading} className="mt-3 rounded-xl border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-60">{loading ? "Loading…" : "Load sample data"}</button>
        </div>
      )}

      <div className="flex flex-col gap-8 px-6 pt-6">
        <section className="rounded-3xl border border-input p-5">
          <h2 className="text-xl font-semibold">Voice pitch</h2>
          <p className="mt-1 text-base text-muted-foreground">How high or low your voice sounds.</p>
          <div className="mt-4 flex items-start justify-between">
            <div>
              <p className="text-4xl font-semibold">{latestPitch ?? "—"} <span className="text-lg font-normal">Hz</span></p>
              <p className="text-sm text-muted-foreground">Latest</p>
            </div>
            {latestPitch !== null && firstPitch !== null && withPitch.length > 1 && (
              <div className="text-right">
                <p className="text-base font-semibold">{Math.abs(latestPitch - firstPitch)} Hz {latestPitch >= firstPitch ? "higher" : "lower"}</p>
                <p className="text-sm text-muted-foreground">than {withPitch[0]?.label} {withPitch[0]?.day}</p>
              </div>
            )}
          </div>
          <div className="mt-4 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 20, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--color-muted)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis domain={["dataMin - 5", "dataMax + 5"]} tickLine={false} axisLine={false} fontSize={12} />
                <Line dataKey="pitch" stroke="var(--color-primary)" strokeWidth={2} dot={{ r: 3, fill: "var(--color-primary)" }} connectNulls={false} isAnimationActive={false}>
                  <LabelList dataKey="pitch" position="top" fontSize={11} fill="var(--color-primary)" />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-sm text-muted-foreground"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-primary" />Daily average{missed.length ? ` · No recording on ${missed.map((m) => short(m.date)).join(", ")}` : ""}</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Tapping data</h2>
          <p className="text-sm text-muted-foreground">Latest{tLast ? `, ${lbl(tLast)}` : ""} · Compared with {lbl(tFirst) || "first in week"}</p>
          <div className="mt-4 flex flex-col gap-3">
            <Compare title="Alternating taps" value={tLast?.tap_count ?? null} unit="taps" desc="Total taps completed in the 30-second alternating task." latest={tLast?.tap_count ?? null} first={tw.length > 1 ? tFirst?.tap_count ?? null : null} firstLabel={lbl(tFirst)} />
            <Compare title="Tap rhythm consistency" value={tLast?.rhythm_consistency ?? null} unit="%" pct desc="How consistently you switched between left and right targets." latest={tLast?.rhythm_consistency ?? null} first={tw.length > 1 ? tFirst?.rhythm_consistency ?? null : null} firstLabel={lbl(tFirst)} />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Tapping results can vary with hand speed, finger control, and task consistency.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Other voice measures</h2>
          <p className="text-sm text-muted-foreground">Latest{vLast ? `, ${lbl(vLast)}` : ""} · Compared with {lbl(vFirst) || "first in week"}</p>
          <div className="mt-4 flex flex-col gap-3">
            <Compare title="Speaking pace" value={vLast?.speaking_pace ?? null} unit="words/min" desc="How many words you say in a minute." latest={vLast?.speaking_pace ?? null} first={vw.length > 1 ? vFirst?.speaking_pace ?? null : null} firstLabel={lbl(vFirst)} />
            <Compare title="Time pausing" value={vLast?.pause_pct ?? null} unit="%" pct lowerBetter desc="The share of your recording spent in silence." latest={vLast?.pause_pct ?? null} first={vw.length > 1 ? vFirst?.pause_pct ?? null : null} firstLabel={lbl(vFirst)} />
            <Compare title="Voice loudness" value={vLast?.loudness_db ?? null} unit="dB" desc="How strong your voice is (relative to your phone's microphone)." latest={vLast?.loudness_db ?? null} first={vw.length > 1 ? vFirst?.loudness_db ?? null : null} firstLabel={lbl(vFirst)} />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Voice measures can vary with your surroundings and how you speak each day.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Your recordings</h2>
          <div className="mt-4 rounded-3xl bg-accent p-5">
            <div className="flex items-center justify-between"><p className="text-lg font-semibold">{recordedDays.length} of 7 days recorded</p><p className="text-sm text-muted-foreground">Past 7 days</p></div>
            <div className="mt-4 flex justify-between">
              {days.map((d) => {
                const done = vDay.has(d.key) || tDay.has(d.key);
                return (
                  <div key={d.key} className="flex flex-col items-center gap-2">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full ${done ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground"}`}>{done ? <Check className="h-4 w-4" aria-label="Recorded" /> : <Minus className="h-4 w-4" aria-label="No recording" />}</span>
                    <span className="text-sm text-muted-foreground">{d.date.getDate()}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <ul className="mt-2">
            {[...voice].reverse().slice(0, 5).map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-b border-border py-4">
                <span className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-accent"><AudioLines className="h-[22px] w-[22px] text-primary" aria-hidden /></span>
                <div className="flex-1"><p className="text-base font-medium">{new Date(r.recorded_at).toLocaleDateString(undefined, { weekday: "long" })}</p><p className="text-xs text-muted-foreground">{short(new Date(r.recorded_at))} · {Math.round(r.duration_sec ?? 0)} sec</p></div>
                <p className="flex items-center gap-1 text-xs text-primary"><Check className="h-3.5 w-3.5" aria-hidden />Recorded</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Screen>
  );
}
