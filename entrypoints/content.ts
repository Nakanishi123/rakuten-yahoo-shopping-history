import { URLS, type Job, type WorkerTask } from '../lib/types';
import { list, detail } from '../lib/parser';
import { selectTasks } from '../lib/selection';
const text = (e: Element | null) => (e as HTMLElement | null)?.innerText?.trim() || e?.textContent?.trim() || '';
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const yahooUrl = (year: number) => `${URLS.yahoo}?year=${year}&title=`;
const detailPage = () => /\/details(?:\?|$)|purchase-history\/(?:\?|$)/.test(location.href) || (location.hostname === 'books.rakuten.co.jp' && location.pathname.startsWith('/mypage/delivery/')) || (location.hostname === 'biccamera.rakuten.co.jp' && location.pathname.startsWith('/mypage/detail/'));
export default defineContentScript({
  matches: ['https://order.my.rakuten.co.jp/*', 'https://books.rakuten.co.jp/mypage/delivery/*', 'https://biccamera.rakuten.co.jp/mypage/detail/*', 'https://odhistory.shopping.yahoo.co.jp/*'],
  main() { void (async () => {
    const { tabId } = await browser.runtime.sendMessage({ type:'identify' });
    for (;;) {
      await sleep(1200);
      const all = await browser.storage.local.get(['job', `worker:${tabId}`]) as { job?: Job; [key:string]: unknown };
      const job = all.job; const worker = all[`worker:${tabId}`] as WorkerTask | undefined;
      if (!job || job.status !== 'running') continue;
      if (worker && worker.jobStartedAt === job.startedAt) {
        try {
          if (detailPage()) {
            const order = detail(document, worker.site, worker.id, worker.date);
            const result = await browser.runtime.sendMessage({ type:'worker-result', order });
            if (result?.error) throw new Error(result.error);
            return;
          }
          if (worker.site === 'yahoo') {
            const link = [...document.querySelectorAll<HTMLAnchorElement>('a[onclick*="submitDetailButtonForm"]')].find(a => a.getAttribute('onclick')?.includes(`'${worker.id}'`));
            if (!link) throw new Error('Yahoo! の注文詳細へのリンクが見つかりません。');
            link.click(); await sleep(4000); continue;
          }
          throw new Error('注文詳細の画面を開けませんでした。');
        } catch (error) { await browser.runtime.sendMessage({type:'worker-result', error:error instanceof Error ? error.message : String(error)}); return; }
      }
      if (job.tabId !== tabId) continue;
      try {
        if (job.batch) { if (Date.now() - job.batch.startedAt > 120000) await browser.runtime.sendMessage({type:'batch-timeout'}); continue; }
        const site = job.sites[job.siteIndex]!;
        if (site === 'yahoo' && new URL(location.href).searchParams.get('year') !== String(job.year)) { location.href = yahooUrl(job.year); return; }
        if ([...document.querySelectorAll<HTMLElement>('[class*="loading"]')].some(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')) { await sleep(2000); continue; }
        const entries = list(document,site);
        if (!entries.length) { const body = document.body.innerText; if (!/注文.{0,20}(?:0\s*件|ありません|見つかりません)|(?:0\s*件|ありません).{0,20}注文/.test(body) && !/^0$/.test(text(document.querySelector('.elResultCount .elCount')))) throw new Error('注文一覧を読み取れませんでした。ログイン状態、またはサイトの画面を確認してください。'); }
        const tasks = selectTasks(entries, site, job.from, job.to, job.seen);
        const unsupported = site === 'rakuten' ? tasks.filter(e => !['order.my.rakuten.co.jp','books.rakuten.co.jp','biccamera.rakuten.co.jp'].includes(new URL(e.href).hostname)) : [];
        if (unsupported.length) {
          job.issues ||= [];
          for (const entry of unsupported) { job.issues.push({site,id:entry.id,date:entry.date,detailUrl:entry.href,reason:'この注文の詳細画面には未対応です。'}); job.seen.push(`${site}:${entry.id}`); }
          job.message = `${job.orders.length}件取得済み・未対応 ${job.issues.length}件`; await browser.storage.local.set({job}); continue;
        }
        if (tasks.length) { const response = await browser.runtime.sendMessage({type:'launch-batch', tasks, listUrl:location.href}); if (response?.error) throw new Error(response.error); continue; }
        const signature = `${site}:${site === 'yahoo' ? job.year : ''}:${entries.map(e => e.id).join(',')}`;
        if (job.pageKeys.includes(signature) && entries.length) throw new Error('ページ送りが進まなかったため停止しました。');
        job.pageKeys.push(signature);
        const nextPage = site === 'rakuten' ? document.querySelector<HTMLButtonElement>('button[aria-label="next"]:not([disabled]):not([class*="disabled"])') : [...document.querySelectorAll<HTMLAnchorElement>('a[href*="firstorder="]')].find(a => /次へ/.test(text(a)) || a.getAttribute('rel') === 'next');
        if (nextPage) { await browser.storage.local.set({job}); nextPage.click(); await sleep(2500); continue; }
        if (site === 'yahoo') { const years = [...document.querySelectorAll<HTMLOptionElement>('#year option')].map(o => Number(o.value)).filter(y => y >= Number(job.from.slice(0,4)) && y < job.year); if (years.length) { job.year = Math.max(...years); await browser.storage.local.set({job}); location.href = yahooUrl(job.year); return; } }
        job.siteIndex++; job.pageKeys = [];
        if (job.siteIndex >= job.sites.length) { job.status=job.issues?.length ? 'error' : 'done'; job.message=job.issues?.length ? `${job.orders.length}件取得しましたが、未取得の注文が${job.issues.length}件あります。` : `${job.orders.length}件の取得が完了しました。`; await browser.storage.local.set({job}); return; }
        job.year=Number(job.to.slice(0,4)); job.message='次のサイトを確認しています'; await browser.storage.local.set({job}); location.href=URLS[job.sites[job.siteIndex]!]; return;
      } catch(error) { const {job:latest} = await browser.storage.local.get('job') as {job?:Job}; if (latest?.status === 'running') { latest.status='error'; latest.error=error instanceof Error ? error.message : String(error); latest.message='取得を停止しました。途中までの結果を保存できます。'; await browser.storage.local.set({job:latest}); } return; }
    }
  })(); },
});
