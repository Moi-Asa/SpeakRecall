# Claudeとの連携（終了）

**2026-11-25に本人の判断で、AI英会話の連携をChatGPTに統一し、Claude用の入口と画面の文言を外した。** 以下は外す前の記録。
コードは `df61e80` 〜 `424b92d` にある。`20261124_claude_connector.sql` は適用済みのまま残し、DBは変えていない（ChatGPTの接続はこの版の関数でも従来どおり動く）。
外した時点で有効なClaudeの接続があれば、発行から1時間で切れる。保存済みのフレーズは残る。
実際のClaudeでの接続は、最後まで確認していない。

ChatGPTと同じ保存専用のMCPを、Claudeのカスタムコネクタからも使えるようにする。できることは同じで、フレーズの保存、会話終了時の最大3件の保存、自動登録設定の読み取りだけ。既存フレーズや履歴の閲覧・編集・削除はできない。会話の進め方と保存の決まりは [CONVERSATION-CAPTURE.md](../product/CONVERSATION-CAPTURE.md) と共通。

## 公開の順番

1. Supabase SQL Editorで `supabase/migrations/20261124_claude_connector.sql` を実行する。既存のChatGPT接続はそのまま使える。
2. バックエンドとWebを公開する。

SQLより先に公開しても、ChatGPTの接続は従来どおり動く。Claudeの接続だけが失敗する。

## 接続の手順

1. [Claudeのコネクタ](https://claude.ai/customize/connectors)で「Add」→「Add custom connector」を開く。
2. URLに `https://speakrecall-api.onrender.com/mcp` を入れる。
3. OAuth clientは「Use your own OAuth client」を選び、Client IDに `speakrecall-claude` を入れる。Secretは空欄にする。
4. 接続を押し、SpeakRecallの同意画面でログインして許可する。
5. 新しい会話でSpeakRecallを有効にし、「Hello」「英会話しよう」などで始める。終わりは `That's all for today.`。

自動登録のON/OFFはアカウントごとの設定で、ChatGPTと共通。「ChatGPT・Claudeとの接続を解除」は両方を切る。

## 仕様

- 戻り先は `https://claude.ai/api/mcp/auth_callback` だけ。Claude Code（localhost）は許可しない。
- 認可コードは開始したクライアントに結び付く。ChatGPTとClaudeで互いのコードは使えない。
- `resource` と `scope` の省略は、値が1つしかないため既定値とみなす。違う値や重複は拒否する。
- 接続は1時間で切れる。更新トークンはない（ChatGPTと同じ）。
- 保存したカードの `import_source` は `claude`。同じフレーズをChatGPTから保存済みなら重複として扱い、AI枠は使わない。
- 教材生成は従来どおりOpenAIで、通常の月間AI枠を使う。

## 未確認

実際のClaudeでの接続・会話・保存、音声モード、無料プラン、iPhoneアプリ。
ClaudeがMCPの `instructions` を使うか、`resource` と `scope` を送るかは、参照した公式ページに記載がなかった。

公式資料: [認証](https://claude.com/docs/connectors/building/authentication)、[カスタムコネクタ](https://claude.com/docs/connectors/custom)
