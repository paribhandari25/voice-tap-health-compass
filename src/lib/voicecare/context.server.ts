import { featureChanges, progressionScore, formatValue, type TapSession, type VoiceSession } from "./metrics";

/** Builds the grounding text the assistant sees. The numeric score is deliberately never included. */
export function buildPatientContext(name: string, voice: VoiceSession[], taps: TapSession[]): string {
  const changes = featureChanges(voice, taps);
  const result = progressionScore(changes);
  const ranked = result
    ? Object.entries(result.contributions).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    : [];
  const overall = !result
    ? "Not enough check-ins yet to compare with baseline (need more than 3 of each task)."
    : result.score > 0.3
      ? "Overall pattern: measures have moved somewhat in the less favourable direction since baseline."
      : result.score < -0.3
        ? "Overall pattern: measures have moved somewhat in the more favourable direction since baseline."
        : "Overall pattern: measures are broadly similar to baseline.";
  const lines = changes.map(
    (c) =>
      `- ${c.label}: baseline ${formatValue(c.baseline, c.unit)}, recent ${formatValue(c.latest, c.unit)}, change ${c.change === null ? "n/a" : (c.change > 0 ? "+" : "") + c.change.toFixed(1) + " " + c.unit}, direction ${c.direction}. Meaning: ${c.explain}`,
  );
  const first = voice[0]?.recorded_at ?? taps[0]?.recorded_at;
  return [
    `Patient first name: ${name}`,
    `Voice check-ins: ${voice.length}. Tapping check-ins: ${taps.length}. First check-in: ${first ? first.slice(0, 10) : "none"}.`,
    `Baseline = average of the first 3 check-ins; recent = average of the last 3.`,
    overall,
    `Features driving the change, most influential first: ${ranked.map(([k]) => k).join(", ") || "n/a"}.`,
    "Per-feature changes:",
    ...lines,
  ].join("\n");
}
