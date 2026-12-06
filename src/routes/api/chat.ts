import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { buildPatientContext } from "@/lib/voicecare/context.server";

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(40),
});

const SYSTEM = `You are the VoiceCare health assistant for a person living with Parkinson's disease.
You explain, in warm plain language, how their voice and tapping measures have changed compared with their own baseline, using ONLY the patient data below plus general, well-established Parkinson's knowledge (e.g. hypophonia, monotone speech, bradykinesia, and mPower-style smartphone tasks).
Strict rules:
- NEVER state, estimate, hint at, or invent any severity, progression, risk or prediction score or number, and never say a model computed one. If asked, explain kindly that scores are not shared in the app and their clinician reviews their overall picture.
- Do not diagnose or say the disease is progressing or improving; describe measure changes only, and note measurements vary with tiredness, medication timing, surroundings and how the task was done.
- Encourage discussing new or worsening symptoms with their clinician. Keep answers short (under 150 words) and use simple Markdown.

Patient data:
`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
        const url = process.env["SUPABASE_URL"];
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        if (!url || !key) return new Response("Server not configured", { status: 500 });
        const supabase = createClient<Database>(url, key, {
          global: { headers: { Authorization: auth } },
          auth: { persistSession: false },
        });
        const { data: userData, error: userErr } = await supabase.auth.getUser(auth.slice(7));
        if (userErr || !userData.user) return new Response("Unauthorized", { status: 401 });

        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });

        const [p, v, t] = await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", userData.user.id).maybeSingle(),
          supabase.from("voice_sessions").select("*").order("recorded_at", { ascending: true }),
          supabase.from("tap_sessions").select("*").order("recorded_at", { ascending: true }),
        ]);
        const context = buildPatientContext(p.data?.display_name ?? "there", v.data ?? [], t.data ?? []);

        try {
          const stream = await streamResponse({
            model: "openai/gpt-6-astra",
            instructions: SYSTEM + context,
            input: parsed.data.messages.map((m) => ({ role: m.role, content: m.content })),
          });
          const encoder = new TextEncoder();
          const body = new ReadableStream<Uint8Array>({
            async start(controller) {
              try {
                for await (const ev of stream) {
                  if (ev.type === "response.output_text.delta") controller.enqueue(encoder.encode(ev.delta));
                }
              } catch (e) {
                console.error("chat stream error", e);
                controller.enqueue(encoder.encode("\n\n_Sorry, the assistant stopped unexpectedly. Please try again._"));
              }
              controller.close();
            },
          });
          return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
        } catch (e) {
          console.error("chat error", e);
          const status = e instanceof GatewayError && e.httpStatus === 429 ? 429 : e instanceof GatewayError && e.httpStatus === 402 ? 402 : 500;
          return new Response("The assistant is unavailable right now.", { status });
        }
      },
    },
  },
});
