# 英語で出題するカード（English to English）

2026-12-17。英語を入れたカードを、日本語を使わずに英語の設問で練習できるようにした。

## 決めたこと（本人）

- 設問は「言うことを英語で指示する」形。例: `I ended up staying home.` → *Tell a friend your plans changed and you stayed home in the end.*
- カードごとに選ぶ。英語を入れたときは「設問の言語」が出て、初期値は英語。日本語を入れたときは今までどおり。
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

## 未確認

- 実際のAIでの生成（有料のため未実行）。設問に答えが漏れないか、英語の長さの上限（設問100文字・場面80文字）に収まるかは、公開後に数件見て確かめる。
- iOSの実機での表示と声の判定。
