# ASA-69 検証記録

> 現在はSDK 58へ更新済み。以下のSDK 57の記載は初回作成時の記録で、最新結果は末尾。

## 実装済み
- mobile/へ独立したReact Native + Expo Router (TypeScript) 基盤を作成。Web版は維持。
- 初期接続確認画面、iOS/iPad設定、独自スキーム、アイコン、Windows用コマンド、EAS開発ビルド設定を準備。
- 公開Supabase設定と既存HTTPS APIを使うローカル.env.localを用意。サーバー秘密情報はコピーせず、Git/EASから実envを除外。
- 公開キー判定とAPI共通型をshared/へ抽出。ネイティブUI・認証・暗号化保存とWebのDOM/localStorageは分離。
- PKCE S256、コールバックの経路検証、重複交換防止とSDKのflow_id対応、SecureStoreのUnicode対応分割・更新時の切替・削除を実装。
- ユーザーJWTでFastAPIを読むAPIアダプター。取得中の所有者変更で結果を破棄。未ログインの保護データ取得は禁止。
- 現行SDKの標準セッション調整を採用、前面／背面で自動更新を制御。ログアウトはこの端末を対象。
- iOS 26+のLiquid Glassは2つの実行時チェックを通過した時のみ使用。その他はViewへフォールバック。
- 依存の既知問題を固定・互換処理し、最終npm auditは0件。

## 確認済み
- Windows Node 26.13.0 / npm 11.20.0。Expo 57.0.32、Router 57.0.30、React Native 0.86.3、React 19.2.3。
- Expo公式案内に従い、Expo Goの実機確認向けSDK 57を採用（最新SDK 58への移行期間）。
- モバイル型チェック、9テスト、Expo依存チェック、expo-doctor 21/21、iOS用JSバンドル生成成功。
- iOS JSはWindowsで--no-bytecodeにより生成。署名IPAやネイティブコンパイルの成功は意味しない。
- JS書き出しのサーバー秘密情報検査成功。アップロード候補の秘密情報検査も成功、実際の.envは不変。
- Web版のビルド・lint・296既存テスト成功。バックエンドの変更はなし。
- React Native Webの補助プレビューを390pxで目視確認。初期化時の空文字View警告を修正。ブラウザ確認は実機確認と区別して明記。
- 公開FastAPI /api/v1/healthがhealthy。LAN 192.168.1.3:8081でExpo manifestのhostUriを確認。
- Expo Go用サーバー起動済み、自動更新あり。QR: exports/asa69/expo-go-qr.png。
- 確認目的で新たなGoogleログイン・AI呼び出し・カード書込・履歴書込は実行していない。

## 本人の操作／実機確認待ち（ASA-69は完了扱いにしない）
- iPhone申告: iOS 27.0.1。Expoアカウント・Apple Developer Programは未登録。
- Expo Goでの起動と公開API接続: 本人の結果待ち。
- EASプロジェクト作成: Expoアカウント登録後。仮IDは入れずeas init手順を準備。
- Apple署名・開発ビルドの送信・インストール: 本人のDeveloper Program登録後。
- Supabaseの追加Redirect URL: mobile/README.mdに手順。既存Web設定を変更していない。
- iPhoneでの認証付きAPI取得、Googleコールバック、セッション復元／更新、ログアウト、別アカウント、実際のGlass表示は未検証。
- CORS・RLS・Supabase設定は変更なし。ネイティブ通信に合わせてCORSを広げていない。
- App Store公開、学習UI移植、音声、課金はこのIssueの対象外。

詳細手順: mobile/README.md。共有範囲: mobile/SHARING.md。
ローカルのみ未push。Expoサーバーは動作中。EASへのアップロード・ビルドや費用発生はなし。

## 2026-11-10 Expo Go互換性修正
- 本人から「project is incompatible」と報告。iPhoneのExpo Go対応SDKは58、作成済みプロジェクトは57で不一致だった。
- SDK 57選定時の移行案内に依存せず、本人のインストール済みExpo Goに合わせて58へ更新。
- React Native 0.88.1 / React 19.3.0など公式SDK 58テンプレートの対応バージョンへ統一。旧SDK用のoverrides・CJS decoderアダプターは削除。
- 更新前のpackage/lock/Metro設定とソースはbackups/asa69-sdk57-*に保管。
- QRのLAN URLは同じ。キャッシュをクリアして開発サーバーを再起動し、実機で開き直してもらう。

- SDK 58最終検証: 型チェック、9テスト、expo-doctor 20/20、iOS用JS書き出し成功、npm audit 0件。サーバー秘密情報のバンドル検査成功。
- React Native 0.88のAppState型の変更（null/undefined）に対応。再起動後のmanifestがSDK 58となることを確認する。
- この変更はローカルのみ、実機での開き直し結果待ち、未push。

## 2026-11-10 本人のiPhone実機確認
- Expo Go側のSDK 58に合わせた更新後、Expo CLIのブラウザ認証引継ぎが完了していないことを確認。本人が--no-browserでCLIログインを完了。
- 続いてnpm start→iPhoneのSpeakRecall→接続確認を案内し、本人から「できた」と報告。初期起動と公開APIのOKを確認済みとして記録。
- Googleログイン・認証付きAPI取得・セッション復元はExpo Goの確認に含めない。iOS開発ビルドでの検証とEAS/Apple側の準備は引き続き未完了。Liquid Glassの実際の表示可否も未報告。

## 2026-11-10 EASプロジェクト接続
- Expo CLIがspeakrecallとしてログイン済みであることを確認。ユーザーの続行指示に従い、EASプロジェクト@speakrecall/speakrecall-mobileを作成・接続。
- projectId: 9005e44e-05ff-4301-a4ff-fa9d3ead793f。app.jsonにowner/extra.easを保存、アイコンを設定。
- development環境にAPI URL・Supabase URL・publishable keyの公開変数3項目を登録。送信前に許可名とHTTPS/キー種別を検査。秘密キーは送信していない。
- 作業フォルダがGit管理外のため、EAS_NO_VCS=1はプロジェクト初期接続だけに限定して使用。ソースアーカイブやビルドは送信していない。実ビルドはGitコピーへ反映後に実行する手順。
- Apple Developer Programの本人登録・支払い・有効化は引き続き必要。認証の実機確認は開発ビルド作成後。
- Apple署名資格情報の生成、端末UDID登録、契約同意、支払い、クラウドビルドは未実施。
