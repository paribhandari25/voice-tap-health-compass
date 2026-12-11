
import { createFileRoute } from "@tanstack/react-router";

const RENDER_API = "https://parkinsonsagent.onrender.com/api/chat";

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization");

        if (!auth?.startsWith("Bearer ")) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const body = await request.json();

          if (!Array.isArray(body?.messages)) {
            return new Response("Invalid chat messages.", { status: 400 });
          }

          // Keep only messages accepted by the FastAPI backend.
          const messages = body.messages
            .filter(
              (message: any) =>
                message &&
                ["user", "assistant"].includes(message.role) &&
                typeof message.content === "string" &&
                message.content.trim().length > 0
            )
            .slice(-40)
            .map((message: any) => ({
              role: message.role,
              content: message.content.trim().slice(0, 4000),
            }));

          if (messages.length === 0) {
            return new Response("No valid messages to send.", {
              status: 400,
            });
          }

          const response = await fetch(RENDER_API, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: auth,
            },
            body: JSON.stringify({ messages }),
          });

          if (!response.ok) {
            const errorText = await response.text();
            console.error("Render chat error:", response.status, errorText);

            return new Response(
              "The assistant is temporarily unavailable. Please try again.",
              { status: response.status }
            );
          }

          const result = await response.json();

          if (typeof result.response !== "string") {
            return new Response("Invalid response from assistant.", {
              status: 502,
            });
          }

          return new Response(result.response, {
            status: 200,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
        } catch (error) {
          console.error("Chat proxy error:", error);

          return new Response(
            "Unable to connect to the assistant. Please try again.",
            { status: 502 }
          );
        }
      },
    },
  },
});
