# ASA-47 GitHubへの安全なアップロード

## 今回の確認

- 作業フォルダと上位に.gitはありませんでした。Gitコマンド/GitHub Desktop内のGitも検出できませんでした。このフォルダのローカル履歴は存在しません。
- GitHubのPrivateリポジトリ「SpeakRecall」はユーザー側で作成済みです。URL/アカウント接続がないため、こちらからリポジトリ・公開範囲・リモート履歴は確認していません。
- 実際の.env/.env.localは変更・削除していません。アップロード用コピーには入れません。
- .gitignoreの除外を強化し、backend/frontendの.env.exampleは変数名と空欄だけにしました。任意設定の名前はコメントにしています。実際の設定値は各端末やRender側で入力します。
- APIキー、Supabase Secret/service_role JWT、GitHubトークン、Google Client Secret、秘密鍵、ローカルに設定済みの秘密値を、アップロード対象から検査します。検出時は値を出さず停止します。検出ルールですべての種類の秘密を保証するものではありません。
- アプリのソース・依存関係・機能は変更していません。GitHubへのpush、リポジトリの作成/可視性変更、Git履歴の削除/書き換えもしていません。

## アップロード用コピーを作る

PowerShellで実行します。Pythonが必要です。Gitはなくても、このフォルダに.gitがなければコピーを作れます。

```powershell
cd C:\Users\asahi\speakrecall
python scripts/prepare_github.py
```

`findings: []`、`real_env_unchanged: true`なら、`upload_copy`に表示されたフォルダを使います。新しいコピーを`github-upload/日時/SpeakRecall`に作成するため、以前のコピーを削除しません。アプリの実データや画像の検証スクリーンショットも含めません。src/publicのソース画像は含めます。

コピー先に含めるもの：ソース、package-lock.json、Python依存定義、テスト、設定ファイル、SQL、手順書、空の.env.example。

除外するもの：実際の.env類、仮想環境、node_modules、dist、キャッシュ、ログ、DBファイル、秘密鍵、認証設定ファイル、エクスポート・バックアップ、検証スクリーンショット。

Gitが存在しリポジトリ内で実行した場合は、追跡済みファイルと全refから到達できる履歴blobもローカル検査します。秘密情報や.envの履歴があればコピー作成を停止します。Gitのreflog・リモート上の未取得ref・Git LFS実体・隠されたプラットフォーム履歴まで保証するものではありません。

## 初心者向け：作成済みPrivateリポジトリへ入れる

1. [GitHub Desktop](https://desktop.github.com/)をインストールして、自分のGitHubアカウントでログインします。
2. GitHub上のSpeakRecallを開き、リポジトリ名の近くにPrivateまたは鍵マークがあることを確認します。Publicへ変更しません。
3. GitHub Desktopの **File → Clone repository** で、自分の **SpeakRecall** を選びます。候補に出ない場合はURLタブにGitHubのリポジトリURLを入力します。
4. 保存先は現在の作業フォルダとは別の場所、例えば `C:\Users\asahi\Documents\GitHub\SpeakRecall` にしてCloneします。すでに作ったリポジトリなので、新しいリポジトリをPublishし直す必要はありません。[公式のClone手順](https://docs.github.com/en/desktop/adding-and-cloning-repositories/cloning-and-forking-repositories-from-github-desktop)
5. エクスプローラーで`upload_copy`のSpeakRecallフォルダを開き、**中身**をClone先へコピーします。SpeakRecallフォルダ自体を二重に入れないでください。Clone先にある.gitはそのまま残します。既存の同名ファイルがある場合は内容を確認してから置き換えます。
6. Clone先で次を実行して、GitHubから取得した履歴も含めて再検査します。GitHub Desktopに同梱されたGitも検出できます。

```powershell
cd C:\Users\asahi\Documents\GitHub\SpeakRecall
python scripts/prepare_github.py
```

7. `findings: []`、Gitのstatusが`inspected`になったことを確認します。停止や検出があればpushせず、ルール名とファイル名だけを確認します。秘密の値をチャットやログに貼りません。
8. GitHub DesktopのChangesで、**.env / .env.local / node_modules / .venv / dist / ログがないこと**を確認します。.env.exampleは空の設定例なので含めます。検証用スクリーンショットも含めません。
9. Summaryに`Prepare SpeakRecall for private alpha`などを入力し、**Commit to main**を押します。既存ブランチ名がmain以外ならその名前です。
10. **Push origin**を押します。既存Privateリポジトリへのpushは可視性を変えません。アカウントや対象リポジトリが違う場合は進めないでください。
11. GitHubで再読み込みし、Privateのままで、直下に`frontend`、`backend`、`supabase`、`render.yaml`があることを確認します。これでRenderのBlueprintから接続できます。

実際の作業フォルダ全体をGitHubのWebアップロード画面へドラッグしないでください。Webアップロードでは.gitignoreに任せず選択したファイル自体を送ってしまう可能性があるため、必ず検査済みコピーを使います。

## 検出された場合

- 現在の未追跡ファイルだけなら、該当する秘密を.envへ戻し、ソースから取り除いて再検査します。
- すでに.envが追跡されている場合は、.gitignoreだけでは外れません。.envを削除せず追跡だけ外す作業が必要です。対象を確認せず一括削除しないでください。
- Git履歴に秘密がある場合はアップロードを停止します。先に該当キーを失効・再発行し、履歴の処理方針を確認します。勝手な履歴書き換えやforce pushは行いません。
- GitHub側に以前の秘密が残っている可能性がある場合は、Privateでも漏えい対処が必要です。再発行後に適切な履歴除去・キャッシュ対応を検討します。

## 確認の限界

今回の検査はローカルの現在ファイルに対して行っています。GitHub側のPrivate設定・コミット履歴は、Cloneして再検査するまで未確認です。今回の準備だけを根拠に、未検査の別フォルダや既存GitHub履歴まで安全と判断しないでください。
