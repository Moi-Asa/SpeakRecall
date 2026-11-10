# ASA-72 — TestFlight αテスト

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
