import type { Site } from './schema';
export interface ListEntry { id: string; date: string; href: string }
/** Decide which detail pages to open without treating out-of-range orders as errors. */
export function selectTasks(entries: ListEntry[], site: Site, from: string, to: string, seen: string[]): ListEntry[] {
  if (entries.some(e => !e.date)) throw new Error('一覧の注文日を読み取れませんでした。');
  const inRange = entries.filter(e => e.date >= from && e.date <= to);
  if (inRange.some(e => !e.id)) throw new Error('対象期間内の注文番号を読み取れませんでした。');
  const tasks = inRange.filter(e => !seen.includes(`${site}:${e.id}`)).slice(0, 5);
  return tasks;
}
