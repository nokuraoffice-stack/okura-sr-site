# estimate（概算見積の窓口）

| 窓口 | 用途 | 生成AI |
|---|---|---|
| `GET /api/estimate` | AIエージェント向け。引数から目安を計算して返す | 使わない |
| `POST /api/estimate-chat` | `/estimate/` の見積ボット用。発言から条件だけを読み取る | 設定したときだけ使う |

状態：未デプロイ（2026-12-28 作成）。計算は `src/lib/estimate.ts`、料金は `src/data/pricing.ts`。

## デプロイ（本人の了承後）

稼働中の受付口 `okura-sr-site`（ルート `okura-sr.jp/api/*`）は変えません。より具体的なルート `okura-sr.jp/api/estimate*` を別のWorkerとして足します。

方法A：Cloudflareの画面でGitHubとつなぐ（料金を直して `main` に入れると、窓口も自動で更新される）
1. Workers & Pages で、このリポジトリを読み込んでWorkerを作る。名前は `okura-sr-estimate`
2. ルートディレクトリはリポジトリの一番上のまま。ビルドコマンドは空
3. デプロイコマンド：`npx wrangler@4 deploy -c worker/estimate/wrangler.toml`
4. 本番ブランチは、マージ前なので `claude/estimate-bot` を選ぶ。マージしたら `main` に変える

方法B：PCから、リポジトリの一番上（マージ前は `claude/estimate-bot` ブランチ）で同じコマンドを実行する。料金を直すたびに実行し直す

順番は、Workerのデプロイ → `/api/estimate` の確認 → プルリクエストのマージ。先にマージしてもボットは簡易モードで動きますが、AI向けの窓口は404になります。

## AIをつなぐ（法務の確認と本人の了承後）

1. `npx wrangler@4 secret put ANTHROPIC_API_KEY -c worker/estimate/wrangler.toml`、またはCloudflareの画面のシークレットに、本人が直接入れる
2. `wrangler.toml` の `AI_ENABLED` を `"true"` にしてデプロイする
3. 止めるときは `"false"` に戻す。簡易モードで動き続ける

## 守ること

- AIには条件（人数、依頼内容）だけを返させる。AIの書いた文や金額は、画面に出さない
- 発言はログに残さない。残すのは回数とトークン数だけ
- 番号と思われる発言（区切りを含めて10桁以上）は、画面とWorkerの両方で破棄する
- 上限（`wrangler.toml` の `CHAT_PER_*`）に達したとき、AIのエラー、鍵がないときは簡易モードに切り替わる
