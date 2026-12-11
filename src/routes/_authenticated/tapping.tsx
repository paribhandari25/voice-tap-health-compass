import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw, Square } from "lucide-react";
import { toast } from "sonner";
import { Screen } from "@/components/voicecare/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { recomputeScore } from "@/lib/voicecare/score.functions";

export const Route = createFileRoute("/_authenticated/tapping")({
  head: () => ({
    meta: [
      { title: "Tapping task — TapVoice" },
      { name: "description", content: "30-second alternating finger tapping task." },
      { property: "og:title", content: "Tapping task — TapVoice" },
      { property: "og:description", content: "30-second alternating finger tapping task." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TappingPage,
});

const DURATION = 30;

function TappingPage() {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [taps, setTaps] = useState(0);
  const [next, setNext] = useState<"left" | "right">("left");
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState<null | { tap_count: number; mean_interval_ms: number; rhythm_consistency: number; accuracy_pct: number }>(null);
  const times = useRef<number[]>([]);
  const total = useRef(0);
  const startAt = useRef(0);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const recompute = useServerFn(recomputeScore);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const s = (performance.now() - startAt.current) / 1000;
      setElapsed(Math.min(DURATION, s));
      if (s >= DURATION) void finish();
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  function tap(side: "left" | "right") {
    if (saving || review || elapsed >= DURATION) return;
    if (!running) { startAt.current = performance.now(); setRunning(true); }
    total.current += 1;
    if (side !== next) return;
    times.current.push(performance.now());
    setTaps((t) => t + 1);
    setNext(side === "left" ? "right" : "left");
  }

  function reset() {
    setRunning(false); setReview(null); setElapsed(0); setTaps(0); setNext("left");
    times.current = []; total.current = 0;
  }

  async function finish() {
    setRunning(false);
    const ts = times.current;
    if (ts.length < 4) { toast.error("Too few taps. Retry."); reset(); return; }
    const iv = ts.slice(1).map((t, i) => t - (ts[i] ?? t));
    const m = iv.reduce((a, b) => a + b, 0) / iv.length;
    const sd = Math.sqrt(iv.reduce((a, b) => a + (b - m) ** 2, 0) / iv.length);
    setReview({
      tap_count: ts.length,
      mean_interval_ms: m,
      rhythm_consistency: Math.max(0, Math.min(100, 100 - (sd / m) * 100)),
      accuracy_pct: (ts.length / Math.max(1, total.current)) * 100,
    });
  }

  async function save() {
    if (!review) return;
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("tap_sessions").insert({ user_id: u.user?.id ?? "", ...review });
    if (error) { toast.error("Save failed. Retry."); setSaving(false); return; }
    await recompute().catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ["sessions"] });
    navigate({ to: "/done" });
  }

  const remaining = Math.ceil(DURATION - elapsed);
  const target = (side: "left" | "right") => {
    const active = next === side;
    return (
      <div className="flex flex-col items-center gap-4">
        <button
          onPointerDown={(e) => { e.preventDefault(); tap(side); }}
          className={`h-[132px] w-[132px] touch-manipulation select-none rounded-full border-2 border-primary text-3xl font-semibold ${active ? "bg-primary text-primary-foreground" : "bg-accent text-primary"}`}
        >
          {side === "left" ? "Left" : "Right"}
        </button>
        <p className={`text-base ${active ? "font-semibold text-primary" : "text-muted-foreground"}`}>{active ? "Tap" : "Next"}</p>
      </div>
    );
  };

  return (
    <Screen nav={false}>
      <div className="flex min-h-screen flex-col px-6 pb-8 pt-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Daily check-in</p>
          <Link to="/home" className="text-lg text-primary">Cancel</Link>
        </div>
        <div className="mt-10 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight">Tap back and forth</h1>
          <p className="mt-2 text-base text-muted-foreground">Use two fingers of the same hand. Left, right, repeat.</p>
        </div>
        <div className="mt-8 text-center" aria-live="polite">
          <p className="flex items-center justify-center gap-2 text-base font-semibold text-primary"><span className="h-2.5 w-2.5 rounded-full bg-primary" />{running ? "Tapping" : saving ? "Saving…" : review ? `Done: ${review.tap_count} taps · ${Math.round(review.accuracy_pct)}% accurate. Save or retry.` : "Tap Left to start"}</p>
          <p className="mt-2 text-5xl font-semibold tabular-nums">00:{String(remaining).padStart(2, "0")} <span className="text-base font-normal text-muted-foreground">left</span></p>
        </div>
        <div className="mt-4 h-1.5 rounded-full bg-accent"><div className="h-full rounded-full bg-primary" style={{ width: `${(elapsed / DURATION) * 100}%` }} /></div>
        <div className="mt-3 flex justify-between text-sm text-muted-foreground"><span>{Math.floor(elapsed)}/{DURATION}s</span><span>{taps} taps</span></div>
        <div className="mt-10 flex justify-between">{target("left")}{target("right")}</div>
        <div className="mt-auto flex flex-col gap-4 pt-8">
          {review ? (
          <button onClick={() => void save()} disabled={saving} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-50"><Check className="h-5 w-5" aria-hidden />Save taps</button>
          ) : (
          <button onClick={() => void finish()} disabled={!running || saving} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-50"><Square className="h-5 w-5 fill-current" aria-hidden />Stop tapping</button>
          )}
          <button onClick={reset} disabled={saving} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-input text-lg font-semibold text-primary"><RotateCcw className="h-5 w-5" aria-hidden />Retry</button>
        </div>
      </div>
    </Screen>
  );
}
