export const currentRelease = {
  id: '2026-12-07-paused-timer-list',
  title: 'Paused project timers',
  items: ['Paused timers stay in the desktop sidebar until reset. On mobile, open a timer from its project.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
