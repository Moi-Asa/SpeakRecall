# ASA-48 GitHubアップロード前の再確認

2026-11-03（日本時間）に確認しました。GitHubへのpush、アプリコードの変更、実際の.envの変更・削除、既存Git履歴の変更はしていません。

## 判定

**現在のアップロード候補に、検査対象の秘密情報は見つかっていません。Privateリポジトリへの準備を進められます。ただしGitHub側の履歴・可視性は未確認なので、push前にClone先で再検査してください。**

| 確認項目 | 結果 |
|---|---|
| .gitignore | 元ファイルを隔離した確認用リポジトリへコピーし、実際のGit check-ignoreで19項目すべて成功 |
| .env類 | frontend/.env、frontend/.env.local、backend/.env、ルート.env.local/.env.productionを除外することを実測。現在存在するbackend/.envとfrontend/.env.localは検査前後のハッシュ一致 |
| ソースの秘密情報 | アップロード候補109ファイルをローカルの実秘密値とパターンで検査し、検出なし。値自体は表示していない |
| 仮想環境・生成物 | node_modules、.venv、venv、dist、ログ、秘密鍵、検証用スクリーンショットの除外を実測 |
| 必須ファイル | 両.env.example、frontend/src/App.tsx、package-lock.json、Python依存定義、render.yaml、SQLが除外されないことを実測 |
| .env.example | backend/frontendとも有効な代入行は変数名と空欄だけ。設定値なし |
| ローカルGit履歴 | 作業フォルダとその上位はGitリポジトリではなく、ここにローカルコミット履歴はない。Git本体は今回は利用可能 |
| GitHub側 | 接続先URLと認証済みリポジトリを取得していないため、Private設定・コミット履歴は未確認。標準的なローカルClone先3箇所にも該当.gitは見つからなかった |

実測は`github-upload/asa48-ignore-…`の隔離フォルダで行いました。そこに作った.gitは確認用であり、元のプロジェクトを初期化したものではありません。既存の.envや認証情報をコピーしていません。

秘密検出はOpenAIキー・Supabase Secret/service_role JWT・GitHubトークン・Google Client Secret・秘密鍵・認証情報入りURL・ローカル設定済み秘密値が対象です。検出方式に含まれない独自の認証形式、Git LFS、リモート上の未取得履歴などまで安全を保証するものではありません。

## 次の操作

1. GitHub Desktopで、作成済みのPrivate「SpeakRecall」を別フォルダへCloneします。
2. ASA-47で作成した検査済みアップロード用コピーの中身をClone先へ入れます。元の作業フォルダ全体はコピーしません。.envを手動アップロードしないでください。
3. Clone先で`python scripts/prepare_github.py`を実行します。GitHub Desktop同梱のGitも検出できます。
4. Gitのstatusがinspected、findingsが空であることを確認します。検出された場合はpushを中止し、該当キーの失効・再発行と履歴の対処を検討します。秘密値は共有しません。自動で履歴を書き換えることはありません。
5. GitHub DesktopのChangesに.env・ログ・node_modules・仮想環境・distがないことと、GitHub上のPrivate表示を確認した後、Commit → Push originを行います。

詳細な画面操作は[GITHUB_UPLOAD.md](../release/GITHUB_UPLOAD.md)に記載しています。元のプロジェクトのコードを更新した場合は、`python scripts/prepare_github.py`で新しいアップロード用コピーを作ってから使用してください。

## テスト

- 秘密検出・アップロード対象選択・既存Gitが検査不能な場合の停止・環境変数例のテスト：5件成功。
- 実Gitによる除外/保持チェック：19項目成功。
- アプリの動作変更がないため、アプリ全体のビルド・テストの再実行は行っていません。
