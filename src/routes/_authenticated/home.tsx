import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AudioLines, Check, ChevronRight, Clock3, Hand, Info, LogOut, Mic, Smartphone, UserRound, Volume1 } from "lucide-react";
import { Screen } from "@/components/voicecare/AppShell";
import { dayKey, profileQuery, sessionsQuery } from "@/lib/voicecare/data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Home — VoiceCare" },
      { name: "description", content: "Your daily voice and tapping check-in." },
      { property: "og:title", content: "Home — VoiceCare" },
      { property: "og:description", content: "Your daily voice and tapping check-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good Morning" : h < 18 ? "Good Afternoon" : "Good Evening";
}

function Home() {
  const profile = useQuery(profileQuery);
  const sessions = useQuery(sessionsQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const today = dayKey(new Date().toISOString());

  const days = new Map<string, { voice: boolean; tap: boolean }>();
  for (const v of sessions.data?.voice ?? []) days.set(dayKey(v.recorded_at), { ...(days.get(dayKey(v.recorded_at)) ?? { voice: false, tap: false }), voice: true });
  for (const t of sessions.data?.taps ?? []) days.set(dayKey(t.recorded_at), { ...(days.get(dayKey(t.recorded_at)) ?? { voice: false, tap: false }), tap: true });
  const recent = [...days.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 3);
  const todayDone = days.get(today);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <Screen>
      <header className="flex items-center justify-between px-6 pb-6 pt-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border" aria-label="Profile"><UserRound className="h-5 w-5 text-primary" aria-hidden /></div>
        <button onClick={signOut} className="flex items-center gap-1.5 text-sm text-muted-foreground"><LogOut className="h-4 w-4" aria-hidden />Sign out</button>
      </header>
      <div className="px-6 pb-6">
        <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tighter">{greeting()}, {profile.data?.name ?? ""}</h1>
      </div>

      <div className="flex flex-col gap-7 px-6">
        <section className="flex flex-col gap-6 rounded-3xl border border-border p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-[1.1px] text-primary">DAILY CHECK-IN</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" aria-hidden />About 3 mins</p>
            </div>
            <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.7px]">Daily Check-In</h2>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">Before you begin</p>
            <p className="flex items-center gap-2.5 text-sm text-muted-foreground"><Volume1 className="h-5 w-5 text-primary" aria-hidden />Find a quiet, comfortable spot.</p>
            <p className="flex items-center gap-2.5 text-sm text-muted-foreground"><Smartphone className="h-5 w-5 text-primary" aria-hidden />Hold your phone near you, as on a call.</p>
          </div>
          <div className="flex flex-col gap-4">
            <Link to="/voice" className="flex h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-primary text-base font-semibold text-primary-foreground">
              {todayDone?.voice ? <Check className="h-[22px] w-[22px]" aria-hidden /> : <Mic className="h-[22px] w-[22px]" aria-hidden />}
              {todayDone?.voice ? "Voice recorded · Record again" : "Start voice recording"}
            </Link>
            <Link to="/tapping" className="flex h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-primary text-base font-semibold text-primary-foreground">
              {todayDone?.tap ? <Check className="h-[22px] w-[22px]" aria-hidden /> : <Hand className="h-[22px] w-[22px]" aria-hidden />}
              {todayDone?.tap ? "Tapping done · Try again" : "Start tapping task"}
            </Link>
            <p className="text-center text-xs text-muted-foreground">You can stop and try again at any time.</p>
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Recent check-ins</h2>
            <Link to="/summary" className="flex h-11 items-center gap-1 text-sm font-semibold text-primary">View all<ChevronRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          {recent.length === 0 && <p className="py-4 text-sm text-muted-foreground">No check-ins yet. Your first one will appear here.</p>}
          <ul>
            {recent.map(([d, s]) => {
              const date = new Date(d + "T12:00:00");
              const n = (s.voice ? 1 : 0) + (s.tap ? 1 : 0);
              return (
                <li key={d} className="flex items-center gap-3 border-b border-border py-4">
                  <span className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-accent"><AudioLines className="h-[22px] w-[22px] text-primary" aria-hidden /></span>
                  <div className="flex-1">
                    <p className="text-base font-medium">{d === today ? "Today" : date.toLocaleDateString(undefined, { weekday: "long" })}</p>
                    <p className="text-xs text-muted-foreground">{date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p>
                  </div>
                  <p className="flex items-center gap-1 text-xs text-primary"><Check className="h-3.5 w-3.5" aria-hidden />{n}/2 Done</p>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="flex gap-2 pb-4 text-sm text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Your tasks support your clinician's assessment of Parkinson's disease. They do not provide a diagnosis.</p>
      </div>
    </Screen>
  );
}
