# 技術構成

## 1. 使用技術

- Next.js（App Router）+ TypeScript + Tailwind CSS
- Vitest
- Node.js 22 以上（Vitest の要件）
- Stripe Node SDK（`stripe`、サーバー側のみ）
- Vercel にデプロイする想定

決済画面は Stripe がホストする Checkout にリダイレクトするため、Stripe.js と公開可能キーは使わない。

## 2. ディレクトリ構成

```
rulette/
├─ docs/
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx
│  │  ├─ page.tsx
│  │  ├─ globals.css
│  │  └─ api/checkout/
│  │     ├─ route.ts            # POST: Checkout Session 作成       (フェーズ3)
│  │     └─ verify/route.ts     # GET : 支払い確認                  (フェーズ3)
│  ├─ components/
│  │  ├─ Game.tsx  Wheel.tsx  Table.tsx  Chip.tsx
│  │  ├─ ChipSelector.tsx  Controls.tsx  History.tsx
│  │  ├─ PurchaseModal.tsx  Notice.tsx                              (フェーズ3)
│  │  └─ usePurchaseReturn.ts   # 決済画面から戻ったときの処理       (フェーズ3)
│  └─ lib/
│     ├─ roulette/              # React に依存しない純粋なロジック
│     │  ├─ constants.ts        # ホイール順・色・配当
│     │  ├─ bets.ts             # 157通りの賭けの定義
│     │  ├─ payout.ts           # 当たり判定・払い戻し
│     │  ├─ random.ts           # 抽選
│     │  ├─ table.ts            # ベットの追加・取り消し・上限チェック
│     │  ├─ wheelAngle.ts       # 当選番号 → 停止角度
│     │  └─ layout.ts           # テーブル上の各賭けの位置
│     ├─ storage.ts             # 保存データの型・検証・スピン確定（純粋関数）
│     ├─ store.ts               # localStorage の読み書きと React からの購読
│     ├─ purchase.ts            # 支払い確認の呼び出しと付与         (フェーズ3)
│     └─ stripe/                                                    (フェーズ3)
│        ├─ packs.ts            # 商品定義（枚数・金額）
│        ├─ server.ts           # Stripe クライアント（テストキー確認）
│        └─ verify.ts           # セッションの検証ロジック
├─ tests/
├─ .env.local                   # STRIPE_SECRET_KEY（Git 管理外）
└─ .gitignore
```

## 3. データの持ち方（localStorage）

キー `roulette:v1` に1つの JSON を保存する。

```ts
type SaveData = {
  version: 1;
  balance: number;                 // 0以上の整数
  history: number[];               // 新しい順、最大20件
  lastBets: Record<BetId, number>; // リベット用（BetId → 賭け金）
  grantedSessionIds: string[];     // 付与済みの Checkout Session ID
  pendingSessionIds: string[];     // 確認待ちの Checkout Session ID
};
```

- データがないときだけ、残高1,000で初期化する（残高0は保存データがあるので再配布しない）。
- データが壊れている場合は初期状態に戻す。
- 残高と付与済み ID は**同じ1回の書き込み**で更新する（片方だけ反映される状態を作らない）。
- 更新は必ず「最新を読み直す → 変更 → 書く」。対応ブラウザでは `navigator.locks` で排他し、複数タブの同時更新を防ぐ。他タブの変更は `storage` イベントで画面に反映する。
- `grantedSessionIds` は削除しない（消すと再付与できてしまうため）。
- 未確定のベット（テーブル上のチップ）は保存しない。

### スピンの確定タイミング

「スピン」を押した時点で抽選し、残高・履歴・前回の賭けを**アニメーション開始前に保存**する。
途中で再読み込みしても、結果の取り消しや引き直しはできない。画面の表示は停止後に更新する。

## 4. API

金額と枚数はサーバーの商品定義だけを信用し、ブラウザからは商品IDだけを受け取る。

### POST `/api/checkout`

```
Request : { "packId": "chips_1000" | "chips_5500" | "chips_12000" }
Response: 200 { "url": "https://checkout.stripe.com/..." }
          400 { "error": "invalid_pack" }
          403 { "error": "forbidden" }       # 別サイトからの呼び出し
          500 { "error": "stripe_error" | "not_configured" }
```

Session の内容：

```ts
{
  mode: "payment",
  allowed_payment_method_types: ["card"], // 後払い系を除き、戻った時点で支払い状態が確定するようにする
                                          // (payment_method_types は 2026-09-30 の API で廃止)
  line_items: [{
    quantity: 1,
    price_data: {
      currency: "jpy",
      unit_amount: 100,             // JPY は最小単位が1円
      product_data: { name: "チップ 1,000枚" },
    },
  }],
  metadata: { packId: "chips_1000", chips: "1000" },
  success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
  cancel_url:  `${origin}/?checkout=cancel`,
}
```

`origin` はリクエストの `Origin` ヘッダーを使い、`Host` と一致しない場合は拒否する。ヘッダーがなければリクエストの URL から組み立てる。
ローカル（LAN 経由を含む）と Vercel で設定を変えずに動き、遊んでいた画面と同じ保存データに戻れる。

### GET `/api/checkout/verify?session_id=cs_test_...`

```
Response: 200 { "paid": true,  "sessionId": "cs_test_...", "chips": 1000 }
          200 { "paid": false }
          400 { "error": "invalid_session" }
          500 { "error": "stripe_error" | "not_configured" }
```

チップを返す条件（すべて満たすこと）：

1. `session_id` が `cs_test_` で始まる
2. `livemode === false`
3. `mode === "payment"`
4. `payment_status === "paid"`
5. `metadata.packId` が商品定義にあり、`metadata.chips`・`amount_total`・`currency` が定義と一致する

条件5により、同じ Stripe アカウントで別の用途に作った Session ではチップが付かない。

### キーの扱い

- `STRIPE_SECRET_KEY` はサーバー側でのみ読む。`NEXT_PUBLIC_` は付けない。
- `sk_test_` で始まらないキーの場合は Stripe を呼ばずに `not_configured` を返す（本番キーの誤設定対策）。
- ローカルは `.env.local`、Vercel は環境変数の設定画面で登録する。

## 5. 決済の流れ

```mermaid
sequenceDiagram
    participant B as ブラウザ
    participant S as Next.js API
    participant T as Stripe（テスト）

    B->>S: POST /api/checkout { packId }
    S->>T: Checkout Session 作成
    T-->>S: session.url
    S-->>B: { url }
    B->>T: 決済画面へリダイレクト
    alt 支払い完了
        T-->>B: success_url（session_id 付き）
        B->>B: session_id を pending に保存し、URL から消す
        B->>S: GET /api/checkout/verify
        S->>T: Session 取得
        T-->>S: payment_status ほか
        S-->>B: { paid, chips }
        B->>B: 未付与なら残高に加算し、付与済みに記録
    else キャンセル
        T-->>B: cancel_url
        B->>B: キャンセルのメッセージを表示
    end
```

- 通信エラーなどで確認できなかった ID は pending に残し、次回の読み込み時に再確認する。
- `paid: false` や `invalid_session` が返った ID は pending から外す。

## 6. この方式の限界

学習・検証用の構成であり、**そのまま本番の課金には使えない**。

| 限界 | 内容 |
|---|---|
| 残高を改ざんできる | localStorage は開発者ツールで自由に書き換えられる |
| 同じ支払いで何度も受け取れる | 二重付与の記録がブラウザ側にしかない。保存データを消す、または別のブラウザで success_url を開くと、同じ `session_id` で再びチップが付く |
| 支払ったのに付与されないことがある | Webhook がないため、支払い後に戻る前にタブを閉じると付与されない（pending にも残らない） |
| 結果を操作できる | 抽選もブラウザ内で行うため、改造できる |
| データが消える | ブラウザのデータ削除、端末の変更、プライベートモードで残高が失われる |
| 初回配布を繰り返せる | 保存データを消すと1,000チップが再び配られる |
| API を誰でも呼べる | 認証や回数制限がないため、Checkout Session を大量に作られる可能性がある |

### 本番化する場合に必要なこと

- ログインと DB を導入し、残高と抽選をサーバー側で管理する
- Webhook（`checkout.session.completed`）で付与し、Session ID に一意制約を付ける
- 回数制限などの不正対策を入れる
- 有償のゲーム内通貨に関する法令（資金決済法、特定商取引法など）と、Stripe の利用が制限される業種の規定を、専門家や Stripe に確認する
