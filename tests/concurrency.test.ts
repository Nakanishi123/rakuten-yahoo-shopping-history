// Run the production background bundle with in-memory WebExtension APIs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { detail } from '../lib/parser';

test('five workers finish concurrently without losing or duplicating orders', async () => {
  const data: Record<string, any> = {}; let nextId = 10; let listener: any; const removed: number[] = [];
  const api = { runtime: { id:'test', onMessage:{addListener(fn:any){listener=fn}} }, storage:{ local:{
    async get(keys:any) { if(keys===null)return structuredClone(data); const result:Record<string,any>={}; for(const key of Array.isArray(keys)?keys:[keys]) if(key in data) result[key]=structuredClone(data[key]); return result; },
    async set(values:any){ Object.assign(data,structuredClone(values)); }, async remove(keys:any){ for(const key of Array.isArray(keys)?keys:[keys]) delete data[key]; }
  }}, tabs:{ async create(){return {id:++nextId}}, async remove(id:number){removed.push(id)}, onUpdated:{addListener(){}},onRemoved:{addListener(){}} }};
  runInNewContext(readFileSync('.output/chrome-mv3/background.js','utf8'),{browser:api,console,URL,Date,Promise,setTimeout,clearTimeout});
  const send = (msg:any, tabId?:number) => new Promise<any>(resolve => listener(msg,{tab:tabId ? {id:tabId}:undefined},resolve));
  assert.equal((await send({type:'start',sites:['rakuten'],from:'2026-01-01',to:'2026-12-31'})).ok,true);
  const coordinator = data.job.tabId; const tasks = Array.from({length:5},(_,i)=>({id:`order-${i}`,date:'2026-01-01',href:`https://order.my.rakuten.co.jp/purchase-history/?order_number=order-${i}`}));
  assert.equal((await send({type:'launch-batch',tasks,listUrl:'https://order.my.rakuten.co.jp/purchase-history/order-list'},coordinator)).ok,true);
  assert.equal(data.job.batch.ids.length,5); const workers = Object.keys(data).filter(x=>x.startsWith('worker:')); assert.equal(workers.length,5);
  const outcomes=await Promise.all(workers.map(key=>{ const task=data[key], d=new JSDOM(`<title>注文詳細</title><body>注文詳細 ${task.id}</body>`,{url:'https://order.my.rakuten.co.jp/purchase-history/'}).window.document; return send({type:'worker-result',order:detail(d,'rakuten',task.id,task.date)},Number(key.slice(7))); }));
  assert.ok(outcomes.every(x=>x.ok)); assert.equal(data.job.orders.length,5); assert.equal(new Set(data.job.seen).size,5); assert.equal(data.job.batch,undefined); assert.equal(removed.length,5);
  assert.equal((await send({type:'stop'})).ok,true); assert.equal(data.job.status,'stopped');
  assert.equal((await send({type:'resume'})).ok,true); assert.equal(data.job.status,'running'); assert.equal(data.job.orders.length,5); assert.equal(new Set(data.job.seen).size,5);
  await send({type:'stop'}); await send({type:'start',sites:['yahoo'],from:'2026-01-01',to:'2026-12-31'}); await send({type:'stop'});
  assert.equal((await send({type:'resume-previous'})).ok,true); assert.equal(data.job.orders.length,5); assert.equal(data.job.status,'running'); assert.equal(data.previousJob.sites[0],'yahoo');
});

test('a newly supported previously skipped order is eligible for retry', async () => {
  const { canRetryIssue, canResume } = await import('../lib/types');
  const issue = {site:'rakuten' as const,id:'x',date:'2022-02-12',detailUrl:'https://biccamera.rakuten.co.jp/mypage/detail/x',reason:'未対応'};
  assert.equal(canRetryIssue(issue), true);
  assert.equal(canRetryIssue({...issue, detailUrl:'https://other.example/detail/x'}), false);
  assert.equal(canResume({schemaVersion:2,status:'error',sites:['rakuten'],siteIndex:1,from:'2022-01-01',to:'2022-12-31',year:2022,orders:[],seen:['rakuten:x'],pageKeys:[],message:'',startedAt:'now',issues:[issue]}), true);
});
