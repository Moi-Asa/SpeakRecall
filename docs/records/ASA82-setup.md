# ASA-82: 保存専用MCPの接続手順

会話終了時の0～3件の自動抽出・登録については [CONVERSATION-CAPTURE.md](../product/CONVERSATION-CAPTURE.md) を参照。

## 実装と制限

既存のSupabaseログインで本人を確認するが、Supabase OAuth Serverは有効にしない。バックエンドが保存専用の不透明なOAuthトークンを発行する。ChatGPTにはSupabase JWT・サービス鍵を渡さない。

- 対応: OAuth authorization code + PKCE S256、固定の公開クライアント、issuer/resource照合。
- スコープ: `phrases:write`のみ。MCPトークンは通常のカードAPIやSupabase DBでは使えない。
- トークン1時間、認可要求10分、認可コード90秒。コードは一度だけ使用可。試作版はrefresh tokenなし、期限後は再接続。
- `save_phrases`で1件ずつ、本人あたり直近24時間で100件まで。会話全文・音声の受け渡しやAI生成はしない。
- 同じ英語（空白・大文字小文字を正規化）と日本語は同じ保存済みカードを返す。contextだけが違う再送も重複させない。削除済みカードは勝手に復元しない。
- DB上のカード種別は既存の`manual`。取り込み元はサーバーが`import_source=chatgpt`を設定し、target_expression/reasonはimport_metadataに保存する。
- トークンはハッシュのみDBへ保存。MCP OAuth用テーブル・RPCはservice_role専用。利用者は接続同意画面で実際のアカウントを確認し、自分で許可・拒否できる。
- 接続解除はアカウント情報の「ChatGPTとの接続を解除」。自分の全MCPトークンと承認済みコードを無効化する。ChatGPTの接続削除とは別にサーバー側でも解除する。
- Streamable HTTPのJSON応答を実装。任意のSSEストリーム、動的クライアント登録、OIDC、一般公開パッケージには未対応。

## 公開環境の準備

1. `supabase/migrations/20261114_asa82.sql` をSQL Editorで実行する。再実行可能。利用者は2026-11-14に適用済みと回答し、存在しないトークンでowner RPCが空オブジェクトを返すことを実環境で確認した。
2. ソースを公開環境へデプロイする。
3. Render APIの環境変数:
   - `MCP_ENABLED=true` (既定false。接続公開の確認後に有効化)
   - `MCP_PUBLIC_URL=https://speakrecall-api.onrender.com`
   - `MCP_FRONTEND_URL=https://speakrecall.onrender.com`
4. Renderフロントの環境変数 `VITE_MCP_ENABLED=true` を設定して再ビルドする（解除ボタンの表示用）。既存のVITE_API_BASE_URLはAPIのオリジンを指定する。

MCP_PUBLIC_URLとMCP_FRONTEND_URLは末尾のパスやクエリのないHTTPSオリジンにする。既存のSUPABASE_*の設定は変更しない。SupabaseのOAuth Server設定は不要。

## ChatGPT Plus Webでの開発接続

Plusの実アカウントで追加フォームが開けることは確認済み。ただし公式ヘルプの対象プラン記載との差があり、一般提供を保証しない。

1. ChatGPT → プラグイン → 追加 → カスタムMCPサーバーを追加。
2. 名前SpeakRecall、サーバーURL `https://speakrecall-api.onrender.com/mcp`、認証OAuth。
3. OAuth詳細設定で**既定のクライアント／手動指定**を選び、公開クライアントID `speakrecall-chatgpt`、token endpoint auth method `none`、スコープ `phrases:write` を指定する。クライアントシークレットは不要。DCR/CIMDを選ばない。
4. 必要なら認可URL `https://speakrecall-api.onrender.com/oauth/authorize`、トークンURL `https://speakrecall-api.onrender.com/oauth/token` を指定する。メタデータではissuer識別対応とPKCE S256を公開する。
5. リダイレクトURIは `https://chatgpt.com/connector_platform_oauth_redirect` のみ許可する。別のURIが画面に出た場合、サーバーの検証を外さず設定・提供条件を再確認する。
6. 本人がリスク表示・権限を確認し、作成・認可する。同意画面で保存先アカウントを確認する。自動承認・画面承認の迂回はしない。
7. 新規テキストチャットでSpeakRecallを選び、「`I ended up not going.` / `結局行かなかった。` をSpeakRecallに保存して」と明示依頼する。
8. ツールの`status=saved`とWebのPhrases一覧で内容を確認する。同じ依頼の再送は`duplicate`になることを確認する。

フォームの選択肢が異なり、固定公開クライアントを指定できなければ、その画面が新しい阻害条件。匿名接続やSupabase鍵の貼り付けで回避しない。

## 検証結果と残作業

- バックエンド全体367件、Web/DB全体351件成功。Web build/lint成功。
- 新規DBテストは実Postgres互換のPGliteで既存マイグレーションと追加SQLを適用。PKCE/resource不一致、コード再利用、同意拒否/期限切れ、トークン失効・解除、所有者分離、不正入力、重複排除、24時間上限、公開ロールのアクセス拒否、SQL再適用を確認。
- HTTPテストはDBとSupabase Authをモック。公開ChatGPT経由での保存成功の代わりにはしない。複数Renderインスタンスを使う実並行負荷試験は未実施。
- 実ブラウザで日英の同意画面と不正な要求の許可不可を確認。言語切替時のエラー文も翻訳へ追従するよう修正。
- Plus Webで本人が共有条件と保存権限を許可し、実認可 → テキスト依頼 → 1件保存 → Phrases一覧を照合済み。同じ内容の再送は`duplicate`で、一覧の完全一致は1件のまま。
- 実保存ID `ba3e26b6-921e-4a15-9495-929dd553385f` を指定した読み取りでも英語・日本語・import_source=chatgptを照合済み。既存の句点なしの類似カードは変更していない。
- Render API `MCP_ENABLED=true`、フロント`VITE_MCP_ENABLED=true`を本人の実行直前の許可を得て設定し、再デプロイ済み。公開メタデータ200、匿名MCP401と認証challengeを確認済み。
- 1件の実保存成立後、候補を最大3件に絞り、提示・確認後だけ1件ずつ保存するルールをMCP初期化instructionsへ追加した。抽出専用AIやバッチ保存APIは追加していない。この候補選定ルールの実会話評価は未実施。
- Plus iPhoneの同一チャットからテキストで再送し`duplicate`、続けてLive音声で同じ保存を依頼し`duplicate`が返ったと本人が報告。iPhoneの実機画面・音声はエージェントでは直接観察していない。Liveの報告では途中の画面承認は申告されていないが、すべての書き込みで画面承認を省略できる保証はしない。
- Freeも本人がSafariのWeb画面で接続を作成し、iPhoneアプリのテキストで保存済み判定、音声からも利用できたと報告。追加項目の見落としをプラン制限と判断した結論は撤回。無料iPhone向けに条件付きで進める。Freeの新規保存、音声モード・承認の有無・操作数、他の環境・一般公開経由の利用条件は未確認。審査には未提出。

公式資料: [認証](https://developers.openai.com/plugins/build/auth)、[接続](https://developers.openai.com/plugins/deploy/connect-chatgpt)、[Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)。
