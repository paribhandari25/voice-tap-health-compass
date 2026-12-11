import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { ArrowUp, Info, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Screen } from "@/components/voicecare/AppShell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { createChatHistory, loadChatHistory } from "@/lib/voicecare/chat-data";
import type { ChatMessage as Msg } from "@/lib/voicecare/chat-history";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "Health assistant — TapVoice" },
      { name: "description", content: "Talk through your symptoms and how your measures changed from baseline." },
      { property: "og:title", content: "Health assistant — TapVoice" },
      { property: "og:description", content: "Talk through your symptoms and collected data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staleTime: 0,
  preloadStaleTime: 0,
  gcTime: 0,
  loader: () => loadChatHistory(),
  pendingComponent: () => <Screen><p className="p-6">Loading chat…</p></Screen>,
  errorComponent: ({ reset }) => <Screen><div className="p-6"><p>Couldn't load your chat.</p><button onClick={reset} className="mt-4 text-primary">Retry</button></div></Screen>,
  notFoundComponent: () => <Screen><p className="p-6">Chat not found.</p></Screen>,
  component: Chat,
});

const SUGGESTIONS = ["How have I changed?", "Explain loudness", "Is my tapping different?"];

function Chat() {
  const saved = Route.useLoaderData();
  return <Conversation key={saved.id ?? "empty"} saved={saved} />;
}

function Conversation({ saved }: { saved: Awaited<ReturnType<typeof loadChatHistory>> }) {
  const [messages, setMessages] = useState<Msg[]>(saved.messages);
  const [history] = useState(() => createChatHistory(saved.userId, saved.id));
  const [ending, setEnding] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy || ending || abortRef.current) return;
    const turn: Msg[] = [...messages, { role: "user", content: q }];
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setMessages([...turn, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    let answer = "";
    try {
      await history.save(turn);
      if (ctrl.signal.aborted) return;
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ messages: turn.filter((m) => m.content).slice(-40) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const msg = res.status === 429 ? "Too many questions right now — please wait a moment." : res.status === 402 ? "The assistant is out of credits. Please tell the app owner." : "Sorry, I couldn't answer just now. Please try again.";
        answer = msg;
        if (!ctrl.signal.aborted) setMessages([...turn, { role: "assistant", content: msg }]);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      let lastSave = performance.now();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        answer = acc;
        if (!ctrl.signal.aborted) {
          setMessages([...turn, { role: "assistant", content: acc }]);
          if (performance.now() - lastSave > 1000) {
            lastSave = performance.now();
            void history.save([...turn, { role: "assistant", content: acc }]).catch(() => toast.error("Couldn't save chat. Check your connection."));
          }
        }
      }
    } catch {
      answer = answer || "Sorry, I couldn't connect. Please try again.";
      if (!ctrl.signal.aborted) setMessages([...turn, { role: "assistant", content: answer }]);
    } finally {
      if (!ctrl.signal.aborted) {
        await history.save(answer ? [...turn, { role: "assistant", content: answer }] : turn)
          .catch(() => toast.error("Couldn't save chat. Check your connection."));
      }
      if (abortRef.current === ctrl) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  }

  function submit(e: FormEvent) { e.preventDefault(); void send(input); }

  async function endChat() {
    if (ending) return;
    setEnding(true);
    abortRef.current?.abort();
    abortRef.current = null;
    try {
      await history.end();
    setMessages([]);
    setInput("");
    setBusy(false);
    setEndOpen(false);
    toast("Chat ended.");
    } catch {
      setBusy(false);
      toast.error("Couldn't end chat. Please retry.");
    } finally {
      setEnding(false);
    }
  }

  return (
    <Screen>
      <div className="px-6 pt-8">
        <div className="flex items-start justify-between gap-3">
          <Link to="/home" aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full border border-border"><X className="h-5 w-5 text-primary" aria-hidden /></Link>
          {messages.length > 0 && (
            <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
              <AlertDialogTrigger className="flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-primary">
                <Trash2 className="h-4 w-4" aria-hidden />
                End chat
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[calc(100%-3rem)] max-w-[340px] rounded-3xl">
                <AlertDialogHeader>
                  <AlertDialogTitle>End chat?</AlertDialogTitle>
                  <AlertDialogDescription>Deletes your saved conversation. This can't be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2">
                  <AlertDialogCancel className="mt-0 w-full sm:mt-0 sm:w-auto">Keep chat</AlertDialogCancel>
                  <AlertDialogAction disabled={ending} onClick={() => void endChat()} className="w-full sm:w-auto">End chat</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Health assistant</h1>
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground"><Info className="h-4 w-4 shrink-0" aria-hidden />AI support only. I can't diagnose or replace a clinician.</p>
        <p className="mt-2 text-xs text-muted-foreground">Chat stays saved to your account until you end it.</p>
      </div>

      <div className="flex flex-col gap-5 px-6 pb-44 pt-6" aria-live="polite">
        {messages.length === 0 && <p className="text-center text-sm text-muted-foreground">Ask about your changes.</p>}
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
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => void send(s)} className="rounded-full border border-border px-3 py-1.5 text-sm text-primary">{s}</button>)}
            </div>
          </div>
        )}
        <form onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-input py-1.5 pl-4 pr-1.5">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask…" aria-label="Message" className="flex-1 bg-transparent text-base outline-hidden" />
          <button disabled={busy || ending || !input.trim()} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50"><ArrowUp className="h-5 w-5" aria-hidden /></button>
        </form>
      </div>
    </Screen>
  );
}
