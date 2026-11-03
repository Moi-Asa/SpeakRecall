# ASA-27 動作確認

## 変更

- `src/App.tsx`: Today's Review、開始時に確定する復習キュー、進捗・完了画面。ホームの選択UIを削除。
- `src/reviewQueue.ts`: 日本時間の日単位判定、期限超過・今日・未練習・予定なしの旧カードを選択。ID重複排除。
- `src/MyPhrases.tsx`: 日本語・英語・場面の検索、20件ずつの一覧、編集・削除・予定を変更しない個別練習。
- `src/PracticeSession.tsx`: カード全体の完了時に最終評価を保存し、保存成功後に自動で次カードへ進行。エラー時は同一イベントIDで再試行。途中の回答では復習予定を変更しない。
- `src/phraseStorage.ts` / `src/cloudApi.ts` / `backend/app/main.py`: 未練習判定に使う情報を保持・取得。クラウドは既存の履歴件数を参照するためSQL移行は不要。
- `src/App.css`: 大きな開始ボタンとモバイル用一覧。

手動・AI登録直後のPractice nowは初回復習として扱います。My Phrasesからの個別練習・編集後の練習は復習予定を変更しません。カード中断時は未完了のまま残し、完了時だけ最終評価で次回日を決定します。履歴保存に失敗した場合は次カードへ進みません。

## 確認手順

1. ホームでToday's Reviewと件数・Start Practice・Add Phrase・My Phrasesを確認します。選択欄はありません。
2. Start Practiceを押し、1枚の練習を最後まで完了します。保存後、次カードが自動表示されます。
3. 次カードを途中で中断し、ホームで未完了分が残ることを確認します。
4. My Phrasesで検索し、Practiceから個別練習を完了します。ホームの件数・予定が変わらないことを確認します。
5. 今日の対象をすべて完了するとAll done!を表示します。ホームでYou're all caught up!となり開始ボタンが無効になります。
6. 新規カードを保存すると今日の対象に追加されます。登録直後のPractice nowで完了した場合は次回予定が設定されます。

`tests/review-fixture.html` は実ユーザーデータを変更しないメモリ保存の検証画面です。ネットワーク呼び出しを失敗させた状態で、連続練習・中断・個別練習を確認できます。

## 自動確認

frontendで `npm.cmd run build`、`npm.cmd run lint`、`node --test src/*.test.mjs tests/database.test.mjs` を実行します。JSTの15:00 UTC境界、同日中の未来時刻、明日以降、未練習、予定なし・不正日付、重複排除、完了後の除外・中断残件を検証します。バックエンドは `backend` で `.\.venv\Scripts\python.exe -m pytest -q` を実行します。

検証では実OpenAI APIを呼び出しません。通常の対象取得・出題・移動・履歴保存はAI呼び出しを含みません。AI教材の明示的な追加・再生成だけ従来どおり別操作です。
