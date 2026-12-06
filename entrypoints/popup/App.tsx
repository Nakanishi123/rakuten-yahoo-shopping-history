import { useEffect, useState } from 'react';
import { canResume, type Job, type Site } from '../../lib/types';
import { ExportSchema } from '../../lib/schema';
import { localDate, oneYearEarlier } from '../../lib/date';
import './App.css';

const today = () => localDate(new Date());
function App() {
  const [from, setFrom] = useState(() => localDate(oneYearEarlier(new Date())));
  const [to, setTo] = useState(today());
  const [sites, setSites] = useState<Site[]>(['rakuten', 'yahoo']);
  const [job, setJob] = useState<Job>();
  const [previousJob, setPreviousJob] = useState<Job>();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void browser.storage.local.get(['job', 'previousJob']).then(({ job, previousJob }) => { setJob(job as Job | undefined); setPreviousJob(previousJob as Job | undefined); });
    const handler = (changes: Record<string, { newValue?: unknown }>, area: string) => { if (area === 'local' && changes.job) setJob(changes.job.newValue as Job); if (area === 'local' && changes.previousJob) setPreviousJob(changes.previousJob.newValue as Job); };
    browser.storage.onChanged.addListener(handler); return () => browser.storage.onChanged.removeListener(handler);
  }, []);
  const running = job?.status === 'running';
  const toggle = (site: Site) => setSites(old => old.includes(site) ? old.filter(s => s !== site) : [...old, site]);
  async function start() {
    setError('');
    if (!sites.length || !from || !to || from > to) { setError('サイトと正しい期間を指定してください。'); return; }
    setStarting(true);
    try { const response = await browser.runtime.sendMessage({ type: 'start', sites, from, to }); if (response?.error) setError(response.error); }
    catch { setError('取得を開始できませんでした。拡張機能を更新してお試しください。'); }
    finally { setStarting(false); }
  }
  async function resume(previous = false) { setError(''); setStarting(true); try { const response = await browser.runtime.sendMessage({type:previous ? 'resume-previous' : 'resume'}); if (response?.error) setError(response.error); } catch { setError('再開できませんでした。'); } finally { setStarting(false); } }
  function download(job: Job) {
    const parsed = ExportSchema.safeParse({ format: 'shopping-history', version: 2, exportedAt: new Date().toISOString(), period: { from: job.from, to: job.to }, sites: job.sites, status: job.status, orders: job.orders, issues: job.issues || [] });
    if (!parsed.success && job.schemaVersion === 2) { setError('出力データの検証に失敗しました。取得結果を確認してください。'); return; }
    const data = job.schemaVersion === 2 && parsed.success ? parsed.data : { format: 'shopping-history', version: 1, exportedAt: new Date().toISOString(), period: { from: job.from, to: job.to }, sites: job.sites, status: job.status, orders: job.orders };
    if (job.schemaVersion !== 2) setError('以前の形式の結果をそのまま保存します。新形式は取得し直すと使えます。');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `shopping-history-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return <main>
    <header><div className="brand"><span className="mark">買</span><span>お買いもの記録<small>SHOPPING ARCHIVE</small></span></div><span className="edition">01 / 02</span></header>
    <section className="intro"><div className="eyebrow"><span className="dot"/> YOUR PERSONAL ARCHIVE</div><h1>買ったものを、<br/><em>ひとまとめに。</em></h1><p>ふたつの購入履歴を、ひとつのファイルへ。</p></section>
    <section className="form"><div className="section-title"><span>01</span><h2>新しく取得するサイト</h2><small>SELECT STORES</small></div><div className="stores">
      <button className={`store ${sites.includes('rakuten') ? 'selected' : ''}`} onClick={() => toggle('rakuten')} disabled={running || starting} aria-pressed={sites.includes('rakuten')}><span className="store-icon rakuten">R</span><span>楽天市場<small>RAKUTEN</small></span><b>{sites.includes('rakuten') ? '✓' : '+'}</b></button>
      <button className={`store ${sites.includes('yahoo') ? 'selected' : ''}`} onClick={() => toggle('yahoo')} disabled={running || starting} aria-pressed={sites.includes('yahoo')}><span className="store-icon yahoo">Y!</span><span>Yahoo!<small>SHOPPING</small></span><b>{sites.includes('yahoo') ? '✓' : '+'}</b></button>
    </div><div className="section-title period-title"><span>02</span><h2>注文の期間</h2><small>DATE RANGE</small></div><div className="dates"><label>はじめ<input type="date" value={from} onChange={e=>setFrom(e.target.value)} disabled={running || starting}/></label><span>→</span><label>おわり<input type="date" value={to} onChange={e=>setTo(e.target.value)} disabled={running || starting}/></label></div><p className="hint">指定した日を含む注文が対象です。</p>
    {error && <p className="error" role="alert">{error}</p>}
    {running ? <button className="primary stop" onClick={() => void browser.runtime.sendMessage({type:'stop'})}>取得を中止する <span>×</span></button> : <button className="primary" disabled={starting} onClick={() => void start()}>{starting ? '準備中…' : 'この条件で新しく取得する'} <span>↗</span></button>}
    </section>
    {job && <section className="progress" aria-live="polite"><div className="progress-top"><span className={running ? 'status pulse' : 'status'}>{running ? '取得中' : job.status === 'done' ? '取得完了' : job.status === 'stopped' ? '中止' : '要確認'}</span><strong>{job.orders.length}<small> 件</small></strong></div><p>{job.message}</p><p className="job-period">この結果の期間：<strong>{job.from} 〜 {job.to}</strong><br/>対象：{job.sites.map(site => site === 'rakuten' ? '楽天市場' : 'Yahoo!ショッピング').join(' / ')}　・　{job.schemaVersion === 2 ? '新形式 v2' : '旧形式 v1'}</p>{job.error && <p className="error">{job.error}</p>}{!!job.issues?.length && <p className="error">詳細を取得できなかった注文：{job.issues.length}件。JSON の issues を確認してください。</p>}{!running && canResume(job) && <button className="download" disabled={starting} onClick={() => void resume()}>途中から再開 ↻</button>}<button className="download" onClick={() => download(job)} disabled={!job.orders.length && job.status !== 'done'}>JSON を保存 <span>↓</span></button></section>}
    {previousJob && <section className="previous"><strong>ひとつ前の取得結果</strong><p>{previousJob.from} 〜 {previousJob.to} · {previousJob.orders.length}件</p><button onClick={() => download(previousJob)}>前の結果を JSON で保存 ↓</button>{!running && canResume(previousJob) && <button className="resume-previous" disabled={starting} onClick={() => void resume(true)}>前の結果から再開 ↻</button>}</section>}
    <footer><span>◒</span> データはこのブラウザ内で処理されます。<br/>JSON には住所などが含まれる場合があります。<br/>各サイトにログインしてから開始してください。</footer>
  </main>;
}
export default App;
