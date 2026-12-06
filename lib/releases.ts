export const currentRelease = {
  id: '2026-12-06-substage-alignment',
  title: 'Aligned completion substages',
  items: ['Indented substages now line up with their parent stage at the right edge on phones and desktops.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
