楽天市場と Yahoo!ショッピングの購入履歴を、注文詳細を含めて JSON に保存するブラウザー拡張です。

- **Chrome**: `-chrome.zip` を展開し、`chrome://extensions` のデベロッパーモードから「パッケージ化されてない拡張機能を読み込む」で展開先を選びます。
- **Firefox**: 署名済みの `-firefox.xpi` をダウンロードし、`about:addons` の歯車メニューから「ファイルからアドオンをインストール」を選んで追加してください。通常版 Firefox で再起動後も利用できます。更新時も新しい XPI を同じ手順でインストールしてください。
- `SHA256SUMS.txt` はダウンロードした ZIP と XPI の整合性確認用です。

注文内容には住所などの個人情報が含まれる場合があります。取得した JSON の取り扱いにはご注意ください。使い方の詳細は [README](https://github.com/Nakanishi123/rakuten-yahoo-shopping-history#readme) を参照してください。
