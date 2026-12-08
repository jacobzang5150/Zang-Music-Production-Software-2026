export const currentRelease = {
  id: '2026-12-07-project-timers',
  title: 'Project timers',
  items: ['Open the timer beneath Budget to track hours, minutes, and seconds. Running and paused timers are saved with each project.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
