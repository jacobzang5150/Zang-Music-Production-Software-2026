# Record Room development

Use the current Record Room production source as the baseline. Keep source changes committed to GitHub, deploy through the existing Vercel record-room project, and use the existing Supabase project for persistent user data.

For every user-facing change, update lib/releases.ts with a new release title and concise notes describing the resulting behavior. The app shows these notes once per signed-in user per production deployment. Keep notes focused on the user's workflow.

Invoice note rows must survive autosave, budget synchronization, and export without changing financial totals. Keep account-specific invoice settings private to that account.
