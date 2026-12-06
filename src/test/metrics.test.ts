import { describe, expect, it } from "vitest";
import { featureChanges, progressionScore, type TapSession, type VoiceSession } from "@/lib/voicecare/metrics";

const v = (i: number, loud: number, pause: number): VoiceSession => ({
  id: String(i), recorded_at: `2026-11-0${i}`, pitch_hz: 180, pitch_variability: 20,
  speaking_pace: 120, pause_pct: pause, loudness_db: loud, duration_sec: 20,
});
const t = (i: number, taps: number): TapSession => ({
  id: String(i), recorded_at: `2026-11-0${i}`, tap_count: taps, rhythm_consistency: 85, mean_interval_ms: 300, accuracy_pct: 95,
});

describe("baseline comparison and progression score", () => {
  it("has no score until there are sessions beyond the baseline", () => {
    const ch = featureChanges([v(1, 60, 20), v(2, 60, 20)], [t(1, 50)]);
    expect(progressionScore(ch)).toBeNull();
  });

  it("is zero when nothing changes from baseline", () => {
    const voice = [1, 2, 3, 4, 5, 6].map((i) => v(i, 60, 20));
    const taps = [1, 2, 3, 4, 5, 6].map((i) => t(i, 50));
    expect(progressionScore(featureChanges(voice, taps))?.score).toBe(0);
  });

  it("rises when the voice gets softer, pauses grow and taps slow", () => {
    const voice = [v(1, 60, 20), v(2, 60, 20), v(3, 60, 20), v(4, 52, 30), v(5, 52, 30), v(6, 52, 30)];
    const taps = [t(1, 50), t(2, 50), t(3, 50), t(4, 38), t(5, 38), t(6, 38)];
    const ch = featureChanges(voice, taps);
    expect(ch.find((c) => c.key === "loudness_db")?.direction).toBe("worse");
    expect(progressionScore(ch)?.score ?? 0).toBeGreaterThan(0);
  });

  it("falls below zero when measures improve", () => {
    const voice = [v(1, 52, 30), v(2, 52, 30), v(3, 52, 30), v(4, 60, 20), v(5, 60, 20), v(6, 60, 20)];
    expect(progressionScore(featureChanges(voice, []))?.score ?? 0).toBeLessThan(0);
  });
});
