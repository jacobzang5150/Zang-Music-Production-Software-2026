# Record Room development

Use the current Record Room production source as the baseline. Keep source changes committed to GitHub, deploy through the existing Vercel record-room project, and use the existing Supabase project for persistent user data.

For every user-facing change, append a release with a stable ID to the history in lib/releases.ts. Keep existing entries in publication order. Group notes by feature and reuse a detail key for a refinement only when its text covers the final behavior. A signed-in user sees one recap covering releases since their last recorded visit.

Invoice note rows must survive autosave, budget synchronization, and export without changing financial totals. Keep account-specific invoice settings private to that account.
