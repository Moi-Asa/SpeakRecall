# SpeakRecall frontend

React + TypeScript + Vite.

## Development

```powershell
cd C:\Users\asahi\speakrecall\frontend
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).
If Node.js was just installed and npm is not found, reopen your terminal.

## Checks

```powershell
npm.cmd run build
npm.cmd run lint
```

On PowerShell, use npm.cmd to avoid npm.ps1 execution policy errors.

## Structure

- src/: React components and styles
- public/: static assets
- index.html: application entry page
- vite.config.ts: Vite configuration
- tsconfig*.json: TypeScript configuration


## Saved phrases (ASA-20)

Use Add a phrase, generate a suggestion, edit the English if needed, then Save phrase. Practice now starts the saved lesson. Again uses a guided recall prompt, Hard uses the generated sentence exercise, and Good moves to the generated new-context conversation. A session still ends after at most seven attempts.

Saved phrases and generated materials are stored in localStorage under speakrecall.phrases.v1. Reloading keeps them; practice attempts themselves remain session-only. With multiple saved phrases, select a phrase on the home screen. Sample exercises appear only when no saved phrase is available.

Use the same browser and URL to access saved data. localhost and 127.0.0.1, different ports, and different devices have separate storage. Clearing browser data removes the library. Storage-disabled or full browsers show an error and retain the form contents; invalid stored data is not silently overwritten.

Checks:

```powershell
node --test src/phraseStorage.test.mjs src/practiceModel.test.mjs src/api.test.mjs
npm.cmd run build
npm.cmd run lint
```

For iPhone Safari, open the frontend's Network URL, register a phrase, save it, reload the same URL, and use Practice now. When using another device, VITE_API_BASE_URL must point to the PC's LAN address (not 127.0.0.1), and backend CORS_ORIGINS must include that frontend's exact origin. Mobile-width browser checks do not replace an actual Safari device test.


## 同じ構文の応用練習（ASA-22）

新規生成時に元の英文と応用問題3問を1回のAPIリクエストで作成し、一緒に保存します。学習中は追加APIを呼びません。

- Again：今の問題を同じ問題文・解答のまま、構文ヒント付きで再練習。
- Hard：保存された応用問題を順番に切り替えます（3問を循環）。
- Good：最低1問の応用問題を終えたら会話へ進みます。元のフレーズでGoodでも、最初に応用問題へ進みます。
- 最大7問。繰り返しが続く場合、最後の2枠を応用問題・会話に充てて終了します。

既存のv1保存データも読み込めます。応用問題3問がないフレーズでは、元の問題と異なるsentence_practiceが保存されている場合のみ応用問題に使用し、自動で追加生成はしません。異なる問題がない場合は不足を表示し、元の問題と会話問題で練習します。既存のデータを消す必要はありません。

確認手順：Add a phraseで日本語を入力 → Generate English → 応用問題1〜3を確認 → Save phrase → Practice now → Show answer → Good → 応用問題 → Againで同じ問題を確認 → Hardで別の問題 → Goodで会話。リロード後も同じフレーズで練習できます。

iPhone実機Safariでは同じURLで上記操作とリロードを確認してください。開発環境ではモバイル幅の確認のみ実施しています。


## Good連続時の終了と旧教材の追加

Goodを2問連続で選ぶと、2回目のGoodを選択した時点で練習が終了します。AgainやHardが間に入ると連続回数は途切れます。応用問題を3問すべて確認したい場合は、応用問題の自己評価でHardを選ぶと別の問題へ進めます。

既存フレーズに異なる応用教材がない場合は、練習画面の「応用問題を3問追加して練習し直す」を押してください。1回の生成APIで教材を追加してlocalStorageへ保存し、元の日本語・英文・ID・作成日時は保持します。自動生成や自動再試行はしません。

モック検証の「結局行かなかった」の3問（買った／家にいた／考えが変わった）はテスト専用です。実際の保存フレーズの応用問題はAIの生成結果により異なります。

## ASA-24 登録フロー

- Japaneseは必須、ContextとEnglishは任意です。
- Englishを入力：Continueで確認画面へ進みます。この時点でAPIは呼びません。
- Englishが空欄：Generate Englishでメイン表現と最大3つの別表現・ニュアンスを提案します。教材はまだ生成しません。
- 表現を選択・編集し、Save phraseを押すと、その英文を確定して教材を1回生成・保存します。
- 構文型は内容を変える応用問題、リアクション型・決まり文句型は同じ表現を使う別場面、語彙型は重要な言い回しを使う応用問題です。
- 確定した英文はAIが勝手に置き換えません。英文の自動添削やCheck expressionは実装していません。
- 生成した問題・解答は登録結果に表示せず、練習画面だけで表示します。
- 保存失敗後、入力を変えずに再保存した場合は生成済み教材を再利用します。

モック確認ページ：/tests/registration-fixture.html。画面下のsuggestions/materialsでAPI回数を確認できます。本番APIと保存ライブラリにはアクセスしません。

## 保存済み教材の不整合

リアクション・決まり文句の解答が登録表現から外れている場合などは、誤った教材を練習画面に出さず、再生成ボタンを表示します。保存データは自動削除・自動修正しません。再生成成功時のみ教材を差し替え、元の日本語・英文・ID・作成日時は保持します。

## ASA-25 API回数と整合性

| 入力 | 英文提案 | 分類＋教材生成 | 合計 |
| --- | --- | --- | --- |
| 日本語のみ | 1回 | 英文確定後に1回 | 2回 |
| 英文あり | 0回 | 英文確定後に1回 | 1回 |
| 保存済み教材を練習 | 0回 | 0回 | 0回 |

同じ登録操作内では、日本語・状況・英文をキーに成功済みの結果を再利用します。英文候補を選ぶだけでは教材は生成しません。どれかの入力を変えると別のキーになり、古い分類・問題は保存されません。保存失敗後に同じ内容で再保存した場合も追加APIは呼びません。通信失敗したリクエストは再利用せず、ユーザーの再操作で再試行します。

新しいmaterials APIはpracticeType（reaction/pattern/vocabulary）とtargetExpressionを返します。保存レコードにもこの2つを記録します。旧fixed_phraseは読み込み時にreactionとして扱い、既存のデータを自動で消したり書き換えたりしません。

自動テスト：node --test src/api.test.mjs src/practiceModel.test.mjs src/phraseStorage.test.mjs src/registrationCache.test.mjs
モック画面：/tests/registration-fixture.html、保存失敗の確認：/tests/registration-fixture.html?failSave=1。

iPhone実機のSafariはこの開発環境では未検証です。モバイル幅とブラウザ標準APIによる保存を確認しています。
