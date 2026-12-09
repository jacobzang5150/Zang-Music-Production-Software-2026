'use client';
import {useEffect, useState} from 'react';
import {DriveApi} from '@/lib/drive-files';
import {storageSummary, storageSize, type StorageQuota} from '@/lib/drive-storage';
import {observeDriveUploads} from '@/lib/drive-upload-queue';

export default function DriveStorage({token}: {token: string}) {
  const [quota, setQuota] = useState<ReturnType<typeof storageSummary>>(null);
  const [failed, setFailed] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(), api = new DriveApi(token);
    let pending = false;
    let scheduled: ReturnType<typeof setTimeout>;
    setQuota(null);setFailed(false);
    async function refresh() {
      if (pending || controller.signal.aborted) return;
      pending = true;
      try {
        const result = await (await api.request('about?fields=storageQuota(usage,limit)', {signal: controller.signal})).json() as {storageQuota?: StorageQuota};
        const next = result.storageQuota && storageSummary(result.storageQuota);
        if (!next) throw Error('Storage unavailable');
        if (!controller.signal.aborted) {setQuota(next);setFailed(false)}
      } catch {if (!controller.signal.aborted) setFailed(true)} finally {pending = false}
    }
    const changed = () => {clearTimeout(scheduled);scheduled = setTimeout(() => void refresh(), 1000)};
    const visible = () => {if (document.visibilityState === 'visible') void refresh()};
    void refresh();
    const stop = observeDriveUploads({changed: () => {}, failed: () => {}, finished: changed});
    const interval = setInterval(visible, 60000);
    window.addEventListener('session-drive-files-changed', changed);
    document.addEventListener('visibilitychange', visible);
    return () => {
      controller.abort();stop();clearInterval(interval);clearTimeout(scheduled);
      window.removeEventListener('session-drive-files-changed', changed);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [token, retry]);
  if (!quota) return <div className="drive-storage" role="status">{failed ? <button type="button" onClick={() => setRetry(value => value + 1)}>Retry storage usage</button> : 'Loading storage…'}</div>;
  const percent = quota.percent === null ? null : Math.min(100, quota.percent);
  return <div className="drive-storage" title="Storage shared across Google services">
    <div className="drive-storage-label"><span>Google storage</span>{percent !== null && <strong>{quota.percent!.toFixed(1)}% used</strong>}</div>
    {percent !== null && <div className="drive-storage-track" role="progressbar" aria-label="Google storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width: percent + '%'}}/></div>}
    <div className="drive-storage-label"><span>{storageSize(quota.used)} used</span><span>{quota.remaining === null ? 'Unlimited storage' : storageSize(quota.remaining) + ' remaining'}</span></div>
    {failed && <button type="button" onClick={() => setRetry(value => value + 1)}>Refresh storage usage</button>}
  </div>;
}
