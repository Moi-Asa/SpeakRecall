# SpeakRecall iOS（ASA-69 / ASA-70）

ASA-63でiOSの3画面をNative Tabsへ移行し、対応環境のLiquid GlassとSF Symbolsを使用しています。非対応環境では通常表示です。実機の確認項目は [ASA63-verification.md](../docs/records/ASA63-verification.md) を参照してください。

ASA-71でReviewに有料向けの音声回答・転写確認・AI意味／文法／対象表現の評価を追加しました。初期状態は無効で、追加SQL・サーバー予算・管理者による音声Pro権限が必要です。デモは案内のみで録音しません。[実装・実測・有効化手順](../docs/records/ASA71-verification.md)。音声の実機確認は開発ビルドで行います。

Windowsで開発するReact Native + Expo Routerアプリです。`frontend/`のWeb版と、FastAPI / Supabaseは維持します。Review・Add Phrase・Phrasesを実装し、Expo Goの「デモで試す」から端末内の学習を確認できます。通常の自己評価に加え、有料向け音声認識・AI評価のコードを実装していますが、開発ビルドでの録音の通し確認とApp Store配布は未実施です。学習機能の確認範囲は [ASA70-verification.md](../docs/records/ASA70-verification.md) を参照してください。

## まずiPhoneで初期画面を開く

1. iPhoneにApp Storeから **Expo Go** を入れます。PCとiPhoneを同じネットワークにつなぎます。
2. 初回または依存更新時だけ、起動中のExpoをCtrl+Cで停止してからインストールします。通常の起動は`npm.cmd start`だけで十分です。PowerShell:

```powershell

npm.cmd ci
npm.cmd start
```

3. ターミナルのQRをiPhoneのカメラで開きます。`SpeakRecall / iOS 接続確認`が表示されたら、「接続を確認」で公開APIの応答を確認します。
4. iPhoneを閉じても再開できるよう、PCのサーバーは起動したままにします。停止はCtrl+C。

自動検出されたアドレスが127.0.0.1の場合は、`ipconfig`でPCのLANアドレスを調べてから起動します（例のIPは環境に合わせて変更）。

```powershell
$env:REACT_NATIVE_PACKAGER_HOSTNAME = '192.168.1.3'
npm.cmd start -- --lan --port 8081
```

接続できない場合は同一ネットワーク、ゲストWi-Fiの端末間通信制限、Windows側のプライベートネットワーク設定を確認してください。ファイアウォールを丸ごと無効にしないでください。公開トンネルは自動作成していません。

**Expo GoではGoogle OAuthを有効にしていません。** 初期UI・公開API・対応端末上のGlass表示の確認用です。認証は独自URLスキームを持つ開発ビルドで確認します。[Expo認証の制約](https://docs.expo.dev/guides/authentication/)

## 公開設定

`.env.example`を`.env.local`へコピーして以下だけ設定します。今回のローカル設定には既存Web版の公開Supabase設定と公開API URLを転記済みです。

```dotenv
EXPO_PUBLIC_API_BASE_URL=https://speakrecall-api.onrender.com
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

`EXPO_PUBLIC_*`はアプリ内へ埋め込まれます。OpenAIキー、Supabase Secret/service_role、Google Client Secret、Apple署名資格情報を設定しません。認証とAI実行の権限判定はバックエンドに残します。

iPhoneから`localhost`や`127.0.0.1`はPCを指しません。通常は公開HTTPS APIを利用します。ローカルAPIを使う場合は開発時だけPCのLAN IPへ変更し、FastAPIもLANで待受ける必要があります。HTTPは開発モードのローカルアドレスに限定し、署名済みアプリのATS許可は追加していません。実機のATS要件があるためHTTPS APIでの確認を推奨します。

ブラウザ版のモバイルプレビューは外観確認用です。WebのCORSは別途適用されます。iOSのネイティブ通信にはブラウザのCORS制約がないため、APIの許可元を`*`や独自スキームへ広げる必要はありません。

## WindowsからiOS開発ビルド

必要なもの:

- Expoアカウント。
- 実機向け署名に使うApple Developer Programの有効な登録。[Expoの実機手順](https://docs.expo.dev/get-started/set-up-your-environment/?device=physical&mode=development-build&platform=ios)
- 本人のiPhone。申告バージョンはiOS 27.0.1。MacでのローカルiOSビルドやシミュレーターは使いません。

Appleの登録は有料です。申し込み・規約同意・支払いは本人が行います。Expo/Appleのパスワードや署名秘密鍵をチャットやGitに貼りません。

EASのクラウドビルドはGit管理されたコピーで実行します。この作業用ルートにはGitがないため、プッシュ後に`C:\Users\asahi\Documents\GitHub\SpeakRecall\mobile`から実行してください。`shared/`も必要なのでmobileだけを別リポジトリへコピーしません。

```powershell
cd C:\Users\asahi\Documents\GitHub\SpeakRecall\mobile
npm.cmd ci
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init
npx.cmd eas-cli@latest device:create
```

2026-11-10に本人のアカウント `speakrecall` へ `speakrecall-mobile` を作成し接続済みです。projectIdは `9005e44e-05ff-4301-a4ff-fa9d3ead793f`。同じプロジェクトではinitをやり直す必要はありません。[EASダッシュボード](https://expo.dev/accounts/speakrecall/projects/speakrecall-mobile)

2026-11-10に`development`環境へ上記3つの公開変数を登録済みです。ExpoダッシュボードのEnvironment Variablesで確認できます。`preview`と`production`を使用する時は対応する環境にも設定します。ローカル`.env.local`はビルドアーカイブから除外しています。

アプリIDは仮設定 `com.moiasa.speakrecall` です。Appleへ最初に登録する前にこのIDでよいか確認します。iPad対応も有効です。登録済みデバイスを確認してから:

```powershell
npm.cmd run build:development
```

これは**EASクラウドで実機用iOSアプリを作成するコマンド**です。完了後のリンク／QRをiPhoneで開き、必要に応じてiPhoneの開発者モードを有効にします。クラウドビルドの無料枠・待ち時間はExpoのプランによります。今回ビルドの送信・Apple登録・課金は実行していません。

インストール後はPCで:

```powershell
npm.cmd run dev
```

## Google認証と戻り先

Supabaseの **Authentication → URL Configuration → Redirect URLs** へ以下を追加します。既存Web用URLやSite URLは置換しません。

```text
speakrecall://auth/callback
speakrecall://auth/callback?sb_flow_id=*
```

Google側のOAuthリダイレクトは既存のSupabase `/auth/v1/callback` を使います。アプリへGoogle Client Secretを入れません。

- PKCE S256でブラウザ認証し、戻り先のコードをSupabaseで交換します。暗号学的乱数とSHA-256にはExpo Cryptoを使います。plain方式は拒否します。
- 独自スキーム・ホスト・パスを照合し、重複コード、トークンを含むフラグメント、異なる戻り先は受け付けません。
- SDKの`sb_flow_id`を対応するコード検証へ渡します。ブラウザの戻りとRouterのコールバックが両方届いても二重交換しません。
- セッションはSecureStoreで分割して保存。Unicodeを含め1チャンクが旧iOS Keychainの制限を超えないようにし、新規値の保存完了後に古い値を破棄します。
- アプリの前面／背面に合わせてリフレッシュを制御。SDKの現行標準のセッション調整を使い、非推奨の独自lockは追加しません。
- ログアウトはこの端末のセッションを終了します。ログや画面にアクセストークンを表示しません。

[SupabaseのPKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) / [SecureStoreの制限](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/)

## 実機での確認表（まだ本人の確認待ち）

- [x] Expo Goで初期画面とAPI接続「OK」（2026-11-10、本人確認）。
- [ ] 開発ビルドで招待済みGoogleアカウントからログイン。
- [ ] 「学習データを取得」で本人のフレーズ件数が一致。
- [ ] アプリを終了して再起動しても同じセッションを復元。
- [ ] ログアウト後、保護されたデータを表示しない。
- [ ] 別アカウントへ切替時に前のアカウントのデータを表示しない。
- [ ] 拒否・キャンセル・アプリ未起動からのコールバックを確認。
- [ ] 実機のLiquid Glass表示可否を確認。

## バージョンとGlass

2026-11-10にiPhoneのExpo GoがSDK 58対応であることを本人に確認し、SDK 58へ更新しました。SDK 58はReact Native 0.88 / React 19.3系を使います。iPhone側のエラーに表示される対応SDKと、プロジェクトのSDKを揃えてください。現在のWindows Node 26で検証しています。

GlassはiOS 26以上でもビルド条件・実行時APIによって使えない場合があるため、`isGlassEffectAPIAvailable()`と`isLiquidGlassAvailable()`の両方を確認してから描画し、使えない環境は通常のViewへ切り替えます。iOS 27.0.1というOSバージョンだけをもって表示できたとは判定しません。[SDK対応表](https://docs.expo.dev/versions/v58.0.0/) / [Glass公式](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/)

SDK 58への更新に伴い、SDK 57向けのdecoder固定とCommonJS互換アダプターは撤去しました。開発ツールのglob/minimatchは監査済みの修正版へ固定し、依存バージョンをpackage-lock.jsonに保存しています。

## 検証コマンド

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run check
npx.cmd expo-doctor
npx.cmd expo export --platform ios --no-bytecode --output-dir ../exports/asa69/ios
```

`expo export`はiOS用JSを書き出す検証です。署名済み`.ipa`の生成、Xcodeによるネイティブコンパイル、iPhone上での動作確認の代わりにはなりません。

## Windowsでnpm ciがEPERMになる場合

Expo実行中に`npm ci`を実行すると、Metroの子プロセス（dotslash.exeなど）が依存フォルダ内の実行ファイルを使用していて、削除できない場合があります。`npm ci`は既存のnode_modulesを作り直すので、途中で失敗すると`expo`コマンドもなくなります。

1. 実行中のExpoを停止します。別ターミナルやバックグラウンドのExpoも対象です。
2. 使用中の子プロセスが残った場合は、SpeakRecallの実行パスと親PIDを確認して対象だけを停止します。すべてのNodeプロセスを一括終了しません。
3. mobileフォルダで`npm.cmd ci`をやり直します。package-lock.jsonやソース、.env.localは削除しません。
4. `npx.cmd expo login`でExpo Goと同じアカウントへログインし、`npm.cmd start`を実行します。

2026-11-10の復旧では、こちらで起動したMetroの子dotslashが対象ファイルを使用していたことを確認し、関連プロセスの停止後に依存を復旧しました。Expoは自動再起動せず、本人のログイン後に起動する手順にしています。


## ASA-72 TestFlight配布

最新の配布手順・登録待ちの項目・実機テスト表は [ASA72-TestFlight.md](../docs/records/ASA72-TestFlight.md) を参照してください。TestFlightではproduction（distribution=store）を使います。development/previewのinternal配布とは異なります。production環境の公開設定3項目は登録済みで、build numberはEASで管理します。Apple Developer Programは2026-11-10時点で未登録のためIPA作成とTestFlight配布は未実施です。
