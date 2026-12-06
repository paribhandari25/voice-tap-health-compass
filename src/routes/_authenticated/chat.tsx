import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { ArrowUp, Info, X } from "lucide-react";
import { Screen } from "@/components/voicecare/AppShell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "Health assistant — VoiceCare" },
      { name: "description", content: "Talk through your symptoms and how your measures changed from baseline." },
      { property: "og:title", content: "Health assistant — VoiceCare" },
      { property: "og:description", content: "Talk through your symptoms and collected data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Chat,
});

interface Msg { role: "user" | "assistant"; content: string }
const SUGGESTIONS = ["How have I changed since my baseline?", "Explain speaking pace", "What should I track?", "Is my tapping different?"];

function Chat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const history: Msg[] = [...messages, { role: "user", content: q }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ messages: history }),
      });
      if (!res.ok || !res.body) {
        const msg = res.status === 429 ? "Too many questions right now — please wait a moment." : res.status === 402 ? "The assistant is out of credits. Please tell the app owner." : "Sorry, I couldn't answer just now. Please try again.";
        setMessages([...history, { role: "assistant", content: msg }]);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMessages([...history, { role: "assistant", content: acc }]);
      }
    } catch {
      setMessages([...history, { role: "assistant", content: "Sorry, I couldn't connect. Please try again." }]);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) { e.preventDefault(); void send(input); }

  return (
    <Screen>
      <div className="px-6 pt-8">
        <Link to="/home" aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full border border-border"><X className="h-5 w-5 text-primary" aria-hidden /></Link>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Health assistant</h1>
        <p className="mt-2 text-base text-muted-foreground">Talk through symptoms and your collected data.</p>
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground"><Info className="h-4 w-4 shrink-0" aria-hidden />AI support only. I can't diagnose or replace a clinician.</p>
      </div>

      <div className="flex flex-col gap-5 px-6 pb-44 pt-6" aria-live="polite">
        {messages.length === 0 && <p className="text-center text-sm text-muted-foreground">Ask how your voice and tapping have changed since you started.</p>}
        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
            <p className="mb-1 text-xs text-muted-foreground">{m.role === "user" ? "You" : "Assistant"}</p>
            <div className={`max-w-[88%] rounded-3xl px-4 py-3 text-base ${m.role === "user" ? "bg-accent" : "bg-muted"}`}>
              {m.role === "assistant" ? (
                m.content ? <div className="prose prose-sm max-w-none [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5"><ReactMarkdown>{m.content}</ReactMarkdown></div> : <span className="text-muted-foreground">Thinking…</span>
              ) : m.content}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="no-print fixed bottom-[84px] left-1/2 z-10 w-full max-w-[440px] -translate-x-1/2 border-t border-border bg-background px-6 pb-3 pt-3">
        {messages.length < 2 && (
          <div className="mb-3">
            <p className="mb-2 text-sm text-muted-foreground">You could ask</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => void send(s)} className="rounded-full border border-border px-3 py-1.5 text-sm text-primary">{s}</button>)}
            </div>
          </div>
        )}
        <form onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-input py-1.5 pl-4 pr-1.5">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about the data…" aria-label="Message" className="flex-1 bg-transparent text-base outline-hidden" />
          <button disabled={busy || !input.trim()} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50"><ArrowUp className="h-5 w-5" aria-hidden /></button>
        </form>
      </div>
    </Screen>
  );
}
