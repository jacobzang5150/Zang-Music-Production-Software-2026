export const currentRelease = {
  id: '2026-12-06-consistent-theme-colors',
  title: 'Your theme throughout Record Room',
  items: [
    'Drive icons, invoice controls, budgets, calendars, and background accents now follow your selected palette.',
    'The Record Room logo keeps its original colors.',
  ],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
