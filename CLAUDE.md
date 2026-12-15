# SpeakRecall

日本人学習者が英語フレーズを思い出して声に出す学習アプリ。招待制α版。Web版とiOS版がある。
返答・UI文言・記録は日本語。コードの識別子は英語。

## 構成

| 場所 | 内容 | 詳細 |
|---|---|---|
| `backend/` | FastAPI。AI呼び出し、教材ワーカー、音声評価、ChatGPT連携(MCP/OAuth) | `backend/CLAUDE.md` |
| `frontend/` | Web版。React 19 + Vite | `frontend/CLAUDE.md` |
| `mobile/` | iOS版。Expo SDK 58 / React Native | `mobile/CLAUDE.md` |
| `shared/` | Webとモバイルの共通ロジック。学習仕様は `shared/domain/` | 下記 |
| `supabase/migrations/` | DBスキーマ、RLS、利用枠・ジョブのSQL関数 | 下記 |
| `scripts/` | 検証・計測・公開準備 | 下記 |
| `docs/` | 現行の説明。`docs/records/` は過去の検証記録 | `docs/README.md` |
| `promo/` `animation-*/` `plugin-submission/` | 宣伝動画と申請資料。アプリ本体ではない | 各README |

検索や編集の対象外: `backups/` `exports/` `github-upload/` `node_modules/` `.venv/` `dist/`。
古いソースのコピーが大量にあるので、ここで見つけたコードを現行と取り違えない。

## 検証

```powershell
node scripts/check.mjs                # 全部
node scripts/check.mjs backend        # backend / web / mobile を選べる
```

コードを変えたら該当グループを、`shared/` を変えたら `web mobile` の両方を実行する。
`npx` は使わない（未導入の別パッケージを取得することがある）。導入済みのコマンドを、正しいフォルダで使う。

## 変えると影響が大きい仕様

- 音声評価はiOSだけ。音声は端末内で文字にし、文字だけを送る（Webの音声は2026-11-25に廃止）。
- 出題は1フレーズ最大4問、「言えた」が2回続いたら終了（習得済みは最初の1問で言えたら終了）。評価は「まだ／言えた」の2択。AI評価だけで履歴や習熟度を更新しない。
- 復習間隔は 1→3→7→14→30→60→120日。1回の復習で「まだ」が続いた数だけ戻る（1回→1段、2連続→2段、3連続以上→最初）。最後に2回続けて言えたら戻った段階の日数、そうでなければ翌日。習熟度は learning → practicing → mastering。
- 習熟度と間隔の規則は `shared/domain/mastery.ts`・`reviewSchedule.ts` と、SQLの
  `speakrecall_attempts_v3`（`supabase/migrations/20261129_review_intervals.sql`）の両方にある。片方だけ変えない。
- 表現の一致判定も `shared/domain/targetMatching.ts` と `backend/app/target_matching.py` の2か所にある。
- 日付の区切りは日本時間。
- 保存はUUIDで冪等。再送・二重タップ・アカウント切替中の応答を考慮した処理を外さない。
- 学習仕様、利用上限、プロンプト、権限は、依頼されたときだけ変える。

## 編集の決まり

- 共通ロジックは `shared/` を直す。`frontend/src/` には `shared/` を再公開するだけの1行ファイルがある。
- UI文言は日本語のまま `t('…')` に書き、英訳を `shared/uiEnglish.ts` に足す（日本語文字列がキー）。
- 色・余白・動きは `shared/designTokens.ts` を直し、`node scripts/generate_design_css.mjs` を実行する。
  `frontend/src/design-tokens.css` は生成物なので直接編集しない。
- 画面は黒地に白字。白く塗る面は「次に触る場所」だけ。説明文を足す前に、形・記号・動きで伝える（読み上げ用のラベルは残す）。
- iOSはApple純正部品（`@expo/ui`、NativeTabs）を優先し、ジェスチャーには必ずボタンなどの代替を残す。
- 1行が長いファイルがある。周辺を整形し直さず、必要な箇所だけ直す。
- 適用済みのSQLは書き換えず、新しいマイグレーションを足す。本番への適用は本人がSupabaseのSQL Editorで行う。
- 新しい文書は `docs/` に置く。ルートには増やさない。ログは `exports/` に出す。

## 触れてはいけないもの・先に確認するもの

- `.env` `.env.local` は読まない・書かない・表示しない。設定名は `.env.example` を見る。
- **ローカルのバックエンドを起動する前に確認する。** `backend/.env` の接続先とワーカー設定によっては、
  本番の教材ジョブを処理してAI料金が発生する。テストの実行にはサーバー起動は要らない。
- AIを呼ぶ `scripts/*.py` と `scripts/archive/*.py`（`*_live_smoke` `compare_*` `measure_*` `tune_*` `run_*` と一部の `check_*`）は有料。
- push、デプロイ、EASビルド、EAS Update、TestFlight提出、SQL適用、実ユーザーデータの変更は、依頼なしに行わない。

## Git

このフォルダが作業用リポジトリ（2026-11-24から）。`git` はPATHになく、GitHub Desktop同梱のものを使う。

```powershell
$git = (Get-ChildItem "$env:LOCALAPPDATA\GitHubDesktop\app-*\resources\app\git\cmd\git.exe" | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
& $git status --short
```

- コミットとpushは依頼されたときだけ行う。**mainへのpushはRenderの公開につながる。**
- `Documents\GitHub\SpeakRecall` は以前のクローン。そちらは編集せず、両方からpushしない。
- 履歴の書き換え、force push、`reset --hard`、`clean` はしない。
- `promo/` `animation-*/` `plugin-submission/` は追跡しない。版管理されないので、変更前にコピーを残す。

## 公開の流れ

1. `node scripts/check.mjs`
2. `python scripts/prepare_github.py` で秘密情報と履歴を検査する（`findings: []` を確認）。`github-upload/` にコピーもできるが、pushには使わない。
3. 依頼を受けてコミットし、pushする。RenderがmainからAPIとWebを公開する（`render.yaml`）。iOSは別途EASビルドが必要。

新しい種類のファイルを公開するときは、同スクリプトの `candidate()` に追加する。

## 報告

「テスト成功」「書き出し成功」「実機で確認」を区別し、未確認の項目は未確認と書く。
実機の結果をブラウザの結果で代用しない。
