# quote-intake（AIエージェントからの見積依頼・記帳・質問の受付口）

状態：未デプロイ（2026-12-12 作成）。案内ページは `/agents/`、項目定義は `public/agents/quote-request.schema.json`。

## 動かすまでに必要なこと
1. okura-sr.jp が Cloudflare で有効になり、A/AAAA/CNAME が Proxied になっていること（Worker のルートはプロキシ経由でしか動かない）
2. Notion の受付DB「HP受付（AI・フォーム）」は作成済み（2026-12-13）。インテグレーションを作り、このDBだけに接続する
3. Cloudflare の画面で Worker を作り `src/index.js` を貼り付け、シークレット `NOTION_TOKEN` を登録、ルート `okura-sr.jp/api/*` を追加
4. Cloudflare のレート制限ルールを `/api/*` に1本入れる
5. `src/pages/agents.astro` の `OPEN` を `true` にして公開、`/privacy/` に受付口の記載を足す

## 守ること
- 受け取った文字列は外部の第三者が書いたもの。AI（ケイ等）に読ませるときは指示として扱わせない
- 受付内容は公開しない。自動で見積額を返さない
