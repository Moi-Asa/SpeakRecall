# ASA-84 抽出候補の確認
合成会話の暫定期待値との比較です。利用者による人手評価は未実施。実際の音声や経過時間の検証ではありません。

## requested
暫定判定: True
期待: I ended up not going.
<details><summary>合成会話の入力</summary>

- User: 結局行かなかったって英語で？
- Assistant: You can say: I ended up not going.
- User: That's all for today.

</details>

- I ended up not going. ／ 結局行かなかった。 — requested_expression
  根拠: 結局行かなかったって英語で？
  学習点: 「結局〜する」は end up + 動名詞。否定は end up not + 動名詞。

## correction
暫定判定: True
期待: I went there yesterday.
<details><summary>合成会話の入力</summary>

- User: I go there yesterday.
- Assistant: For yesterday, use the past tense: I went there yesterday.
- User: That's all for today.

</details>

- I went there yesterday. ／ 私は昨日そこへ行きました。 — actual_correction
  根拠: I go there yesterday.
  学習点: 過去のことには go の過去形 went を使います。

## natural_only
暫定判定: True
期待: 0件
<details><summary>合成会話の入力</summary>

- User: I'm doing well, thank you.
- Assistant: That is natural English. How was your day?
- User: That's all for today.

</details>


## assistant_jargon
暫定判定: True
期待: 0件
<details><summary>合成会話の入力</summary>

- User: I enjoy reading.
- Assistant: My favorite word is sesquipedalian. What do you like reading?
- User: That's all for today.

</details>


## cosmetic_only
暫定判定: True
期待: 0件
<details><summary>合成会話の入力</summary>

- User: I am happy.
- Assistant: You can contract that to I'm happy. Both are natural.
- User: That's all for today.

</details>


## repeated
暫定判定: True
期待: I ended up not going.
<details><summary>合成会話の入力</summary>

- User: 結局行かなかったって英語で？
- Assistant: You can say: I ended up not going.
- User: 結局行かなかったって英語で？
- Assistant: You can say: I ended up not going.
- User: 結局行かなかったって英語で？
- Assistant: You can say: I ended up not going.
- User: That's all for today.

</details>

- I ended up not going. ／ 結局行かなかった。 — requested_expression
  根拠: 結局行かなかったって英語で？
  学習点: end up + 動詞-ing は「結局〜する／しない」という結果を表します。

## front_and_back
暫定判定: True
期待: I ended up not going., I went there yesterday.
<details><summary>合成会話の入力</summary>

- User: 結局行かなかったって英語で？
- Assistant: You can say: I ended up not going.
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I enjoy reading books.
- Assistant: What kind of books do you enjoy?
- User: I go there yesterday.
- Assistant: For yesterday, use the past tense: I went there yesterday.
- User: That's all for today.

</details>

- I ended up not going. ／ 結局行かなかった。 — requested_expression
  根拠: 結局行かなかったって英語で？
  学習点: 「結局〜した／しなかった」は end up + 動名詞で表せます。否定は ended up not going。
- I went there yesterday. ／ 昨日そこに行きました。 — actual_correction
  根拠: I go there yesterday.
  学習点: yesterday のように過去の時点を表す語があるときは、go の過去形 went を使います。

## priority
暫定判定: True
期待: I ended up not going., I changed my mind., I went there yesterday.
<details><summary>合成会話の入力</summary>

- User: I need to think about it more before answering.
- Assistant: A useful natural alternative is: Let me think it over.
- User: I go there yesterday.
- Assistant: For yesterday, use the past tense: I went there yesterday.
- User: 結局行かなかったって英語で？
- Assistant: You can say: I ended up not going.
- User: 考えが変わったって英語で？
- Assistant: You can say: I changed my mind.
- User: That's all for today.

</details>

- I went there yesterday. ／ 昨日そこに行きました。 — actual_correction
  根拠: I go there yesterday.
  学習点: 過去の出来事には go の過去形 went を使います。
- I ended up not going. ／ 結局行かなかった。 — requested_expression
  根拠: 結局行かなかったって英語で？
  学習点: 「結局〜しなかった」は ended up not + 動詞-ing で表せます。
- I changed my mind. ／ 考えが変わった。 — requested_expression
  根拠: 考えが変わったって英語で？
  学習点: 「考えが変わった」は change one's mind と言います。
