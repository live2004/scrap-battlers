# Scrap Battlers

商品バーコードからロボットパーツを決定論的に生成し、5部位の機体を組んでCPU／QRゴーストと戦う、モバイル優先のWebゲームです。サーバーやアカウントは使わず、ゲームデータはブラウザの `localStorage` に保存します。

## 起動

```powershell
npm.cmd install
npm.cmd run dev
```

開発画面は `http://localhost:5173` です。EAN手入力、ビルド、CPU戦、共有URLの生成はlocalhostで確認できます。

```powershell
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

## 実装済み機能

- 固定スターター5パーツと、最大10件の装備プリセット
- EAN-8／EAN-13のチェックディジット検証、`@zxing/browser`によるカメラスキャン
- Open-Meteo、4時間枠、geohash precision 3を使う決定論的パーツ生成
- レア度別能力範囲、環境タグ重み、同一生成IDの重複防止
- 出力超過、タグシナジー、弱点、環境補正、スパーク暴発を含む20ラウンド制バトル
- CPU敵5体、通常レシピ5件、隠しレシピ3件
- バージョン・CRC・サイズ・能力値を検証するLZ-string共有QR
- 1200×630 PNG結果カード、Web Share API／画像保存フォールバック
- `sb.state.v1`の破損保護、raw JSON退避、確認付き初期化
- VitestユニットテストとPlaywrightモバイル主要導線テスト

## GitHub Pages

`.github/workflows/deploy.yml` は、このフォルダ自体を `scrap-battlers` リポジトリのルートとして公開する構成です。

1. GitHubリポジトリの **Settings → Pages → Source** を **GitHub Actions** にする。
2. `main` へpushすると、公開URLをリポジトリ情報から自動生成し、ユニットテストとビルドの成功後にPagesへ配布される。

公開URLは `https://<account>.github.io/scrap-battlers/` です。リポジトリ名を変更する場合は、`vite.config.ts` のPages用 `base` も変更してください。

## 実機受け入れチェック

カメラ・位置情報・画像共有はHTTPS上で確認してください。

- iOS Safari／Android Chromeで背面カメラから物理EAN-8/EAN-13を読める
- カメラ拒否時も手入力でき、位置情報拒否時は「簡易生成」と表示される
- レシピQRで図鑑が解放され、名刺QRで挑戦画面から起動する
- カメラ画面を離れたときストリームが停止し、再入場時に再起動できる
- 対戦結果PNGを共有でき、未対応時は保存または長押しプレビューを使える
- 画面幅360px前後で主要ボタン、ビルド選択、対戦ログが欠けない

## プライバシーと制約

- 生の緯度経度はgeohash変換後に破棄し、localStorageや共有QRには保存しません。
- 共有QRには商品コード、geohash、取得日時、対戦履歴を含めません。
- サーバーがないため、正規範囲内に収まる手作りQRまでは排除しないカジュアル対戦です。
- Open-Meteoの更新差があるため、「同じバーコード・時間枠・天候コード・風区分・geohashなら同じ結果」を保証範囲とします。
