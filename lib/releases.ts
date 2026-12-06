export const currentRelease = {
  id: '2026-12-06-completion-substages',
  title: 'Substages for completion stages',
  items: ['Use the three dots beside a stage to set its deadline or add a named substage. Check the stage and its substages to earn its percentage for each song.'],
};
// Every published deployment gets a fresh notice, even for a small follow-up fix.
export function releaseVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || currentRelease.id;
}
