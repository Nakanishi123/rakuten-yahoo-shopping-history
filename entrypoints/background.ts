import { URLS, canResume, canRetryIssue, type Job, type Site, type WorkerTask } from '../lib/types';
import { OrderSchema } from '../lib/schema';

export default defineBackground(() => {
  // Serialize read-modify-write operations: five detail tabs can finish simultaneously.
  let chain: Promise<void> = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = chain.then(fn, fn); chain = result.then(() => {}, () => {}); return result;
  }
  async function cleanWorkers() {
    const all = await browser.storage.local.get(null);
    const keys = Object.keys(all).filter(key => key.startsWith('worker:'));
    await browser.storage.local.remove(keys);
    await Promise.all(keys.map(key => browser.tabs.remove(Number(key.slice(7))).catch(() => {})));
  }
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'identify') { sendResponse({ tabId: sender.tab?.id }); return; }
    if (!['start','resume','resume-previous','stop','launch-batch','worker-result','batch-timeout'].includes(message?.type)) return;
    void serial(async () => {
      let { job } = await browser.storage.local.get('job') as { job?: Job };
      if (message.type === 'start') {
        if (job?.status === 'running') throw new Error('すでに取得中です。');
        await cleanWorkers();
        const sites = message.sites as Site[];
        const next: Job = { schemaVersion: 2, status:'running', sites, siteIndex:0, from:message.from, to:message.to, year:Number(message.to.slice(0,4)), orders:[], seen:[], pageKeys:[], message:'取得用のタブを準備しています', startedAt:new Date().toISOString() };
        // Keep the last result recoverable until the new one is finished.
        if (job) await browser.storage.local.set({ previousJob: job });
        await browser.storage.local.set({ job: next });
        const tab = await browser.tabs.create({ url: URLS[sites[0]!], active: false });
        next.tabId = tab.id; await browser.storage.local.set({ job: next }); return;
      }
      if (message.type === 'resume-previous') {
        const stored = await browser.storage.local.get('previousJob'); const previous = stored.previousJob as Job | undefined;
        if (job?.status === 'running' || !previous || !canResume(previous)) throw new Error('前の結果は再開できません。');
        await browser.storage.local.set({ previousJob: job }); job = previous;
      }
      if (!job) return;
      if (message.type === 'resume' || message.type === 'resume-previous') {
        if (!canResume(job)) throw new Error('この結果は再開できません。');
        const retry = (job.issues || []).filter(canRetryIssue);
        if (retry.length) {
          const seenToRetry = new Set(retry.map(issue => `${issue.site}:${issue.id}`));
          job.seen = job.seen.filter(key => !seenToRetry.has(key));
          job.issues = (job.issues || []).filter(issue => !canRetryIssue(issue));
          const earliest = Math.min(...retry.map(issue => job!.sites.indexOf(issue.site)).filter(index => index >= 0));
          if (Number.isFinite(earliest)) job.siteIndex = Math.min(job.siteIndex, earliest);
          job.year = Number(job.to.slice(0, 4));
        }
        await cleanWorkers(); job.status = 'running'; job.error = undefined; job.batch = undefined; job.pending = undefined; job.pageKeys = [];
        job.startedAt = new Date().toISOString(); job.message = '取得を再開しています';
        await browser.storage.local.set({job});
        const tab = await browser.tabs.create({url:URLS[job.sites[job.siteIndex]!],active:false}); job.tabId = tab.id; await browser.storage.local.set({job}); return;
      }
      if (message.type === 'stop' || message.type === 'batch-timeout') {
        if (job.status === 'running') { job.status = message.type === 'stop' ? 'stopped' : 'error'; job.message = message.type === 'stop' ? '取得を中止しました。途中までの結果を保存できます。' : '注文詳細の取得が時間内に完了しませんでした。'; job.batch = undefined; await browser.storage.local.set({ job }); await cleanWorkers(); } return;
      }
      if (message.type === 'launch-batch') {
        if (sender.tab?.id !== job.tabId || job.status !== 'running' || job.batch) return;
        const tasks = message.tasks as Array<{id:string;date:string;href:string}>;
        if (!Array.isArray(tasks) || !tasks.length || tasks.length > 5) throw new Error('取得対象が不正です。');
        const site = job.sites[job.siteIndex]!;
        job.batch = { ids: tasks.map(task => task.id), startedAt: Date.now() }; job.message = `注文詳細を並行取得中（${job.orders.length}件完了）`;
        await browser.storage.local.set({ job });
        try {
          for (const task of tasks) {
            const tab = await browser.tabs.create({ url: site === 'rakuten' ? task.href : message.listUrl, active: false });
            if (tab.id === undefined) throw new Error('取得用タブを作成できませんでした。');
            const worker: WorkerTask = { site, id:task.id, date:task.date, jobStartedAt:job.startedAt };
            await browser.storage.local.set({ [`worker:${tab.id}`]: worker });
          }
        } catch (error) {
          job.status = 'error'; job.batch = undefined; job.message = '取得用タブを準備できませんでした。';
          job.error = error instanceof Error ? error.message : String(error);
          await browser.storage.local.set({ job }); await cleanWorkers(); throw error;
        }
        return;
      }
      if (message.type === 'worker-result') {
        const id = sender.tab?.id; if (id === undefined) return;
        const key = `worker:${id}`; const record = await browser.storage.local.get(key); const worker = record[key] as WorkerTask | undefined;
        if (!worker) return;
        if (job.status === 'running' && job.startedAt === worker.jobStartedAt && job.batch?.ids.includes(worker.id)) {
          if (message.error) { job.status = 'error'; job.error = message.error; job.message = '注文詳細の取得を停止しました。途中までの結果を保存できます。'; job.batch = undefined; }
          else {
            const order = OrderSchema.parse(message.order);
            if (order.id !== worker.id || order.site !== worker.site) throw new Error('取得した注文が対象と一致しません。');
            if (!job.seen.includes(`${worker.site}:${worker.id}`)) { job.orders.push(order); job.seen.push(`${worker.site}:${worker.id}`); }
            job.batch.ids = job.batch.ids.filter(item => item !== worker.id); if (!job.batch.ids.length) job.batch = undefined;
            job.message = `${job.orders.length}件取得済み`;
          }
          await browser.storage.local.set({ job });
        }
        await browser.storage.local.remove(key); await browser.tabs.remove(id).catch(() => {});
        if (job.status === 'error') await cleanWorkers();
      }
    }).then(() => sendResponse({ok:true}), error => sendResponse({error: error instanceof Error ? error.message : String(error)}));
    return true;
  });
  browser.tabs.onUpdated.addListener((id, change, tab) => {
    if (change.status !== 'complete' || !tab.url || !/^https:\/\/(?:login\.yahoo\.co\.jp|(?:grp|my|login)\.account\.rakuten\.co\.jp)\//.test(tab.url)) return;
    void serial(async () => { const all = await browser.storage.local.get(['job',`worker:${id}`]); const job = all.job as Job | undefined;
      if (job?.status === 'running' && (job.tabId === id || all[`worker:${id}`])) { job.status = 'error'; job.message = 'ログインが必要なため取得を停止しました。'; job.error = '対象サイトへログインしてから、もう一度開始してください。'; job.batch = undefined; await browser.storage.local.set({ job }); await cleanWorkers(); }
    });
  });
  browser.tabs.onRemoved.addListener(id => { void serial(async () => { const all = await browser.storage.local.get(['job',`worker:${id}`]); const job = all.job as Job | undefined;
    if (job?.status === 'running' && (job.tabId === id || all[`worker:${id}`])) { job.status = 'error'; job.message = '取得用タブが閉じられました。'; job.batch = undefined; await browser.storage.local.set({ job }); await cleanWorkers(); }
  }); });
});
