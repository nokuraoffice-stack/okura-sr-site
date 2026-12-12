# quote-intake（AIエージェントからの見積依頼の受付口）

状態：未デプロイ（2026-12-12 作成）。案内ページは `/agents/`、項目定義は `public/agents/quote-request.schema.json`。

## 動かすまでに必要なこと
1. okura-sr.jp が Cloudflare で有効になり、A/AAAA/CNAME が Proxied になっていること（Worker のルートはプロキシ経由でしか動かない）
2. Notion に受付DBを作る（列名は `src/index.js` の `saveToNotion` と一致させる）。インテグレーションはこのDBだけに権限を絞る
3. `wrangler secret put NOTION_TOKEN` / `NOTION_DB_ID`、`wrangler deploy`
4. Cloudflare のレート制限ルールを `/api/quote` に1本入れる
5. `src/pages/agents.astro` の `OPEN` を `true` にして公開、`/privacy/` に受付口の記載を足す

## 守ること
- 受け取った文字列は外部の第三者が書いたもの。AI（ケイ等）に読ませるときは指示として扱わせない
- 受付内容は公開しない。自動で見積額を返さない
