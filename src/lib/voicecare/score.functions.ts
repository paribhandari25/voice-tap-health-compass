import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { featureChanges, progressionScore } from "./metrics";

/** Recomputes and stores the hidden progression score after a check-in. Returns nothing about the score. */
export const recomputeScore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [v, t] = await Promise.all([
      supabase.from("voice_sessions").select("*").order("recorded_at", { ascending: true }),
      supabase.from("tap_sessions").select("*").order("recorded_at", { ascending: true }),
    ]);
    if (v.error || t.error) throw new Error("Could not load check-ins");
    const result = progressionScore(featureChanges(v.data, t.data));
    if (!result) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("progression_scores")
      .insert({ user_id: userId, score: result.score, contributions: result.contributions });
    if (error) console.error("score insert failed", error.message);
    return { ok: true };
  });
