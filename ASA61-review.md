# ASA-61 代表例の確認

自然な英語か、日本語から発話内容が分かるかを確認してください。実生成結果と、回帰テスト用に作成した合成例を区別しています。模範英文以外の自然な答えもあり得ます。

## 1. Actually, never mind.

Terra最終版の実生成

- **1-1** 店員に質問しかけたが、質問を取りやめる。
  - 模範：Actually, never mind.
- **1-2** 探し物を手伝ってと頼んだ後、頼みを取りやめて、見つけたと言う。
  - 模範：Actually, never mind. I found it.

## 2. I ended up staying home.

Terra最終版の実生成

- **2-1** 雨が降ったので、結局家にいたと言ってください。
  - 模範：I ended up staying home because it rained.
- **2-2** 予定していた場所には、結局行かなかったと言ってください。
  - 模範：I didn't end up going there.

## 3. I couldn't agree more.

手作業の合成例（実生成の品質証明ではありません）

- **3-1** 同僚の休憩の提案に「大賛成です」と返す
  - 模範：I couldn't agree more.
- **3-2** 安全が最優先だという意見に「大賛成。急ぐ必要はない」と返す
  - 模範：I couldn't agree more. We don't need to rush.

## 4. I figured it out.

手作業の合成例（実生成の品質証明ではありません）

- **4-1** 最終的に問題を解決できたと伝える
  - 模範：I finally figured out the problem.
- **4-2** 説明書を読んで機械を調べている。「どう動く仕組みなのか、まだ理解できない」と伝える
  - 模範：I can't figure out how it works yet.

## 5. I wish I had known.

手作業の合成例（実生成の品質証明ではありません）

- **5-1** もっと早く知っていればよかったと伝える
  - 模範：I wish I had known sooner.
- **5-2** 会議の前に確認していればよかったと言う
  - 模範：I wish I had checked before the meeting.

## 確認結果

利用者から「4-2だけ日本語からその英語を連想しにくい」との指摘あり。他9問については指摘なし。4-2は参照対象と調べて理解しようとする状況が欠けていたため、日本語の状況・発話内容を上記へ修正。修正版4-2の利用者による再確認は未実施。

単なる「わからない」からfigure outを唯一の正解として要求しない。I still do not understand how it works.などの自然な別解もあり得る。今回の模範は、登録したfigure outをその状況で使う例。英語母語話者による専門的評価を済ませたものではない。
