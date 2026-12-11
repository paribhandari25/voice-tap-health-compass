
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

          const response = await fetch(RENDER_API, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: auth,
            },
            body: JSON.stringify(body),
          });

          if (!response.ok) {
            const error = await response.json().catch(() => null);

            console.error("Render chat error:", response.status, error);

            return new Response(
              error?.detail || "The assistant is unavailable right now.",
              { status: response.status }
            );
          }

          const result = await response.json();

          if (typeof result.response !== "string") {
            return new Response("Invalid response from assistant.", {
              status: 502,
            });
          }

          // Preserve the existing frontend's text-stream interface.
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
