export type StorageQuota = {usage?: string; limit?: string};
export function storageSummary(quota: StorageQuota) {
  const used = Number(quota.usage), limit = quota.limit === undefined ? null : Number(quota.limit);
  if (!Number.isFinite(used) || used < 0 || (limit !== null && (!Number.isFinite(limit) || limit < 0))) return null;
  return {used, limit, remaining: limit === null ? null : Math.max(0, limit - used),
    percent: limit === null ? null : limit === 0 ? (used > 0 ? 100 : 0) : used / limit * 100};
}
export function storageSize(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const index = bytes > 0 ? Math.min(units.length - 1, Math.floor(Math.log10(bytes) / 3)) : 0;
  return new Intl.NumberFormat(undefined, {maximumFractionDigits: 1}).format(bytes / 1000 ** Math.max(0, index)) + ' ' + units[Math.max(0, index)];
}
