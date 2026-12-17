# 英語で出題するカード（English to English）

2026-12-17。英語を入れたカードを、日本語を使わずに英語の設問で練習できるようにした。

## 決めたこと（本人）

- 設問は「言うことを英語で指示する」形。例: `I ended up staying home.` → *Tell a friend your plans changed and you stayed home in the end.*
- カードごとに選ぶ。英語を入れたときは「設問の言語」が出る。初期値は日本語（今までどおり）。日本語を入れたときは今までどおり。
- 表現の説明（表現のポイント、コアイメージ、使い方）も英語にする。

## 仕組み

| 段階 | 日本語のカード（今まで） | 英語のカード |
|---|---|---|
| 設問を作る | `POST /api/v1/phrases/japanese-prompt` | `POST /api/v1/phrases/english-prompt`（`english_prompt_v1`）。答えの英文が入った設問は返さない |
| 保存 | `cards/ai` | 同じ。`prompt_language: "en"` を付ける（日本語のカードには付けないので、再送の同一判定は変わらない） |
| 教材（応用5問・会話2問） | `exercise_v15_compact` | 同じプロンプトの末尾に `english_only_v1` を足す。設問・場面・説明に日本語が入ったら作り直し扱い。できた教材に `promptLanguage: "en"` が付く |
| 声の判定（iOS） | 日本語で指摘 | 設問が英語なら、指摘・直し方・ニュアンスも英語 |

- DBの形は変えていない。英語の設問は `cards.japanese` 列にそのまま入る。SQLの適用は不要。
- 画面では `shared/domain/registrationLanguage.ts` の `cardPromptLanguage()` で判断する（教材の `promptLanguage`、なければ設問に日本語が含まれるか）。
- 手動登録とChatGPT連携からの保存は今までどおり日本語の設問。

## 言い換えカード（2026-12-17 追加）

英語を入れたときの「設問の言語」に「言い換え」を足した。英語の設問と同じ流れで、設問の形だけが違う。

- 設問は `Rephrase: "<同じ意味の別の英文>"`。例: `I ended up staying home.` → *Rephrase: "In the end, I didn't go out. I just stayed at home."*
- 設問: `/english-prompt` に `prompt_language: "paraphrase"`（`paraphrase_prompt_v1`）。元の英文や覚えたい表現が入っていたら作り直し扱い。
- 教材: `english_only_v1` の後ろに `paraphrase_only_v1` を足し、応用5問・会話2問もすべて言い換えの形にする。教材とカードには `promptLanguage: "paraphrase"`。
- 説明と声の判定は英語のカードと同じく英語。

## 言い換えのレベル（2026-12-17 追加）

言い換えのカードは、作るときにレベルを選ぶ。覚える表現は変わらず、設問・応用問題・会話の難しさと文体が変わる。

| レベル | 想定 | 設問の元の英文 | 言い換えの種類 | 会話 |
|---|---|---|---|---|
| B1・日常（初期値） | IELTS 4.5〜5 | 6〜12語、よく使う2,000語、日常の話題 | 単語を入れ替える。文の形は同じ | 日常の場面 |
| B2・IELTS 6 | IELTS 5.5〜6.5 | 10〜18語、やや改まった文。関係詞・受け身・条件文 | 単語と文の一部を変える（語順、能動↔受け身） | IELTS Speaking Part 1〜2 |
| C1・IELTS 7+ | IELTS 7以上 | 14〜22語のアカデミックな文。名詞化、It is often argued that… | 文法の形を変える（名詞↔動詞、主語の入れ替え） | IELTS Speaking Part 3 |

- プロンプトは `backend/app/prompts.py` の `PARAPHRASE_LEVELS`（`paraphrase_level_v1`）。各レベルに話題、語の量、文の形、例を書き、答える前に4点（そのレベルの人が辞書なしで読めるか／話題・文体・形が合うか／同じ意味か／答えが入っていないか）を自分で確かめさせる。
- レベルは `paraphrase_level`（`b1` `b2` `c1`）として、設問・教材・保存ジョブに渡り、教材に `paraphraseLevel` が残る。レベルのない言い換えカードは、今までどおりのプロンプトのまま。
- **単語の格上げ**（`paraphrase_level_v2`）: 覚える表現が1語か短い組み合わせ（crucial, mitigate, a significant proportion of など）のときは、どのレベルでも設問の該当部分をB1の易しい言葉（very important, make less bad, a big part of）で書き、それを難しい単語に言い換えさせる。設問に別の難しい類義語（crucialに対するvitalなど）は入れない。説明には、どの易しい言葉を置き換えたかを書く。
- 設問は今までどおり100文字まで。C1の長い文が入りきらないときは、AIの応答が検証で落ちて作り直しになる。

## 単語だけを登録したとき（2026-12-17 追加）

英語のカードと言い換えのカードで、主語と動詞のない単語や短い句（crucial, mitigate, a significant proportion of）だけを登録したときは、メインの設問を「単語の説明」にする。登録した英語は変えず、答えはその単語のまま。

- 設問: `Say the word that means: "extremely important, because what happens next depends on it (formal)"` → crucial
- 説明は学習者向け辞書のようにB1の言葉で書き、必要なら改まった語かどうかや典型的な使い方を添える。単語そのもの、同じ語族（crucially）、別の難しい類義語（vital）は入れない。
- 表現の説明には、よく使う形を1つ（crucial for/to: Sleep is crucial for memory.）。
- 応用5問・会話2問は今までどおり文で出題するので、文の中で使う練習もできる。
- 版: `english_prompt_v3` `paraphrase_prompt_v3` `english_only_v3` `paraphrase_only_v2` `paraphrase_level_v4`。2語以上は `Say the phrase that means:`。

## 単語とフレーズの分け方（2026-12-17 追加）

データは分けない。カードは1つの一覧のままで、復習間隔と習熟度も共通。見る場所と復習で絞り込むだけ。

- 判定は `shared/phraseLibrary.ts` の `cardKind()`。AIの練習タイプが `vocabulary` なら単語、それ以外の練習タイプならフレーズ。練習タイプがない（手動登録・教材の準備中）ときは、英語が2語以下なら単語。
- フレーズ一覧: 絞り込みに「単語とフレーズ / 単語 / フレーズ」を足した（iOSは右上のメニュー、Webは絞り込みボタン）。
- 復習: 今日の対象に単語とフレーズが混ざっているときだけ、上に「すべて / 単語 / フレーズ」と件数が出る。片方だけ終えると「残りN件を復習」が出る。選ばなかった種類は期限が来たまま残る。

## 未確認

- 実際のAIでの生成（有料のため未実行）。設問に答えが漏れないか、英語の長さの上限（設問100文字・場面80文字）に収まるかは、公開後に数件見て確かめる。
- iOSの実機での表示と声の判定。
