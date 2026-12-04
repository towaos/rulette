# ルーレット（テストモード）

ブラウザで遊べるヨーロピアン・ルーレット。チップは換金・景品交換できません。

## 動かし方

```
npm install
npm run dev    # http://localhost:3000
npm test       # ユニットテスト
```

チップ購入を試すには、`.env.local` に `STRIPE_SECRET_KEY`（テスト環境の `sk_test_...`）を設定する。手順は [docs/05_test_plan.md](docs/05_test_plan.md)。

設計書は [docs/](docs/) を参照。
