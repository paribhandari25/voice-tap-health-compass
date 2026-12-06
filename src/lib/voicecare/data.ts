import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TapSession, VoiceSession } from "./metrics";

export const sessionsQuery = queryOptions({
  queryKey: ["sessions"],
  queryFn: async (): Promise<{ voice: VoiceSession[]; taps: TapSession[] }> => {
    const [v, t] = await Promise.all([
      supabase.from("voice_sessions").select("*").order("recorded_at", { ascending: true }),
      supabase.from("tap_sessions").select("*").order("recorded_at", { ascending: true }),
    ]);
    if (v.error) throw v.error;
    if (t.error) throw t.error;
    return { voice: v.data, taps: t.data };
  },
});

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const { data } = await supabase.from("profiles").select("display_name").eq("id", u.user.id).maybeSingle();
    return { name: data?.display_name ?? "there", email: u.user.email ?? "" };
  },
});

export function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

/** Inserts two weeks of illustrative check-ins so the charts, chatbot and report can be tried. */
export async function loadSampleData() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return;
  const voice = [];
  const taps = [];
  for (let d = 20; d >= 1; d--) {
    if (d === 9) continue;
    const at = new Date(Date.now() - d * 86400000).toISOString();
    const drift = (20 - d) / 20;
    const n = () => (Math.random() - 0.5);
    voice.push({ user_id: u.user.id, recorded_at: at, pitch_hz: 182 + n() * 6, pitch_variability: 22 - drift * 4 + n() * 2, speaking_pace: 126 - drift * 8 + n() * 6, pause_pct: 18 + drift * 5 + n() * 3, loudness_db: 64 - drift * 4 + n() * 2, duration_sec: 45 + n() * 10 });
    taps.push({ user_id: u.user.id, recorded_at: at, tap_count: Math.round(56 - drift * 6 + n() * 4), rhythm_consistency: 88 - drift * 6 + n() * 4, mean_interval_ms: 520 + drift * 40, accuracy_pct: 95 + n() * 4 });
  }
  const a = await supabase.from("voice_sessions").insert(voice);
  if (a.error) throw a.error;
  const b = await supabase.from("tap_sessions").insert(taps);
  if (b.error) throw b.error;
}
