export const currentRelease = {
  id: '2026-12-06-substage-connectors',
  title: 'Connected completion stages',
  items: ['Small L-shaped lines connect each substage to its parent.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
