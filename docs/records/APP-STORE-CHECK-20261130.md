# App Store審査前の点検（2026-11-30）

`.claude/skills/app-store-review` で点検。読むだけで、コード・設定・データは変えていない。対象はビルド15＋EAS Update（4284ef2）。

**判定: 止まる**（下の1〜4が残っている）

| # | ガイドライン | 重さ | 今の状態 | 直し方 |
|---|---|---|---|---|
| 1 | 2.1 入れること | 止まる | 一般登録はまだ閉じている（`docs/APP_STORE.md` のA、手順1〜6が未実施）。審査担当者はログインできない | 登録を開ける。開けない場合は審査用アカウントを用意する |
| 2 | 2.1 完成度 | 止まる | ビルド15の実機確認が未実施（ログイン・音声・保存・削除・同意） | 実機で確かめる |
| 3 | App Store Connect | 止まる | 画像・説明・プライバシーの回答・年齢制限・連絡先電話番号（+81形式）・ソーシャルメディアの質問（いいえ）が未入力 | 本人が入力する。文の案は `docs/APP_STORE_TEXT.md` |
| 4 | 2.1 サーバー | 危ない | Renderは無料プラン。今日はAPIが0.3秒で応答したが、15分使われないと止まり、起動に約1分かかる | 審査の前にStarter（月7ドル）へ |
| 5 | 5.1.2 AIへの送信 | 直した（未公開） | iOSのプライバシー画面が音声の送り先を「Luna」と書いている（`mobile/src/features/NativeApp.tsx`）。Webとprivacy.htmlは「OpenAIへ送り、Lunaが評価」 | 「OpenAIへ送信」に直す（EAS Updateで届く）。本人の承認が要る |
| 6 | 2.1 審査メモ | 整える | 案の「Anyone can create an account」は、登録を開けた後でないと事実にならない | 開けた後に出す |
| 7 | 4.3 似たアプリ | 整える | 語学アプリは多い | 審査メモで、自分のフレーズで練習する点と端末内の音声認識を伝える（案に入れた） |
| 8 | 2.5.2 / 2.5.19 | 整える | EAS Updateは不具合の修正と文言だけに使っている。`CHATGPT_APP_URL`（`shared/chatgptLink.ts`）を埋めるとボタンが増える | ChatGPTの審査が通ってボタンを出すときは、次の版として審査に出す |

## 問題なし

- 4.8: Appleでログインあり。メールのドメインで弾く処理はない（Hide My Emailも通る）。
- 5.1.1(v): アプリ内で削除できる。Appleの連携解除は鍵がaccepted。実機の削除は未確認（上の2）。
- 5.1.1(ii): マイク・音声認識の説明は具体的。写真・Face IDは「使わない」と理由を書いている。
- プライバシーマニフェスト: React Native本体、async-storage、expo-constants、expo-eas-client、expo-file-systemが `PrivacyInfo.xcprivacy` を持つ。Appleから「ITMS-91053」のメールが来ていないかは本人に確認。
- App Privacy: expo-eas-clientのマニフェストは収集するデータを「なし」、追跡なしと申告している。Expo自身の申告に合わせ、識別子・診断は「収集しない」で回答できる見込み（本人が最終判断）。
- 輸出規制: `usesNonExemptEncryption: false`。
- 公開版で診断画面は開かない（`__DEV__` のときだけ）。
- 公開ページ: about.html・privacy.html・terms.html とも200。APIのhealthは200。
- iPad対象外・縦固定・課金やProの表示なし。
- 日本だけなので、EUのDSAトレーダー申告は要らない。

## 確かめていないこと

- 日付つきの要件（年齢制限の新しい質問、SDKの版、電話番号の形式、ソーシャルメディアの質問）は、Appleの公式ページで未確認。
- EASのビルド環境のXcodeの版（eas.jsonに指定なし＝既定のもの）。ビルド15がTestFlightで受け付けられたので、今の要件は満たしていると見られる。

## 5の修正（2026-12-01）

iOSのプライバシー画面の文を「文字にした英文と問題だけを、サーバー経由でOpenAIへ送信します。」に変えた（`mobile/src/features/NativeApp.tsx`、英訳 `shared/uiEnglish.ts`）。web・mobileのチェック成功、iOS書き出し成功。未コミット・未公開・実機未確認。
