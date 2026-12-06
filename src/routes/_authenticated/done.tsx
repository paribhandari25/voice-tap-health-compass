import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, CircleHelp } from "lucide-react";
import { Screen } from "@/components/voicecare/AppShell";

export const Route = createFileRoute("/_authenticated/done")({
  head: () => ({
    meta: [
      { title: "All done — VoiceCare" },
      { name: "description", content: "Your check-in was saved." },
      { property: "og:title", content: "All done — VoiceCare" },
      { property: "og:description", content: "Your check-in was saved." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Done,
});

function Done() {
  return (
    <Screen nav={false}>
      <div className="flex min-h-screen flex-col px-6 pb-8 pt-6">
        <Link to="/chat" className="flex items-center gap-2 text-base text-primary"><CircleHelp className="h-5 w-5" aria-hidden />Help</Link>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-accent"><Check className="h-10 w-10 text-primary" strokeWidth={1.5} aria-hidden /></div>
          <h1 className="mt-10 text-3xl font-bold tracking-tight">All done.</h1>
          <p className="mt-3 max-w-xs text-base text-muted-foreground">Your sample has been collected for today's check-in.</p>
        </div>
        <Link to="/home" className="flex h-14 items-center justify-center rounded-2xl bg-primary text-lg font-semibold text-primary-foreground">Done</Link>
        <Link to="/summary" className="mt-4 flex h-12 items-center justify-center text-base text-primary">View past check-ins</Link>
      </div>
    </Screen>
  );
}
