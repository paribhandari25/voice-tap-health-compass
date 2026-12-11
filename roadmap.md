# Roadmap

- [x] Save account-specific chat until End chat; navigation, reload, continued context and deletion verified with mocked services. Real-account testing unavailable for the user-managed Supabase connection.

Data decision (user, 2026-12-10): start the new Supabase empty — no database export or restore.

- [ ] User creates their own Supabase project and runs `voicecare-schema.sql` in its SQL editor
- [ ] User sets up sign-in there: email + 6-digit code confirmation
- [ ] User links the Supabase organization (workspace owner/admin) and connects via Settings -> General -> External Supabase -> Connect
- [ ] Verify the app against the connected project: sign in, record "aah", tapping task, chat, doctor report
- [ ] Remove the Lovable Cloud database only after the app works: More -> Database -> Manage -> Settings
