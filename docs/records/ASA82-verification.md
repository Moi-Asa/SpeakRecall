# ASA-82 接続条件の検証

確認日: 2026-11-14 (JST)

追記: 調査後、本人の指示で保存専用OAuth/MCPを実装した。Supabase OAuth Serverを有効にする方式ではなく、既存ログインを使う同意画面とバックエンド独自の保存専用トークンを採用した。以下の「現行コード」「未実装」は調査時点の記録。現在の構成・テスト・未検証項目は [ASA82-setup.md](ASA82-setup.md) を参照。

## 2026-11-21 再確認

本人の指示でASA-72と並行して再開。Apple Developer承認はこのMCP連携の前提ではない。
OpenAI Platformの0.1.2は **In review / Not published**。画面の推定審査完了日は2026-11-28（確約ではない）。以前の「未提出」は過去時点の記録。

MCPタブは認証不成立で要対応だった。既存の専用審査アカウントだけを同じ保存専用権限・有効期間で再認証し、再スキャンは **No findings in the latest MCP scan** を実確認。通常ユーザーへ審査権限は付けず、一般公開・審査取消・再提出はしていない。

バックエンドMCP/ドメイン回帰テスト17件成功。最初はWindows制限環境のsocketpair生成で停止したが、同じテストをソケット利用可能環境で実行し1.73秒で成功。アプリ不具合ではなかった。
Freeの新規保存・承認操作数・複数環境再現と一般公開後の利用条件は引き続き未確認。過去の成功と今回の再認証を混同しない。トークン1時間・refreshなしという制約は維持。審査側の再スキャンが後日再度認証を要する可能性がある。

## 現在の結論

PlusはWebの新規1件保存・DB/一覧照合と、iPhoneのテキスト・Live音声による再送まで確認済み。Freeも本人がSafariのWeb画面で接続を追加し、iPhoneアプリのテキストで保存済み判定、その後音声からも利用できたと報告した。最初に追加項目が見つからなかったことをプラン制限と判断した結論は撤回する。

**無料iPhone向けに条件付きで進める。** Webで初回接続を作成し、アプリで利用する経路が本人の環境で成立した。Freeの新しいフレーズの初回保存、音声モードの種類・画面承認の有無・操作数、他の環境での再現、一般公開ディレクトリ経由の配布は未確認。公開審査には提出していない。

## 初期調査時点の結論（実装前）

**条件付きで進める。現在の構成では認証接続が成立しない。**

利用者のChatGPT PlusのWeb実画面で、追加 → カスタムMCPサーバーを追加 → OAuth接続フォームまで確認した。ただし作成・認可・ツール呼び出しは未実施。公式ヘルプの利用条件はBusiness/Enterprise/Eduと記載されており、Plusの実画面との差がある。フォームが開けたことから一般提供や保存成功を推定しない。

既存Supabaseの公開OAuth discoveryはHTTP 404、`error_code: feature_disabled`、`msg: OAuth server is disabled`。現在の直接接続を止める具体的な条件は、SpeakRecall側のOAuth認可サーバーが無効であること。通常のGoogleログインとは別の設定・同意フローが必要。

無料iPhone向けの一般提供は未実証。公開ディレクトリ経由の配布・審査と、自作MCPの開発用直接接続を分けて判断する。課金・プラン変更・OAuth有効化・クライアント登録・公開審査提出は行っていない。

## 環境別の結果

| プラン | 画面 | 利用形態 | 開発用直接接続 | 公開プラグイン |
|---|---|---|---|---|
| Plus | Web | テキスト | 本人ログイン後、OAuth接続フォーム表示を実確認。認可・保存は未実施 | SpeakRecallは未公開、未検証 |
| Plus | Web | Live音声 | 未検証。公式には利用可能なプラグインをLiveで使用可能。画面承認が必要な操作の音声承認は不可 | 未検証 |
| Plus | iPhone | テキスト | 本人は検証に協力可能。実機未検証 | 未検証 |
| Plus | iPhone | Live音声 | 実機未検証。声だけで保存できるとは扱わない | 未検証 |
| Free | Web | テキスト・Live音声 | 自作接続の追加・利用は未検証。現在の公式ヘルプで対象プランとして明記されていない | 無料提供条件・保存可否とも未実証 |
| Free | iPhone | テキスト・Live音声 | 実機未検証。Plusの結果を代用しない | 無料提供条件・保存可否とも未実証 |
| Business / Enterprise / Edu | Web | テキスト | 公式に対応と記載。管理者・所有者等の作成権限が必要。実アカウントで未検証 | ワークスペース公開と一般公開を区別 |

### 実装後の更新結果

| 環境 | 結果 | 証拠の範囲 |
|---|---|---|
| Plus Web・テキスト・開発接続 | OAuth作成・本人認可・1件保存に成功。再送はduplicate | エージェントが実画面、Phrases一覧、対象card_idのDBを照合 |
| Plus iPhone・テキスト | 同じ内容の再送でduplicate | 本人の実機操作による報告 |
| Plus iPhone・Live音声 | 声で同じ保存を依頼しduplicate | 本人の実機操作による報告。全環境での承認省略は保証しない |
| Free・Safari Web → iPhoneアプリ | Webで初回接続に成功。アプリのテキストで保存済み判定、音声でも利用成功 | 本人報告。Freeでの新規保存、音声モード・承認の有無・操作数は未確認 |
| 一般公開ディレクトリ | 未提出 | 個人用の開発接続に限る |

Plusに加えてFreeも本人の環境で接続・テキスト・音声利用を確認。無料向け提供を見送るという判断は撤回し、条件付きで進める。一般公開後の利用条件は未確認。今回の独立OAuth実装では、下記のSupabase OAuth Server無効を接続条件にする必要はなくなった。

## 再現可能な認証の証拠

認証情報を送らない公開GETのみ実行。両方とも同じ応答だった。

```text
GET https://qlocqavrsfcxbuqlyxwq.supabase.co/.well-known/oauth-authorization-server/auth/v1
GET https://qlocqavrsfcxbuqlyxwq.supabase.co/auth/v1/.well-known/oauth-authorization-server
HTTP 404
{"code":404,"error_code":"feature_disabled","msg":"OAuth server is disabled"}
```

ChatGPTの実画面には名前、説明、サーバーURL／トンネル、OAuth、OAuth詳細設定、リスク確認、プラグインとして作成のフォームが存在した。チェック・送信・権限付与はしていない。アカウント情報やチャット履歴を含む画面はリポジトリに保存しない。

## 既存コードとの関係

- `backend/app/cloud.py`: `SupabaseGateway.user` がBearerトークンをSupabaseで確認し、α版の利用権限を確認する。保存先をモデル指定のuser_idにする必要はない。
- `backend/app/main.py`: `/api/v1/cards` は本人JWT/RLSで保存する。現在の`source`はmanual/aiのみ。
- 現行フロントにはOAuth認可要求を表示し、許可・拒否する専用画面がない。Googleへのサインイン機能は認可サーバー実装の代わりにはならない。
- 既存manual保存のlegacy_id事前検索だけをMCPの同時再送対策として流用しない。導入時にはDBの一意制約・トランザクションで冪等性を保証する。

今回は接続条件の検証まで。MCPエンドポイント、DBマイグレーション、抽出・一括保存は追加していない。再送・認証切れ・他人への保存・不正入力の結合試験も**未実施**であり、合格扱いしない。

## 接続を進める場合の順序

1. Supabase OAuth 2.1を利用する設計を決める。認可同意画面と保存専用権限を先に用意し、既存の一般API・DBに広い権限が漏れないことを確認する。設定の有効化だけでは完成しない。
2. MCP protected resource metadata、OAuth discovery、PKCE、クライアント登録方式、resource/audience、スコープの実際の互換性を確認する。既存セッションを単純にChatGPTへ渡さない。
3. 本人が権限と接続先を確認して認可する。秘密鍵・永続トークンをチャットに貼らない。
4. `save_phrases`を最初は1件だけに制限。english/japanese必須、任意context/target_expression/reasonは長さ・種類を限定。source=ChatGPTと所有者はサーバー側で設定する。
5. DB確定後にだけsuccessを返す。冪等キー再送、同時送信、別ユーザー、期限切れ、通信切断、入力不正を検証する。結果はsuccess/duplicate/errorを構造化する。
6. テキストから実保存しWeb一覧を確認後、iPhoneのテキスト、Live中、Live終了後の同一チャットを別々に検証する。Freeは別の実アカウントで確認する。
7. 成立後だけ最大3件の候補提示・確認・保存を追加する。一般公開には別途パッケージ・本人確認・審査が必要。

## コスト

今回の検証ではAI生成・音声・教材生成APIを呼んでいない。最小保存にも再英訳・会話全文分析は不要。将来はChatGPT利用枠、SpeakRecallの教材生成API、サーバー／DB費を分けて計測する。Supabase公式ではOAuth server自体の別料金はなく、サインインユーザーはMAUに計上される。

## 公式資料

- [ChatGPTへの接続手順](https://developers.openai.com/plugins/deploy/connect-chatgpt)
- [認証仕様](https://developers.openai.com/plugins/build/auth)
- [自作MCPの利用条件](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Live音声とプラグイン・画面承認](https://help.openai.com/en/articles/20001274-chatgpt-voice)
- [プラグインのWeb・モバイル対応](https://learn.chatgpt.com/docs/plugins)
- [一般公開の提出・審査](https://developers.openai.com/plugins/deploy/submission)
- [Supabase OAuthの有効化・認可画面](https://supabase.com/docs/guides/auth/oauth-server/getting-started)

資料と実画面は提供時期・プラン・権限により差が出るため、次回実装時も再確認する。
