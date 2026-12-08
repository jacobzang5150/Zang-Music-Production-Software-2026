export const currentRelease = {
  id: '2026-12-07-smooth-timer-sweep',
  title: 'Smoother project timer',
  items: ['The clock hand and progress ring now sweep smoothly through each minute.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
