
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Check, Mic, RotateCcw, Square } from "lucide-react";
import { toast } from "sonner";
import { Screen } from "@/components/voicecare/AppShell";
import { VoiceRecorder } from "@/lib/voicecare/voice-analyzer";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/voice")({
  head: () => ({
    meta: [
      { title: "Say aah — VoiceCare" },
      { name: "description", content: "Record your daily voice sample." },
      { property: "og:title", content: "Read aloud — VoiceCare" },
      { property: "og:description", content: "Record your daily voice sample." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VoicePage,
});

const MAX_SEC = 10;
const API_URL = "https://parkinsonsagent.onrender.com";

function getAudioFilename(blob: Blob): string {
  const type = blob.type.toLowerCase();

  if (type.includes("webm")) return "recording.webm";
  if (type.includes("mp4")) return "recording.m4a";
  if (type.includes("mpeg") || type.includes("mp3")) return "recording.mp3";
  if (type.includes("wav")) return "recording.wav";

  throw new Error("Unsupported recording format. Please retry.");
}

function VoicePage() {
  const [state, setState] = useState<"idle" | "recording" | "review" | "saving">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [bars, setBars] = useState<number[]>(Array(14).fill(0.15));

  const rec = useRef<VoiceRecorder | null>(null);
  const pendingAudio = useRef<Blob | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => () => rec.current?.cancel(), []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    if (state !== "recording") return;

    const start = Date.now();

    const id = setInterval(() => {
      const seconds = (Date.now() - start) / 1000;
      setElapsed(seconds);

      const level = rec.current?.level ?? 0;
      setBars((previous) => [
        ...previous.slice(1),
        Math.max(0.12, level),
      ]);

      if (seconds >= MAX_SEC) void stop();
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
      toast.error("Allow microphone access, then retry.");
    }
  }

  async function stop() {
    const recorder = rec.current;
    if (!recorder) return;

    rec.current = null;

    const features = recorder.stop(0);

    if (features.duration_sec < 3) {
      toast.error("Too short. Hold “aah” longer, closer to the phone.");
      setState("idle");
      return;
    }

    const blob = await recorder.audio;

    if (!blob || blob.size === 0) {
      toast.error("Recording unavailable. Please retry.");
      setState("idle");
      return;
    }

    try {
      getAudioFilename(blob);
    } catch {
      toast.error("Recording format unsupported. Please retry.");
      setState("idle");
      return;
    }

    pendingAudio.current = blob;
    setAudioUrl(URL.createObjectURL(blob));
    setState("review");
  }

  async function save() {
    const blob = pendingAudio.current;

    if (!blob) {
      toast.error("No recording found. Please retry.");
      return;
    }

    setState("saving");

    try {
      const { data, error: authError } = await supabase.auth.getSession();

      if (authError || !data.session?.access_token) {
        throw new Error("Please sign in again before saving.");
      }

      const formData = new FormData();

      formData.append("file", blob, getAudioFilename(blob));

      const response = await fetch(`${API_URL}/api/voice/analyze`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Unable to analyze recording. Please retry."
        );
      }

      if (!result.session_id || !result.measurements) {
        throw new Error("Unexpected response from the analysis service.");
      }

      pendingAudio.current = null;

      await qc.invalidateQueries({ queryKey: ["sessions"] });

      toast.success("Voice check-in saved.");
      navigate({ to: "/done" });

    } catch (error) {
      console.error("Voice upload failed:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Save failed. Please retry."
      );

      setState("review");
    }
  }

  function retry() {
    rec.current?.cancel();
    rec.current = null;
    pendingAudio.current = null;

    if (audioUrl) URL.revokeObjectURL(audioUrl);

    setAudioUrl(null);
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
          <h1 className="text-[28px] font-semibold tracking-tight">Say “aah”</h1>
          <p className="mt-2 text-base text-muted-foreground">One steady breath.</p>
        </div>

        <div className="mt-12 rounded-3xl bg-muted px-6 py-8 text-center font-serif text-2xl leading-relaxed">
          Say “aah” for up to {MAX_SEC} seconds
        </div>

        <div className="mt-12 flex flex-col items-center gap-4" aria-live="polite">
          {state === "recording" && (
            <p className="flex items-center gap-2 text-base font-semibold text-destructive">
              <span className="h-3 w-3 rounded-full bg-destructive" />
              Recording · {mm}
            </p>
          )}

          {state === "review" && (
            <p className="text-base font-semibold text-primary">
              Listen back. Save or retry.
            </p>
          )}

          {state === "review" && audioUrl && (
            <audio controls src={audioUrl} className="w-full" />
          )}

          {state === "saving" && (
            <p className="text-base text-muted-foreground">Analyzing and saving…</p>
          )}

          {state === "idle" && (
            <p className="text-base text-muted-foreground">
              Tap Start, then say “aah”.
            </p>
          )}

          <div className="flex h-12 items-center gap-1" aria-hidden>
            {bars.map((bar, index) => (
              <span
                key={index}
                className={`w-1.5 rounded-full ${
                  state === "recording" ? "bg-primary" : "bg-accent"
                }`}
                style={{ height: `${bar * 100}%` }}
              />
            ))}
          </div>
        </div>

        <div className="mt-auto flex flex-col gap-4 pt-10">
          {state === "idle" ? (
            <button
              onClick={start}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground"
            >
              <Mic className="h-5 w-5" aria-hidden />
              Start recording
            </button>
          ) : state === "review" || state === "saving" ? (
            <button
              onClick={() => void save()}
              disabled={state === "saving"}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-60"
            >
              <Check className="h-5 w-5" aria-hidden />
              {state === "saving" ? "Saving…" : "Save recording"}
            </button>
          ) : (
            <button
              onClick={() => void stop()}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground"
            >
              <Square className="h-5 w-5 fill-current" aria-hidden />
              Stop recording
            </button>
          )}

          <button
            onClick={retry}
            disabled={state === "saving"}
            className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-input text-lg font-semibold text-primary"
          >
            <RotateCcw className="h-5 w-5" aria-hidden />
            Retry
          </button>
        </div>
      </div>
    </Screen>
  );
}
