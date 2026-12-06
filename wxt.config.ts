import { defineConfig } from 'wxt';
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'お買いもの記録',
    description: '楽天市場とYahoo!ショッピングの購入履歴をJSONに保存します。',
    browser_specific_settings: { gecko: { id: 'shopping-history-archive@example.org', data_collection_permissions: { required: ['none'] } } },
    permissions: ['storage', 'tabs', 'unlimitedStorage'],
    host_permissions: ['https://order.my.rakuten.co.jp/*', 'https://books.rakuten.co.jp/*', 'https://biccamera.rakuten.co.jp/*', 'https://odhistory.shopping.yahoo.co.jp/*'],
  },
});
