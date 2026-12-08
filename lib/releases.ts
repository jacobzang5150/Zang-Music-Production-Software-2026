export const currentRelease = {
  id: '2026-12-07-instant-timer-controls',
  title: 'Instant timer controls',
  items: ['Start, pause, resume, and reset now update the timer immediately. Your time saves in the background.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
