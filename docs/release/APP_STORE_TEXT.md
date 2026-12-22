# App Store Connectに入れる文（1.0.0・日本語）

2026-11-30の案。本人の承認前。文字数は `node` で数えた値（上限はAppleの公式の値）。
紹介ページ（`frontend/public/about.html`）と同じ事実だけを書いている。回数の上限は変わることがあるので、説明文には数字を書いていない。

## 名前（30文字まで）

```
SpeakRecall
```

## サブタイトル（30文字まで）

```
言えなかった英語を、次は使える英語に
```

## プロモーションテキスト（170文字まで。審査なしで後から変えられる）

```
「あれ、英語でなんて言うんだっけ？」を、そのままにしない。言えなかった表現を残して、思い出して、声に出す。あなたのフレーズで練習する英語学習アプリです。
```

## 説明（4000文字まで）

```
英会話で言えなかった表現を、次は使える英語に。

SpeakRecallは、自分が言いたかったフレーズで練習する英語学習アプリです。知っている英語を、口に出せる英語に変えていきます。

■ 言いたいことを登録
日本語でも英語でも入力できます。AIが英訳の候補を出し、練習問題を用意します。自分で英文を入れて登録することもできます。

■ 思い出して、声に出す
日本語を見て、答えを見ずに英語で言ってみます。そのあと答えを見て、「言えた」か「まだ」を選びます。

■ 別の場面でも使う
登録した表現を、応用の文や会話の中でも練習します。1フレーズにつき最大4問。「言えた」が2回続いたら終わりです。

■ ちょうどいい日に、また出てくる
言えたら次の復習までの間隔をのばし、言えなかったら早めに出します。復習する日は自動で決まります。

■ 音声で答える
声で答えると、AIが英文を評価します。音声はiPhoneの中で文字にし、文字にした英文と問題だけを送ります。音声そのものは送りません。

■ はじめての方へ
最初に見本のフレーズと短い案内を用意しています。ログインせずに試せるデモもあります。

【ご利用について】
・無料で使えます。AIでのカード作成と音声の評価には、月や日ごとの回数の上限があります。手動の登録と復習は回数に含まれません。
・ログインはApple、Googleに対応しています。
・AIを初めて使う前に、送る内容と送り先（OpenAI）をお知らせし、同意をいただきます。同意しなくても、手動の登録と復習は使えます。
・AIの英訳・教材・評価には誤りがあることがあります。
・アカウントとデータは、アプリの中からいつでも削除できます。
```

## キーワード（100文字まで。カンマ区切り、空白なし）

名前・サブタイトルにある語（英語）は入れない。他社の商標（ChatGPT、TOEIC など）は入れない。

```
英会話,スピーキング,フレーズ,復習,暗記,英作文,独り言,音読,言い換え,日常会話,アウトプット,学習,勉強,話す,練習,発話,間隔反復
```

## そのほかの欄

| 欄 | 案 |
|---|---|
| カテゴリ | 教育（サブ: 参考） |
| サポートURL | https://speakrecall.onrender.com/about.html |
| マーケティングURL | https://speakrecall.onrender.com/about.html |
| プライバシーポリシーURL | https://speakrecall.onrender.com/about/privacy.html |
| 著作権 | 2026 （本人の名前か屋号） |
| 価格 | 無料 |

## 審査へのメモ（App Review Information の Notes）

```
SpeakRecall is a Japanese-language app for practicing English phrases the learner wants to say.

How to review:
- Sign in with Apple (or Google) on the login screen. Anyone can create an account.
- "デモで試す" (Try the demo) on the login screen opens a demo without login. AI generation is off in the demo.
- After signing in, a sample phrase and a short tour appear. Open the Review tab and follow the screen.

Voice answers: speech is transcribed on the device with Apple's speech recognition. Only the transcribed text and the question are sent to our server and OpenAI. Audio is never uploaded.
AI features ask for consent before the first use. Manual registration and review work without consent.
Account deletion: the account icon (top right) > "アカウントを削除" (Delete account). Sign in with Apple tokens are revoked on deletion.
The app is free. There are no in-app purchases in this version.
```

## 提出前に確かめること

- 審査メモの「Anyone can create an account」は、登録を開けた後でないと事実にならない（[APP_STORE.md](APP_STORE.md) のA）。
- iOSのプライバシー画面は、音声の送り先を「Luna」と書いている（`mobile/src/features/NativeApp.tsx`）。上の行でOpenAIを使うと書いてあるが、利用者にはLunaが何か分からない。直すかは本人が決める。

## 入れていないもの

- ChatGPT連携：ChatGPT側の公開審査の結果がまだなので、説明文には書いていない。通ったら追記を検討する。
- Pro・料金：1.0.0では売らない（1.1で作る）。

## 1.1.0で変えるところ（2026-12-03、案）

### 説明の「【ご利用について】」の1行目を置き換える

> ・無料で使えます。AIでのカード作成と音声の評価には、月や日ごとの回数の上限があります。手動の登録と復習は回数に含まれません。

↓

> ・無料で使えます。無料プランでは、AIでのカード作成が月5枚、音声の評価が1日3回までです（登録から7日間は月15枚・1日10回）。手動の登録と復習は回数に含まれません。
> ・有料の「SpeakRecall Pro」（月額・年額の自動更新サブスクリプション）では、AIでのカード作成が月200枚、音声の評価が1日50回まで使えます。料金はアプリ内に表示します。期間が終わる24時間前までに解約しない限り、自動で更新されます。解約はiPhoneの設定の「サブスクリプション」からできます。
> ・利用規約：https://speakrecall.onrender.com/about/terms.html
> ・プライバシーポリシー：https://speakrecall.onrender.com/about/privacy.html

（3.1.2：自動更新サブスクリプションの説明と、利用規約・プライバシーへのリンクを説明文に入れる）

### 新機能（このバージョンの新機能）

> ・SpeakRecall Proを追加しました。AIでのカード作成と音声の評価を、もっと多く使えます。
> ・無料プランの回数を見直しました。登録から7日間は多めに使えます。
> ・操作ヒントを見やすくしました。

### 審査メモに足す（英語）

```
In-app purchases: SpeakRecall Pro is an auto-renewable subscription (monthly and yearly, one subscription group).
Open it from the account icon (top right) > "SpeakRecall Pro". It also opens when a Free limit is reached.
Pro raises AI card creation from 5 to 200 a month and voice checks from 3 to 50 a day. Purchases are verified on our server with Apple's signed transactions; "購入を復元" restores them.
```

### App Store Connectの「利用規約（EULA）」

標準のEULAのまま使う。その場合は、**Appleの標準EULAへのリンクを説明文に入れる**（下の完成版）。自前の利用規約のリンクだけでは足りなかった。

## 1.2.0の説明（完成版。このまま全部貼り替える）

2026-12-21、審査の自動確認で「説明文に利用規約（EULA）への有効なリンクがない」と止まった。公開中の1.1.1の説明には自前の利用規約のURLだけがあり、前後の項目と改行なしでつながっていた。標準EULAのリンクを足し、URLを1行ずつに分けた。App Store Connectに複数の言語があるときは、どの言語の説明にも同じリンクを入れる。

```
英会話で言えなかった表現を、次は使える英語に。

SpeakRecallは、自分が言いたかったフレーズで練習する英語学習アプリです。知っている英語を、口に出せる英語に変えていきます。

■ 言いたいことを登録
日本語でも英語でも入力できます。AIが英訳の候補を出し、練習問題を用意します。自分で英文を入れて登録することもできます。

■ 思い出して、声に出す
日本語を見て、答えを見ずに英語で言ってみます。そのあと答えを見て、「言えた」か「まだ」を選びます。

■ 別の場面でも使う
登録した表現を、応用の文や会話の中でも練習します。1フレーズにつき最大4問。「言えた」が2回続いたら終わりです。

■ ちょうどいい日に、また出てくる
言えたら次の復習までの間隔をのばし、言えなかったら早めに出します。復習する日は自動で決まります。

■ 音声で答える
声で答えると、AIが英文を評価します。音声はiPhoneの中で文字にし、文字にした英文と問題だけを送ります。音声そのものは送りません。

■ はじめての方へ
最初に見本のフレーズと短い案内を用意しています。ログインせずに試せるデモもあります。

【ご利用について】
・無料で使えます。無料プランでは、AIでのカード作成が月5枚、音声の評価が1日3回までです（登録から7日間は月15枚・1日10回）。手動の登録と復習は回数に含まれません。
・有料の「SpeakRecall Pro」（月額・年額の自動更新サブスクリプション）では、AIでのカード作成が月200枚、音声の評価が1日50回まで使えます。料金はアプリ内に表示します。期間が終わる24時間前までに解約しない限り、自動で更新されます。解約はiPhoneの設定の「サブスクリプション」からできます。
・ログインはApple、Googleに対応しています。
・AIを初めて使う前に、送る内容と送り先（OpenAI）をお知らせし、同意をいただきます。同意しなくても、手動の登録と復習は使えます。
・AIの英訳・教材・評価には誤りがあることがあります。
・アカウントとデータは、アプリの中からいつでも削除できます。

【規約】
利用規約 / Terms of Use (EULA)
https://www.apple.com/legal/internet-services/itunes/dev/stdeula/

SpeakRecall 利用規約
https://speakrecall.onrender.com/about/terms.html

プライバシーポリシー / Privacy Policy
https://speakrecall.onrender.com/about/privacy.html
```
