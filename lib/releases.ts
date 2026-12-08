export const currentRelease = {
  id: '2026-12-07-project-timer-dial',
  title: 'A clock face for project timers',
  items: ['A clock hand and segmented ring trace each minute while the digital display shows your full elapsed time.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
