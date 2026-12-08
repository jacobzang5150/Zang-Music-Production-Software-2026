export const currentRelease = {
  id: '2026-12-07-active-timer-list',
  title: 'Active project timers',
  items: ['Running project timers appear above your sidebar profile. Select a timer to reopen its clock.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
