import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { detail, list } from '../lib/parser';
import { ExportSchema } from '../lib/schema';
const doc = (html: string, url: string) => new JSDOM(html, {url}).window.document;

test('both lists pair each order with its own date', () => {
  const r = doc('<div>注文日：2026/1/3(土) <a aria-label="注文詳細" href="https://order.my.rakuten.co.jp/purchase-history/?order_number=123">注文詳細</a></div>', 'https://order.my.rakuten.co.jp/purchase-history/order-list');
  assert.deepEqual(list(r,'rakuten').map(o => [o.id,o.date]), [['123','2026-01-03']]);
  const y = doc(`<li class="elOrderItem"><p>2025年2月1日</p><ul><li class="elItemList"><a onclick="submitDetailButtonForm('shop-1')">注文詳細</a></li><li class="elItemList"><a onclick="submitDetailButtonForm('shop-2')">注文詳細</a></li></ul></li>`, 'https://odhistory.shopping.yahoo.co.jp/order-history/list');
  assert.deepEqual(list(y,'yahoo').map(o => [o.id,o.date]), [['shop-1','2025-02-01'],['shop-2','2025-02-01']]);
});
test('Yahoo extracts multiple products, quantities and monetary breakdown', () => {
  const d = doc(`<title>注文履歴詳細</title><body>shop-1<div id="orddtl"><ul class="elList"><li><div class="elName"><a href="https://store.shopping.yahoo.co.jp/a">商品 A</a></div><span class="elPrice">1,200円</span><span class="elNum">×2</span></li><li><div class="elName"><a href="https://store.shopping.yahoo.co.jp/b">商品 B</a></div><span class="elPrice">200円</span><span class="elNum">×1</span></li></ul></div><dl><dt>商品合計（3点）</dt><dd>2,600円</dd></dl><dl><dt>送料</dt><dd>0円</dd></dl><dl><dt>クーポン利用</dt><dd>-300円</dd></dl><dl><dt>合計金額（税込）</dt><dd>2,300円</dd></dl></body>`, 'https://odhistory.shopping.yahoo.co.jp/order-history/details');
  const o = detail(d,'yahoo','shop-1','2025-02-01'); assert.equal(o.items.length,2); assert.equal(o.items[0]?.unitPrice,1200); assert.equal(o.items[0]?.quantity,2); assert.equal(o.amounts.subtotal,2600); assert.equal(o.amounts.discount,-300); assert.equal(o.amounts.total,2300); assert.throws(() => detail(d,'yahoo','wrong','2025-02-01'));
});
test('Rakuten extracts unit price and quantity and does not infer missing amounts', () => {
  const d = doc(`<title>購入履歴詳細</title><body><h1>注文詳細</h1>注文番号：123<div><a aria-label="商品 C" href="https://item.rakuten.co.jp/shop/item/">商品 C</a><div class="number-display size-s">500円</div><span>数量：</span>2</div><div><span>小計</span><span>1,000円</span></div><div><span>送料</span><span>送料無料</span></div></body>`, 'https://order.my.rakuten.co.jp/purchase-history/?order_number=123');
  const o = detail(d,'rakuten','123','2026-01-03'); assert.equal(o.items.length,1); assert.equal(o.items[0]?.unitPrice,500); assert.equal(o.items[0]?.quantity,2); assert.equal(o.amounts.subtotal,1000); assert.equal(o.amounts.shipping,0); assert.equal(o.amounts.total,null);
  assert.equal(ExportSchema.safeParse({format:'shopping-history', version:2, exportedAt:new Date().toISOString(), period:{from:'2026-01-01',to:'2026-01-03'}, sites:['rakuten'],status:'done',orders:[o]}).success,true);
  assert.equal(ExportSchema.safeParse({format:'shopping-history',version:2,orders:[{...o,items:[{...o.items[0],quantity:'2'}]}]}).success,false);
});

test('Rakuten retrieves order number from list for external detail links', () => {
  const d = doc('<div>注文日：2022/02/12(土) 注文番号：999999-20220212-0000000001 <a aria-label="注文詳細" href="https://biccamera.rakuten.co.jp/mypage/detail/999999-20220212-0000000001">注文詳細</a></div>', 'https://order.my.rakuten.co.jp/purchase-history/order-list?page=8');
  const result = list(d, 'rakuten');
  assert.equal(result[0]?.id, '999999-20220212-0000000001');
  assert.equal(result[0]?.date, '2022-02-12');
  assert.equal(result[0]?.href.startsWith('https://biccamera.rakuten.co.jp/'), true);
});

test('out-of-range external orders do not stop collection; in-range unsupported orders report a useful error', async () => {
  const { selectTasks } = await import('../lib/selection');
  const old = { id:'', date:'2022-02-12', href:'https://biccamera.rakuten.co.jp/mypage/detail/test' };
  const recent = { id:'recent', date:'2026-11-01', href:'https://order.my.rakuten.co.jp/purchase-history/?order_number=recent' };
  assert.deepEqual(selectTasks([old,recent], 'rakuten','2026-10-25','2026-12-06',[]),[recent]);
  assert.deepEqual(selectTasks([old], 'rakuten','2026-10-25','2026-12-06',[]),[]);
  assert.equal(selectTasks([{...old,id:'test',date:'2026-11-01'}], 'rakuten','2026-10-25','2026-12-06',[]).length,1);
  assert.throws(() => selectTasks([{...recent,id:''}], 'rakuten','2026-10-25','2026-12-06',[]),/注文番号/);
});

test('Rakuten Books detail has its own product and payment layout', () => {
  const d = doc(`<title>楽天ブックス：注文配送状況の確認</title><body>注文・配送状況の確認 注文番号: book-123
  <div class="item-detail"><h2 class="item-detail__title"><a href="https://item.rakuten.co.jp/book/123">本の名前</a></h2><div>個数:<span class="item-detail__order-num">2</span></div><div>単価:<span class="item-detail__price-num">1,200円</span></div></div>
  <div class="receipt-table__row"><span>商品合計金額</span><span class="price">2,400円</span></div><div class="receipt-table__row"><span>送料</span><span class="price">0円</span></div><div class="receipt-table__row"><span>総合計</span><span class="price">2,400円</span></div></body>`, 'https://books.rakuten.co.jp/mypage/delivery/status?order_number=book-123');
  const o = detail(d,'rakuten','book-123','2024-09-06'); assert.equal(o.items[0]?.name,'本の名前'); assert.equal(o.items[0]?.unitPrice,1200); assert.equal(o.items[0]?.quantity,2); assert.equal(o.amounts.total,2400); assert.equal(o.shop.name,'楽天ブックス');
});

test('Rakuten Bic extracts products and totals without saving the login token', () => {
  const d = doc(`<title>楽天ビック｜購入履歴詳細</title><body>注文詳細 注文番号：order-123<div class="p-orderInfo__table"><table><tr><th>小計(税込)</th><td>6,280円</td></tr><tr><th>送料(税込)</th><td>0円</td></tr><tr><th>お支払合計(税込)</th><td>6,280円</td></tr></table></div><div class="p-orderDelivery__productItem"><h4 class="p-orderDelivery__productTitle"><a href="https://biccamera.rakuten.co.jp/item/a">商品 A</a></h4><table><tr><th>単価(税込)</th><td>6,280円</td></tr><tr><th>数量</th><td>1</td></tr></table></div></body>`, 'https://biccamera.rakuten.co.jp/mypage/detail/order-123?code=private-token');
  const o = detail(d,'rakuten','order-123','2022-02-12'); assert.equal(o.items[0]?.name,'商品 A'); assert.equal(o.items[0]?.unitPrice,6280); assert.equal(o.items[0]?.quantity,1); assert.equal(o.amounts.total,6280); assert.equal(o.shop.name,'楽天ビック'); assert.equal(o.detailUrl,'https://biccamera.rakuten.co.jp/mypage/detail/order-123');
});
