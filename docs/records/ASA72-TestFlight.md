# ASA-72 — TestFlight αテスト

## 再開状況（2026-11-21）

本人がApple Developer承認済みと回答し、App Store Connectログインも完了。
Apple側で明示的App ID `com.moiasa.speakrecall` を登録し、App Store ConnectにSpeakRecall（iOS、日本語、SKU SpeakRecall-iOS）を作成済み。数字のアプリIDは `6837630604`。mobile/eas.json の submit.production.ios.ascAppId に設定し、変更前は backups/asa72-20261121/eas.json に保存。

- EAS whoami: speakrecall。既存iOSビルドは0件。
- モバイル型検査、26件のテスト、iOS exportが成功。
- export検査は検出されたサーバー秘密情報なし。ただしネイティブIPAの検証を代替しない。
- 元作業ルート全体をEAS_PROJECT_ROOTにするアーカイブ検査は自動承認レビューで拒否。mobile/sharedの許可ファイルだけを exports/asa72-20261121/build-source にコピーし、環境ファイル・バックエンド・審査情報を除外した。専用アーカイブ78ファイルの内容検査を実施済み。
- productionの公開設定3項目がEASから読み込まれた。remote buildNumberを1で初期化。
- ビルドは署名設定前で停止（Credentials are not set up）。IPA作成・アップロード・実機配布は未実施。
- 本人に下記の対話コマンドを依頼済み。Appleパスワード・2FAはチャットへ送らない。

```powershell
cd C:\Users\asahi\speakrecall\exports\asa72-20261121\build-source\mobile
$env:EAS_NO_VCS='1'
$env:EAS_PROJECT_ROOT='C:\Users\asahi\speakrecall\exports\asa72-20261121\build-source'
npx.cmd eas-cli@27.7.1 build --platform ios --profile production
```

署名完了後に対象ビルドの成功を確認し、そのIDを指定してsubmitする。追加課金・新しい規約は本人確認。5人のテスターや実機結果は未収集、Issueは未完了。

## 現在の状態（2026-11-10）

**配布準備中。ASA-72は未完了。** Apple Developer Programは本人回答で未登録。署名済みIPA、TestFlightへのアップロード、本人の実機確認、5人のフィードバック収集はまだ実施していない。Expo Goの動作確認とJS exportだけで合格にしない。

- EAS owner: speakrecall / project: speakrecall-mobile
- projectId: 9005e44e-05ff-4301-a4ff-fa9d3ead793f
- bundleIdentifier: com.moiasa.speakrecall
- API: https://speakrecall-api.onrender.com
- production: distribution=store / developmentClient=false / remote build number + autoIncrement
- EAS productionにAPI URL・Supabase URL・Supabase公開キーの3項目を登録し、存在を確認済み。秘密鍵は登録していない。
- ネイティブ音声認識モジュール・マイク/音声認識権限を組み込み済み。対応iPhoneでは端末内認識を優先し、Luna評価前に文字起こしを編集できる。最大15秒。クラウド切替は明示操作。
- アカウント画面にプライバシー説明とアカウント削除依頼の確認画面を追加。削除は管理者対応であり即時完了とは表示しない。

## 本人の登録が必要な手順

1. https://developer.apple.com/programs/enroll/ でApple Developer Programを登録する。本人情報・規約同意・支払いは本人が操作する。
2. 登録承認後、https://appstoreconnect.apple.com に入れることを確認する。
3. App Store ConnectでiOSアプリSpeakRecallを作成する。bundle IDは上記に揃える（既存アプリがある場合は新規作成しない）。SKU例はSpeakRecall-iOS。表示名が利用可能か確認する。
4. 数字のApple ID（アプリ情報画面のID）を確認する。必要ならmobile/eas.jsonのsubmit.production.ascAppIdへ設定する。Apple IDパスワード・2FA・API秘密鍵をチャットに貼らない。

## Windowsからビルド・提出

GitHub側の最新コードを使用する。Metro起動中はnpm ciで依存を作り直さない。

```powershell
cd C:\Users\asahi\Documents\GitHub\SpeakRecall\mobile
# Metroを停止し、依存更新が必要な場合のみ
npm.cmd ci
npx.cmd eas-cli@27.7.1 whoami
npm.cmd run typecheck
npm.cmd test
npm.cmd run build:testflight
```

初回はAppleの署名証明書・App Store配布用プロビジョニング設定が必要。EASの案内に従う。登録済み署名を優先し、不要な失効・削除は行わない。TestFlightでは開発用のデバイス登録やMetro接続は不要。productionのビルド番号はEASで増分管理する。

ビルド成功後、対象のビルドIDを確認して提出する（別のビルドを誤提出しない）。

```powershell
npx.cmd eas-cli@27.7.1 submit --platform ios --profile production --id <確認したビルドID>
```

提出はApp Store正式公開ではない。TestFlightの処理待ち・輸出コンプライアンスの質問などは内容を本人が確認する。Appleの規約変更や追加課金が出たら本人が対応する。

## テスター配布

1. 本人はApp Store Connectの内部テストグループに対象ビルドを追加し、iPhoneのTestFlightからインストールする。
2. 外部テスター用グループを作り、最初のビルドについてBeta App Reviewを申請する。ベータ説明・フィードバック連絡先・ログインが必要な場合の専用審査アカウントを用意する。
3. 承認後、本人が指定した5人へ招待する。ユーザーや連絡先を無断で列挙・招待しない。各テスターはSupabaseのαアクセスも必要。TestFlight招待とアプリの招待は別物。
4. 有料機能をテストする権限は、対象UIDを指定して個別付与する。全ユーザーへのPro付与、予算上限解除はしない。
5. [記録表](./ASA72-test-record.md)に結果を記録する。以下のIDにテスター本人のメール・パスワードを記録しない。

## 実機の合格項目

| 分類 | 操作 | 期待結果 |
|---|---|---|
| 起動 | TestFlightから起動、強制終了後の再起動 | Metro不要、暗色UI、保存セッションを復元 |
| 表示 | iPhone/iPad、縦横、Safe Area、大きな文字 | 操作が欠けない。Phrases以外の主画面を確認。詳細パネルはスクロール可 |
| Glass | 対応端末、透明度を下げる/視差効果を減らす | 対応時のみGlass、非対応時もタブが操作可能 |
| 認証 | Googleログイン、キャンセル、ログアウト、別アカウント | アプリに戻れる。他アカウントのデータを表示しない |
| 認証設定 | Supabase Redirect URLs | speakrecall://auth/callback と speakrecall://auth/callback?sb_flow_id=*。既存Web設定は保持 |
| Add Phrase | 日本語入力→候補確認→保存 | キーボードで入力欄が隠れず、二重保存しない |
| 教材 | 生成中に背景化・終了→再起動 | 保存カードと生成ジョブを復元、成功/失敗/再試行が分かる |
| Phrases | 検索、編集、個別練習、削除キャンセル、履歴 | 対象だけを操作。破壊操作はテスト専用カードで本人確認後 |
| Review | 原文・応用・会話、まだ/言えた | 英文を先に漏らさず、最大3問、2成功の終了条件と履歴保存 |
| 音声権限 | 初回許可、拒否、設定から再許可 | 明示タップで要求。拒否でも通常の復習へ戻れる |
| 端末内認識 | 短い英語、否定形、No way!、背景化 | 対応時は音声をクラウドに送らず文字起こし。誤認識を修正可能 |
| クラウド認識 | 明示切替、無音、15秒上限 | 自動停止。無音だけはAIへ送らない。未対応時に自動課金切替しない |
| AI評価 | 正解、言い換え、意味違い、不明瞭 | Perfect緑/Good黄/Bad赤、判断不能は未確定。自己評価は本人が選ぶ |
| 上限 | デモ、権限なし、枠超過、全体予算到達 | サーバー側で拒否。通常の学習は継続可能。上限検証はモック/専用環境優先 |
| 通信 | 機内モード、不安定な通信、APIスリープ復帰 | 状態を保持、分かるエラー、無制限自動再試行なし |
| 再インストール | テスト端末で本人が実施 | 実施前にデモのローカルデータ消失を確認。クラウドデータを再取得 |
| プライバシー | アカウント→説明・削除依頼 | 送信先・保持・デモの識別子が分かる。依頼の確認/キャンセルが可能 |

## 待ち時間・費用・定性記録

- 保存タップ→カード表示、生成完了、録音停止→転写、評価タップ→結果の秒数を別々に測る。UIに秒数を表示する変更は不要。
- メタデータのみの既存ログ（model、input/output tokens、audio_seconds、status、duration_ms）で費用を集計する。予算の予約額は請求額ではない。
- 誤認識の英文を共有する場合はテスターの同意を得て、個人情報を除いた合成例に置き換える。音声・セッション・キーを記録表に添付しない。
- 5人それぞれに「意味が分からなかった操作」「待ち時間が気になった場面」「翌日も使いたいか、その理由」を聞く。
- 重大バグは再現条件、ビルド番号、端末、iOS、期待/実際、匿名化した確認IDを添えて別Issueへ。認証・データ混在・上限漏れ・録音停止不能は配布停止を検討する。

## 完了判定

- [ ] TestFlightの署名済みビルドを本人のiPhoneへ配布できた
- [ ] 指定された招待テスターが主要機能を利用できた
- [ ] Glass/音声/ログインの実機問題を記録・Issue化した
- [ ] 5人の所感・継続利用意向・待ち時間・重大バグを記録した

## 公式資料

- https://docs.expo.dev/submit/testflight/
- https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/

## 2026-11-21 署名済みビルド成功

本人の対話操作後、EAS build:listでproduction / store / iOS 0.1.0 build 2のfinishedを確認。
ビルドID: bac2d4c4-ffba-4de9-b90d-627ad0f68a8f
https://expo.dev/accounts/speakrecall/projects/speakrecall-mobile/builds/bac2d4c4-ffba-4de9-b90d-627ad0f68a8f

このIDを指定しTestFlightへsubmitを試行。App Store Connectの提出用資格情報が未設定のため、非対話モードでは停止（App Store Connect API Keys cannot be set up in --non-interactive mode）。アップロードは未完了。本人へ同じIDを指定した対話submitを依頼。秘密鍵・Appleパスワードはチャットやリポジトリに保存しない。

## 2026-11-21 TestFlight送信完了

本人が署名・App Store Connect APIキー設定を対話操作。EAS submit:listで以下を確認：
- 提出ID 8a509e20-8755-4731-be01-b94c05c8d85d、status finished
- App Store Connectアプリ6837630604
- 対象ビルド bac2d4c4-ffba-4de9-b90d-627ad0f68a8f、0.1.0 (2)
- 送信完了 2026-11-21 18:12 JST

Appleへのアップロード成功。直後のTestFlight画面にはまだビルド未表示。Apple側反映・処理、内部グループ追加、本人の実機インストールは未確認。送信成功を配布・実機合格と扱わない。

## 2026-11-21 ビルド2のApple検証エラー対応

アップロード自体は成功したが、AppleはITMS-90683でビルド2を拒否。NSPhotoLibraryUsageDescriptionが不足と本人のメール内容で確認。expo-file-systemのiOS LegacyコードにPHAsset/PHPhotoLibraryへの参照がある。アプリ自身に写真取得機能はない。

mobile/app.json の ios.infoPlist に「写真ライブラリを使用しないが、組み込みライブラリが写真用APIを含む」という実態に合う説明を追加。写真アクセス要求・画像選択機能は追加していない。元設定はbackups/asa72-20261121/app-before-photo-purpose.jsonへ保存。
検査済み専用ビルドソースにも反映し、expo config --type introspectで写真・マイク・音声認識の3キーが生成されることを検証。実IPAのApple検証は次ビルドで確認する。
EASは既存署名とApp Store Connectキーを使いbuildNumberを2→3へ更新。修正版ビルドを開始。

## 修正版ビルド3の提出

EAS build e36e0bfd-f64e-45c1-89d9-3f993357bb4d がFINISHED。0.1.0 (3)を提出ID f582a10c-ac44-4cc4-8e0b-321250f6ecc7 で同一アプリへアップロード成功。
Appleの処理・静的検証結果は待機中。再提出直後のメール確認ではビルド2の通知のみで、新しい不備通知・ビルド3の合格通知はまだない。

Apple側iOS一覧でビルド3の「処理中」と、ビルド2の「失敗」を実確認。EAS提出完了だけで合格とは扱わない。
内部テストグループInternal Alphaは作成済み（自動配信OFF）。まだテスター0・ビルド0、招待メールは未送信。

## ビルド3：Apple検証通過・本人招待

Appleの選択画面で0.1.0 (3)「テスト準備完了・期限切れまで90日」を確認。Internal Alphaへ追加成功（1ビルド）。App Store ConnectのAccount Holder本人1名だけを追加し、「招待済み」とグループ1テスターを確認。他の利用者は招待していない。実機インストール・実機動作は本人確認待ち。
今回のITMS-90683不足は修正版で解消。一般公開審査の合格やアプリ全体の実機合格とは区別する。

## 2026-11-24 ビルド5・6

- ビルド5（コミット `d58c92e`、EAS abfdb090-7a1c-4cfc-83c0-2a2939980d6c）は完成したが提出していない。
- ビルド6（コミット `df61e80`、EAS 250290d0-fa6e-42c4-9d73-e27ed8f12d92）はUI刷新とAppleログインを含む。App IDの権限変更で前のプロファイルが無効になり、EASが非対話で作り直した（2Y7B6F2MRU）。
- 提出ID 55198619-ddcc-4e42-aeb1-58ce4bcd6c86 でApp Store Connectへのアップロード成功（23:15 JST）。
- 未確認: Apple側の処理・検証、内部グループへの追加、実機でのAppleログインと各画面。

## 2026-11-25 ビルド7

- コミット `00f092f`、EAS db9100d6-9401-4208-8628-73b68aa5a7fe、完成 00:37 JST。復習4問、光の完了画面、準備中の数字の修正を含む。
- SQL `20261125_four_questions.sql` は本人が適用したと報告。WebとAPIの公開後、APIが4問を受け付け5問を拒否することを認証なしの要求で確認。
- 提出ID 3e93298b-2a05-4fe1-8ede-3212c6767f1c でApp Store Connectへのアップロード成功（2026-11-25 09:51 JST）。
- 未確認: Apple側の処理・検証、内部グループへの追加、実機での表示、実アカウントでの4問目の保存。

## 2026-11-25 ビルド8

- コミット `e35a1f6`、EAS dfc5a11c-5144-408a-8d86-96ca061b3a38、完成 10:12 JST。起動直後の待ち時間の短縮を含む。
- 未提出。復習の保存エラーの修正（SAVE-FAILURE-20261125.md）は含まない。

## 2026-11-25 ビルド9

- コミット `91b4473`、EAS 013d3cae-5a23-4747-bcb5-eb3e6e0a821b、完成 10:31 JST。起動直後の待ち時間の短縮、復習の保存エラーの修正、赤い削除ボタンを含む。
- 未提出。実機は未確認。APIが `9efd19d` 以降で動いているかは外から確認できていない。

## 2026-11-25 ビルド10

- コミット `424b92d`、EAS ed8764bc-9b3d-4255-ae6a-ced0516046e4、完成 10:47 JST。ビルド8・9の内容と、AI待ちの表示（ASA-97）を含む。
- 提出ID 785bb808-7b6c-455e-82d6-4298dee84e54 でApp Store Connectへのアップロード成功（10:48 JST）。ビルド8・9は提出していない。
- 未確認: Apple側の処理・検証、内部グループへの追加、実機での表示。

## 2026-11-25 ビルド11

- コミット `69eb1d1`、EAS 35d7eae6-4113-4750-a74d-3df812b3c408、完成 11:49 JST。アカウント削除、AI送信の同意、規約とプライバシーへのリンクを含む。登録は招待制のまま。
- WebとAPIは公開済み（削除の受け口は、未ログインと確認なしの要求を拒否することを確認）。SQL 20261126・20261127は未適用。
- 未提出。実機は未確認。

## 2026-11-25 ビルド12

- コミット `73036ea`、EAS 39aa145e-8c80-4b8c-b381-81fade54f275、完成 12:22 JST。音声はiOSの端末内認識だけ。`expo-audio` `expo-file-system` の直接の依存を外した最初のビルド。
- 未提出。実機は未確認。

## 2026-11-25 ビルド13

- コミット `df05ab3`、EAS 3c6a06ef-f057-4153-9bea-13240006da94、完成 12:35 JST。ビルド12の内容と、公開前の仕上げ（FINISH-20261125.md）を含む。`expo-splash-screen` を加えた最初のビルド。
- Webは新しい文言が本番に出ていることを確認。APIは `/health` `/ready` が200（動いているコミットは外から確認できない）。
- 未提出。実機は未確認。

## 2026-11-25 ビルド14

- コミット `fd50e27`、EAS 1fd36c23-0af5-4ff4-b0ba-7a8e94f94acc、完成 12:47 JST。ビルド13の内容と、新しいアイコン（ICON-20261125.md）を含む。
- Webの新しいアイコンが本番で配信され、手元の画像と一致することを確認。
- 提出ID a8eb9930-9d10-4c3a-b187-bb7fb3918646 でApp Store Connectへのアップロード成功（12:58 JST）。ビルド11〜13は提出していない。
- 未確認: Apple側の処理・検証、内部グループへの追加、実機での表示。ChatGPTへのボタン（`d2af97c`）は含まない。

## 2026-11-25 ビルド15

- 版1.0.0、コミット `20133d3`、EAS 98e3928f-226e-424d-938d-d8982c64fa0a、完成 22:34 JST。`expo-updates` を入れた最初のビルド（チャンネル `production`、`runtimeVersion` 1.0.0）。
- ChatGPTのボタン、Appleの連携解除、見本、はじめの案内、新しい復習の間隔の表示、縦向き固定、アプリの言語（日本語）、総点検の修正を含む。
- 提出ID 6aac9c6b-c882-4c8e-b177-23230691167d でApp Store Connectへのアップロード成功（22:46 JST）。Apple側の処理・検証、内部グループへの追加、実機は未確認。今月のiOSビルドは15回中14回使用。
