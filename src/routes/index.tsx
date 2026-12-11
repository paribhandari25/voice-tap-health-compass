import { createFileRoute, Link } from "@tanstack/react-router";
import { Mic } from "lucide-react";
import { Screen } from "@/components/voicecare/AppShell";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TapVoice — Daily Parkinson's check-ins" },
      {
        name: "description",
        content:
          "Short daily voice and tapping check-ins to track changes over time and share a summary with your doctor.",
      },
      { property: "og:title", content: "TapVoice — Daily Parkinson's check-ins" },
      { property: "og:description", content: "Short daily voice and tapping check-ins to track changes over time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Welcome,
});

function Welcome() {
  return (
    <Screen nav={false}>
      <div className="flex min-h-screen flex-col px-6 pb-10">
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-accent">
            <Mic className="h-10 w-10 text-primary" strokeWidth={1.5} aria-hidden />
          </div>
          <h1 className="mt-10 text-3xl font-bold tracking-tight">TapVoice</h1>
          <p className="mt-3 text-base text-muted-foreground">Track your voice and taps.</p>
        </div>
        <Link
          to="/auth"
          search={{ mode: "login" }}
          className="flex h-14 items-center justify-center rounded-2xl bg-primary text-lg font-semibold text-primary-foreground"
        >
          Log In
        </Link>
        <Link
          to="/auth"
          search={{ mode: "signup" }}
          className="mt-4 flex h-12 items-center justify-center text-base text-primary"
        >
          Sign Up
        </Link>
      </div>
    </Screen>
  );
}
