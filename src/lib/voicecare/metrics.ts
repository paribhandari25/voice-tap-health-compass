// Pure, client-and-server-safe logic for baselines, changes and the hidden progression score.

export interface VoiceSession {
  id: string;
  recorded_at: string;
  pitch_hz: number | null;
  pitch_variability: number | null;
  speaking_pace: number | null;
  pause_pct: number | null;
  loudness_db: number | null;
  duration_sec: number | null;
}

export interface TapSession {
  id: string;
  recorded_at: string;
  tap_count: number;
  rhythm_consistency: number | null;
  mean_interval_ms: number | null;
  accuracy_pct: number | null;
}

export type FeatureKey =
  | "pitch_variability"
  | "speaking_pace"
  | "pause_pct"
  | "loudness_db"
  | "tap_count"
  | "rhythm_consistency";

export interface FeatureDef {
  key: FeatureKey;
  label: string;
  unit: string;
  source: "voice" | "tap";
  /** +1 when a higher value is the healthier direction, -1 when lower is healthier. */
  healthyDirection: 1 | -1;
  /** Regression weight: how strongly this feature moves the severity score. */
  weight: number;
  /** Typical day-to-day spread, used to scale changes when the baseline has no spread yet. */
  typicalSpread: number;
  explain: string;
}

export const FEATURES: FeatureDef[] = [
  { key: "pitch_variability", label: "Pitch variation", unit: "Hz", source: "voice", healthyDirection: 1, weight: 0.2, typicalSpread: 4, explain: "How much your voice rises and falls while speaking. Flatter speech (monotone) is common in Parkinson's." },
  { key: "loudness_db", label: "Voice loudness", unit: "dB", source: "voice", healthyDirection: 1, weight: 0.2, typicalSpread: 3, explain: "How strong your voice is. A softer voice (hypophonia) is a common Parkinson's symptom." },
  { key: "speaking_pace", label: "Speaking pace", unit: "words/min", source: "voice", healthyDirection: 1, weight: 0.15, typicalSpread: 10, explain: "How many words you say in a minute." },
  { key: "pause_pct", label: "Time pausing", unit: "%", source: "voice", healthyDirection: -1, weight: 0.15, typicalSpread: 4, explain: "The share of your recording spent in silence." },
  { key: "tap_count", label: "Alternating taps", unit: "taps", source: "tap", healthyDirection: 1, weight: 0.15, typicalSpread: 6, explain: "Taps completed in the 30-second alternating task; reflects finger speed." },
  { key: "rhythm_consistency", label: "Tap rhythm consistency", unit: "%", source: "tap", healthyDirection: 1, weight: 0.15, typicalSpread: 6, explain: "How evenly timed your taps are. Irregular rhythm can reflect motor changes." },
];

export const BASELINE_SESSIONS = 3;

function valueOf(row: VoiceSession | TapSession, key: FeatureKey): number | null {
  const v = (row as unknown as Record<string, number | null | undefined>)[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

export interface FeatureChange {
  key: FeatureKey;
  label: string;
  unit: string;
  explain: string;
  baseline: number | null;
  latest: number | null;
  change: number | null;
  /** Standardised change, signed so that positive = worse than baseline. */
  worsening: number | null;
  direction: "better" | "worse" | "stable" | "unknown";
}

/** Rows must be sorted oldest first. Baseline = mean of the first BASELINE_SESSIONS rows; latest = mean of the last 3. */
export function featureChanges(voice: VoiceSession[], taps: TapSession[]): FeatureChange[] {
  return FEATURES.map((f) => {
    const rows = f.source === "voice" ? voice : taps;
    const vals = rows.map((r) => valueOf(r, f.key)).filter((v): v is number => v !== null);
    const base = { key: f.key, label: f.label, unit: f.unit, explain: f.explain };
    if (vals.length === 0) {
      return { ...base, baseline: null, latest: null, change: null, worsening: null, direction: "unknown" as const };
    }
    const baseVals = vals.slice(0, BASELINE_SESSIONS);
    const baseline = mean(baseVals);
    if (vals.length <= BASELINE_SESSIONS) {
      return { ...base, baseline, latest: vals[vals.length - 1] ?? null, change: null, worsening: null, direction: "unknown" as const };
    }
    const latest = mean(vals.slice(-3));
    const change = latest - baseline;
    const spread = Math.max(sd(baseVals), f.typicalSpread);
    const worsening = (-f.healthyDirection * change) / spread;
    const direction = Math.abs(worsening) < 0.5 ? "stable" : worsening > 0 ? "worse" : "better";
    return { ...base, baseline, latest, change, worsening, direction };
  });
}

export interface ProgressionResult {
  score: number;
  contributions: Partial<Record<FeatureKey, number>>;
}

/**
 * Linear regression severity score: weighted sum of standardised worsening per feature.
 * 0 = at baseline, positive = more severe than baseline. Never shown to patients.
 */
export function progressionScore(changes: FeatureChange[]): ProgressionResult | null {
  const contributions: Partial<Record<FeatureKey, number>> = {};
  let score = 0;
  let used = 0;
  for (const c of changes) {
    if (c.worsening === null) continue;
    const f = FEATURES.find((x) => x.key === c.key);
    if (!f) continue;
    const contribution = f.weight * c.worsening;
    contributions[c.key] = Math.round(contribution * 1000) / 1000;
    score += contribution;
    used += 1;
  }
  if (used === 0) return null;
  return { score: Math.round(score * 1000) / 1000, contributions };
}

export function formatValue(v: number | null, unit: string): string {
  if (v === null) return "—";
  const digits = Math.abs(v) >= 100 ? 0 : 1;
  return `${v.toFixed(digits)} ${unit}`;
}
