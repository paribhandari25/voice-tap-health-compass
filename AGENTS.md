<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## TapVoice rules
- Progression score logic lives in src/lib/voicecare/metrics.ts (pure, tested in src/test/metrics.test.ts); why: shared by score writer, chat context and report.
- progression_scores has RLS with no policies and no authenticated grant; only service-role server code writes it. Why: the score must never reach a client.
- The chatbot is the server route src/routes/api/chat.ts; its context comes from context.server.ts and excludes the numeric score. Why: streamed text + hidden score.
- Voice features are computed in the browser (voice-analyzer.ts); raw audio is not stored. Why: privacy and simplicity.
- Persist chat in owner-scoped chat_conversations; serialize snapshots with ChatHistory and delete only on confirmed End chat. Why: navigation must not erase chat or late streams restore ended conversations.
