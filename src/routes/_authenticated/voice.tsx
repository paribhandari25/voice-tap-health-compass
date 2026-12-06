import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Mic, RotateCcw, Square } from "lucide-react";
import { toast } from "sonner";
import { Screen } from "@/components/voicecare/AppShell";
import { VoiceRecorder } from "@/lib/voicecare/voice-analyzer";
import { supabase } from "@/integrations/supabase/client";
import { recomputeScore } from "@/lib/voicecare/score.functions";

export const Route = createFileRoute("/_authenticated/voice")({
  head: () => ({
    meta: [
      { title: "Read aloud — VoiceCare" },
      { name: "description", content: "Record your daily voice sample." },
      { property: "og:title", content: "Read aloud — VoiceCare" },
      { property: "og:description", content: "Record your daily voice sample." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VoicePage,
});

const PASSAGE = "When the sunlight strikes raindrops in the air, they act as a prism and form a rainbow.";
const WORDS = PASSAGE.split(/\s+/).length;
const MAX_SEC = 20;

function VoicePage() {
  const [state, setState] = useState<"idle" | "recording" | "saving">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [bars, setBars] = useState<number[]>(Array(14).fill(0.15));
  const rec = useRef<VoiceRecorder | null>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const recompute = useServerFn(recomputeScore);

  useEffect(() => () => rec.current?.cancel(), []);

  useEffect(() => {
    if (state !== "recording") return;
    const start = Date.now();
    const id = setInterval(() => {
      const s = (Date.now() - start) / 1000;
      setElapsed(s);
      const lvl = rec.current?.level ?? 0;
      setBars((b) => [...b.slice(1), Math.max(0.12, lvl)]);
      if (s >= MAX_SEC) void stop();
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  async function start() {
    try {
      rec.current = new VoiceRecorder();
      await rec.current.start();
      setElapsed(0);
      setState("recording");
    } catch {
      toast.error("We couldn't use your microphone. Please allow microphone access and try again.");
    }
  }

  async function stop() {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    setState("saving");
    const f = r.stop(WORDS);
    if (f.duration_sec < 3 || f.pitch_hz === null) {
      toast.error("We didn't hear enough speech. Please try again, a little closer to the phone.");
      setState("idle");
      return;
    }
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("voice_sessions").insert({ user_id: u.user?.id ?? "", ...f });
    if (error) { toast.error("Saving failed. Please try again."); setState("idle"); return; }
    await recompute().catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ["sessions"] });
    navigate({ to: "/done" });
  }

  function retry() {
    rec.current?.cancel();
    rec.current = null;
    setState("idle");
    setElapsed(0);
  }

  const mm = `00:${String(Math.floor(elapsed)).padStart(2, "0")}`;
  return (
    <Screen nav={false}>
      <div className="flex min-h-screen flex-col px-6 pb-8 pt-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Daily check-in</p>
          <Link to="/home" className="text-lg text-primary">Cancel</Link>
        </div>
        <div className="mt-16 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight">Read aloud</h1>
          <p className="mt-2 text-base text-muted-foreground">Speak naturally at your own pace.</p>
        </div>
        <div className="mt-12 rounded-3xl bg-muted px-6 py-8 text-center font-serif text-2xl leading-relaxed">“{PASSAGE}”</div>
        <div className="mt-12 flex flex-col items-center gap-4" aria-live="polite">
          {state === "recording" && <p className="flex items-center gap-2 text-base font-semibold text-destructive"><span className="h-3 w-3 rounded-full bg-destructive" />Recording · {mm}</p>}
          {state === "saving" && <p className="text-base text-muted-foreground">Saving your sample…</p>}
          {state === "idle" && <p className="text-base text-muted-foreground">Tap start, then read the sentence above.</p>}
          <div className="flex h-12 items-center gap-1" aria-hidden>
            {bars.map((b, i) => <span key={i} className={`w-1.5 rounded-full ${state === "recording" ? "bg-primary" : "bg-accent"}`} style={{ height: `${b * 100}%` }} />)}
          </div>
        </div>
        <div className="mt-auto flex flex-col gap-4 pt-10">
          {state === "idle" ? (
            <button onClick={start} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground"><Mic className="h-5 w-5" aria-hidden />Start recording</button>
          ) : (
            <button onClick={stop} disabled={state === "saving"} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-60"><Square className="h-5 w-5 fill-current" aria-hidden />Stop recording</button>
          )}
          <button onClick={retry} disabled={state === "saving"} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-input text-lg font-semibold text-primary"><RotateCcw className="h-5 w-5" aria-hidden />Retry</button>
        </div>
      </div>
    </Screen>
  );
}
