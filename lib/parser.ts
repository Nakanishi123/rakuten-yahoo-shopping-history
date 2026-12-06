import { OrderSchema, type Item, type Order, type Site } from './schema';

const text = (e: Element | null | undefined): string => ((e as HTMLElement | null)?.innerText || e?.textContent || '').trim();
const url = (a: Element | null | undefined, base: string) => { const value = a?.getAttribute('href'); if (!value || !/^https?:/i.test(value)) return null; try { return new URL(value, base).href; } catch { return null; } };
const money = (s: string | undefined | null) => { if (!s) return null; if (/送料無料/.test(s)) return 0; const m = s.replace(/[−－]/g, '-').match(/-?\s*[\d,]+\s*円/); if (!m) return null; return Number(m[0].replace(/[^\d-]/g, '')); };
const points = (s: string | null) => { const match = s?.replace(/[−－]/g, '-').match(/-?\s*[\d,]+\s*(?:pt|ポイント)/i); return match ? Number(match[0].replace(/[^\d-]/g, '')) : null; };
export const dateOf = (s: string): string | undefined => { const m = s.match(/(20\d{2})\s*(?:年|\/)\s*(\d{1,2})\s*(?:月|\/)\s*(\d{1,2})/); return m ? `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}` : undefined; };
export function list(doc: Document, site: Site) {
  if (site === 'rakuten') return [...doc.querySelectorAll<HTMLAnchorElement>('a[aria-label="注文詳細"]')].map(a => {
    let p: Element | null = a;
    while (p && !/注文日\s*[：:]/.test(text(p))) p = p.parentElement;
    const header = text(p);
    const id = new URL(a.href).searchParams.get('order_number') || header.match(/注文番号\s*[：:]\s*([\w-]+)/)?.[1] || '';
    return { id, date: dateOf(header) || '', href: a.href };
  });
  return [...doc.querySelectorAll<HTMLAnchorElement>('a[onclick*="submitDetailButtonForm"]')].map(a => { const id = a.getAttribute('onclick')?.match(/submitDetailButtonForm\(['"]([^'"]+)/)?.[1] || ''; let group = a.closest('.elItemList')?.parentElement?.parentElement || null; while (group && !dateOf(text(group))) group = group.parentElement; return { id, date: dateOf(text(group)) || '', href: '' }; });
}
function yahooFields(doc: Document) { return [...doc.querySelectorAll('dl')].flatMap(dl => { const label = text(dl.querySelector('dt')); const value = text(dl.querySelector('dd')); return label && value ? [{label, value}] : []; }); }
function rakutenFields(doc: Document) {
  const labels = ['小計','送料','手数料','クーポン利用','ポイント利用','支払い金額','お届け先','配送方法','注文者情報','支払い方法','現在のステータス'];
  return labels.flatMap(label => { const el = [...doc.querySelectorAll('span,h3')].find(e => text(e) === label); if (!el) return []; let p: Element | null = el.parentElement; for (let i=0; p && i<5; i++, p=p.parentElement) { const value = text(p).replace(label, '').trim(); if (value && !/^※\s*\d+$/.test(value) && value.length < 2500) return [{label,value}]; } return []; });
}
function rakutenItems(doc: Document): Item[] {
  const cards = new Set<Element>();
  for (const marker of doc.querySelectorAll('span')) {
    if (!/^数量[：:]$/.test(text(marker))) continue;
    let root = marker.parentElement;
    while (root && !root.querySelector('a[aria-label]')) root = root.parentElement;
    if (root && root.querySelectorAll('span').length < 100) cards.add(root);
  }
  return [...cards].flatMap(root => {
    const a = [...root.querySelectorAll<HTMLAnchorElement>('a[aria-label]')].find(e => text(e) && !/^(商品ページがありません|ショップ)/.test(text(e)));
    if (!a) return [];
    const raw = text(root); const price = text(root.querySelector('[class*="number-display"][class*="size-s"]'));
    const image = root.parentElement?.querySelector<HTMLImageElement>('img');
    const quantity = raw.match(/数量\s*[：:]\s*(\d+)/)?.[1];
    return [{name:text(a),url:url(a,doc.URL),imageUrl:image?.src?.startsWith('http') ? image.src : null,unitPrice:money(price) ?? money(raw),quantity:quantity ? Number(quantity) : null,options:null,rawText:raw}];
  });
}
function booksFields(doc: Document) {
  const fields = [...doc.querySelectorAll('.receipt-table__row')].flatMap(row => {
    const label = text(row.querySelector('span:not(.price)')); const value = text(row.querySelector('.price'));
    return label && value ? [{label, value}] : [];
  });
  for (const block of doc.querySelectorAll('.receipt-table__block2')) {
    const label = text(block.querySelector('.receipt-table__heading')); const value = text(block.querySelector('.receipt-table__data'));
    if (label && value) fields.push({label, value});
  }
  return fields;
}
function booksItems(doc: Document): Item[] {
  return [...doc.querySelectorAll('.item-detail')].flatMap(root => {
    const a = root.querySelector<HTMLAnchorElement>('.item-detail__title a'); const name = text(a);
    if (!name) return [];
    const qty = text(root.querySelector('.item-detail__order-num')).match(/\d+/)?.[0];
    const image = root.parentElement?.querySelector<HTMLImageElement>('img');
    return [{name, url:url(a,doc.URL), imageUrl:image?.src?.startsWith('http') ? image.src : null,
      unitPrice:money(text(root.querySelector('.item-detail__price-num'))), quantity:qty ? Number(qty) : null, options:null, rawText:text(root)}];
  });
}
function bicFields(doc: Document) {
  const fields = [...doc.querySelectorAll('.p-orderInfo__table tr, .c-section tr')].flatMap(row => {
    const label = text(row.querySelector('th')); const value = text(row.querySelector('td'));
    return label && value ? [{label, value}] : [];
  });
  return fields;
}
function bicItems(doc: Document): Item[] {
  return [...doc.querySelectorAll('.p-orderDelivery__productItem')].flatMap(root => {
    const a = root.querySelector<HTMLAnchorElement>('.p-orderDelivery__productTitle a'); const name = text(a);
    if (!name) return [];
    const rows = [...root.querySelectorAll('tr')];
    const value = (label: RegExp) => text(rows.find(row => label.test(text(row.querySelector('th'))))?.querySelector('td'));
    const qty = value(/^数量/).match(/\d+/)?.[0];
    const image = root.querySelector<HTMLImageElement>('img');
    return [{name, url:url(a,doc.URL), imageUrl:image?.src?.startsWith('http') ? image.src : null,
      unitPrice:money(value(/^単価/)), quantity:qty ? Number(qty) : null, options:null, rawText:text(root)}];
  });
}
function yahooItems(doc: Document): Item[] { return [...doc.querySelectorAll('#orddtl .elList > li')].flatMap(root => { const name = text(root.querySelector('.elName')); if (!name) return []; const img = root.querySelector<HTMLImageElement>('.elImage img'); const price = text(root.querySelector('.elPrice')); const qty = text(root.querySelector('.elNum')).match(/\d+/)?.[0]; const option = text(root.querySelector('.elItemOption')); return [{ name, url: url(root.querySelector('.elName a'),doc.URL), imageUrl: img?.src?.startsWith('http') ? img.src : null, unitPrice:money(price), quantity:qty ? Number(qty) : null, options:option || null, rawText:text(root) }]; }); }
export function detail(doc: Document, site: Site, id: string, date: string): Order {
  const body = (doc.body as HTMLElement).innerText || doc.body.textContent || '';
  const isBooks = new URL(doc.URL).hostname === 'books.rakuten.co.jp';
  const isBic = new URL(doc.URL).hostname === 'biccamera.rakuten.co.jp';
  if (!(isBooks ? /注文[・配送状況の確認]+/.test(doc.title + body) : /注文(?:履歴)?詳細/.test(doc.title + body.slice(0, 1500))) || !body.includes(id)) throw new Error('注文詳細を確認できません。ログイン状態や画面の変更を確認してください。');
  const fields = site === 'yahoo' ? yahooFields(doc) : isBooks ? booksFields(doc) : isBic ? bicFields(doc) : rakutenFields(doc);
  const get = (...labels:string[]) => fields.find(x => labels.some(label => x.label.replace(/\s+/g,'').startsWith(label)))?.value || null;
  const amounts = fields.filter(x => /小計|商品合計|送料|手数料|クーポン|ポイント利用|支払い金額|合計金額/.test(x.label));
  const items = site === 'yahoo' ? yahooItems(doc) : isBooks ? booksItems(doc) : isBic ? bicItems(doc) : rakutenItems(doc);
  const shopLink = doc.querySelector<HTMLAnchorElement>(site === 'yahoo' ? '#buystr a[href^="http"]' : 'a[href*="ph_shopname_link_click_detail"]');
  const when = site === 'yahoo' ? get('注文日時') : body.match(/注文日時\s*[：:]\s*([^\n]+)/)?.[1]?.split(/注文番号/)[0]?.trim() || null;
  const tracking = body.match(/(?:伝票番号|お問い合わせ番号)\s*[：:]\s*([^\n]+)/)?.[1]?.trim() || null;
  const warnings: string[] = [];
  if (!items.length) warnings.push('商品明細を構造化できませんでした。rawText を確認してください。');
  else if (items.some(item => item.unitPrice === null || item.quantity === null)) warnings.push('一部の商品の単価または数量を取得できませんでした。');
  if (money(get('支払い金額','お支払合計','総合計','合計金額')) === null) warnings.push('支払い金額を取得できませんでした。');
  const detailUrl = new URL(doc.URL); if (isBic) { detailUrl.search = ''; detailUrl.hash = ''; }
  const result = { site,id,date,orderedAt:when,detailUrl:detailUrl.href,shop:{name:isBooks ? '楽天ブックス' : isBic ? '楽天ビック' : text(shopLink)||null,url:isBooks ? 'https://books.rakuten.co.jp/' : isBic ? 'https://biccamera.rakuten.co.jp/' : url(shopLink,doc.URL)},status:get('現在のステータス') || (site === 'yahoo' ? text(doc.querySelector('#deliver .elMessage')) || null : null),items,
    amounts:{currency:'JPY' as const,subtotal:money(get('小計','商品合計')),shipping:money(get('送料')),fees:money(get('手数料','決済手数料')),discount:money(get('クーポン利用')),pointsUsed:points(get('ポイント利用','PayPayポイント利用')),total:money(get('支払い金額','お支払合計','総合計','合計金額')),breakdown:amounts},
    payment:{method:get('お支払い方法','支払い方法'),details:fields.filter(x=>/支払い|決済/.test(x.label))},shipping:{method:get('お届け方法','配送方法'),recipient:get('お届け先'),tracking},details:fields,rawText:body,warnings };
  return OrderSchema.parse(result);
}
