import type { Order, Site } from './schema';
export type { Order, Site } from './schema';
export interface Job { schemaVersion?: 2; status: 'running' | 'done' | 'stopped' | 'error'; sites: Site[]; siteIndex: number; from: string; to: string; year: number; tabId?: number; orders: Order[]; seen: string[]; pageKeys: string[]; issues?: Array<{ site: Site; id: string; date: string; detailUrl: string; reason: string }>; pending?: { id: string; date: string }; batch?: { ids: string[]; startedAt: number }; message: string; error?: string; startedAt: string }
export const URLS: Record<Site, string> = { rakuten: 'https://order.my.rakuten.co.jp/purchase-history/order-list', yahoo: 'https://odhistory.shopping.yahoo.co.jp/order-history/list' };

export interface WorkerTask { site: Site; id: string; date: string; jobStartedAt: string }

const SUPPORTED_DETAIL_HOSTS = new Set(['order.my.rakuten.co.jp', 'books.rakuten.co.jp', 'biccamera.rakuten.co.jp']);
export function canRetryIssue(issue: NonNullable<Job['issues']>[number]): boolean {
  try { return issue.site === 'rakuten' && SUPPORTED_DETAIL_HOSTS.has(new URL(issue.detailUrl).hostname); }
  catch { return false; }
}
export function canResume(job: Job): boolean {
  return job.schemaVersion === 2 && job.status !== 'running' && (job.siteIndex < job.sites.length || !!job.issues?.some(canRetryIssue));
}
