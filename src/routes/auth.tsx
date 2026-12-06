import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Screen } from "@/components/voicecare/AppShell";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: "login" | "signup" } =>
    s["mode"] === "signup" ? { mode: "signup" } : s["mode"] === "login" ? { mode: "login" } : {},
  head: () => ({
    meta: [
      { title: "Log in — VoiceCare" },
      { name: "description", content: "Log in or create your VoiceCare account." },
      { property: "og:title", content: "Log in — VoiceCare" },
      { property: "og:description", content: "Log in or create your VoiceCare account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode = "login" } = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "signup" });
    setBusy(false);
    if (error) { toast.error("Wrong or expired code. Retry."); return; }
    navigate({ to: "/home" });
  }

  async function resend() {
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) toast.error(error.message); else toast.success("New code sent.");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin + "/home", data: { display_name: name } },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/home" });
        else setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/home" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const field = "h-14 w-full rounded-2xl border border-input bg-background px-4 text-base outline-hidden focus:border-primary";
  return (
    <Screen nav={false}>
      <div className="flex min-h-screen flex-col px-6 py-8">
        <Link to="/" className="self-end text-lg text-primary">Cancel</Link>
        <h1 className="mt-12 text-3xl font-bold tracking-tight">{mode === "signup" ? "Create your account" : "Log in"}</h1>
        {sent ? (
          <form onSubmit={verify} className="mt-6 flex flex-col gap-4">
            <p className="text-base text-muted-foreground">Enter the 6-digit code sent to {email}.</p>
            <label className="text-sm font-medium">Code<input className={field + " mt-1.5 text-center text-2xl tracking-[0.5em]"} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required /></label>
            <button disabled={busy || code.length !== 6} className="h-14 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Checking…" : "Verify"}</button>
            <button type="button" onClick={resend} className="py-2 text-base text-primary">Resend code</button>
          </form>
        ) : (
          <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
            {mode === "signup" && (
              <label className="text-sm font-medium">First name<input className={field + " mt-1.5"} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="given-name" /></label>
            )}
            <label className="text-sm font-medium">Email<input className={field + " mt-1.5"} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
            <label className="text-sm font-medium">Password<input className={field + " mt-1.5"} type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete={mode === "signup" ? "new-password" : "current-password"} /></label>
            <button disabled={busy} className="mt-4 h-14 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Please wait…" : mode === "signup" ? "Sign Up" : "Log In"}</button>
            <Link to="/auth" search={{ mode: mode === "signup" ? "login" : "signup" }} className="py-3 text-center text-base text-primary">
              {mode === "signup" ? "I already have an account" : "Create an account"}
            </Link>
          </form>
        )}
      </div>
    </Screen>
  );
}
