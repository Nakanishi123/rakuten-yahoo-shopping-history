# JSON 形式 v2

正規の定義は [`lib/schema.ts`](../lib/schema.ts) の `ExportSchema` です。取得時の各注文と JSON の出力時に Zod で検証します。日付の期間は両端を含み、金額は円単位の整数です。`null` は読み取れなかった・その項目がないことを表し、0 と区別します。出力は個人情報を含むため共有時に注意してください。

```json
{
  "format": "shopping-history",
  "version": 2,
  "exportedAt": "2026-12-06T03:00:00.000Z",
  "period": { "from": "2026-01-01", "to": "2026-12-31" },
  "sites": ["rakuten", "yahoo"],
  "status": "done",
  "issues": [],
  "orders": [
    {
      "site": "yahoo",
      "id": "example-12345",
      "date": "2026-05-01",
      "orderedAt": "2026年5月1日 12:30",
      "detailUrl": "https://odhistory.shopping.yahoo.co.jp/order-history/details",
      "shop": { "name": "サンプルストア", "url": "https://store.shopping.yahoo.co.jp/example/" },
      "status": "配達完了",
      "items": [{
        "name": "サンプル商品", "url": "https://store.shopping.yahoo.co.jp/example/item.html",
        "imageUrl": null, "unitPrice": 1200, "quantity": 2,
        "options": "カラー: ブラック", "rawText": "サンプル商品 1,200円 ×2"
      }],
      "amounts": {
        "currency": "JPY", "subtotal": 2400, "shipping": 300, "fees": 0,
        "discount": -200, "pointsUsed": 100, "total": 2400,
        "breakdown": [{ "label": "商品合計", "value": "2,400円" }]
      },
      "payment": { "method": "サンプル決済", "details": [] },
      "shipping": { "method": "宅配便", "recipient": null, "tracking": null },
      "details": [{ "label": "注文日時", "value": "2026年5月1日 12:30" }],
      "rawText": "注文詳細画面のテキスト…",
      "warnings": []
    }
  ]
}
```

`unitPrice` はサイトに表示された商品単価、`quantity` は個数です。`discount` は表示されている符号を保持します。`pointsUsed` は円ではなくポイント数で、サイトの表示に従います。`total` はサイトに表示されている支払い金額であり、商品合計とは限りません。`amounts.breakdown` と `details` はサイト固有の名称と表示値を保持します。`rawText` は注文詳細画面に表示されたテキストを保持します。`warnings` は商品を構造化できないなどの注意事項です。

読み取れる項目はサイトの画面や注文の種類に依存します。すべての項目を必ず構造化できる保証はありません。取得済みの v1 は v1 のまま保存でき、v2 を得るには新たに取得してください。

`issues` は、画面に対応しておらず詳細を取得できなかった注文のサイト・注文番号・注文日・詳細 URL・理由の一覧です。空でない場合、取得は完了扱いにせず要確認として表示します。
