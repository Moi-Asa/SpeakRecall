# backend

FastAPI + Pydantic。DBとのやり取りはSupabaseのREST/RPCのみ。起動やモデル設定は `README.md` を参照
（冒頭の「DBやAPIキー不要」は初期の記述で、現在は認証とAI利用にSupabase・OpenAIの設定が必要）。

| ファイル | 役割 |
|---|---|
| `app/main.py` | APIルート。`create_app()` で各機能を登録 |
| `app/cloud.py` | `SupabaseGateway`。ログイン確認、α版の権限、REST/RPC、エラー変換、カード入力の型 |
| `app/phrases.py` | 教材の型と検証、OpenAI呼び出し `call_ai()` |
| `app/prompts.py` | プロンプト本文と版番号。文面を変えたら版番号も上げる |
| `app/material_worker.py` | 教材ジョブの処理。プロバイダーは再実行せず、DB確定だけ再試行する |
| `app/voice.py` `app/demo_voice.py` | 音声の文字起こしと評価、匿名デモ |
| `app/mcp.py` `app/conversation_capture.py` | ChatGPT連携。保存専用の独自OAuthトークン |
| `app/config.py` | 設定。`Settings` が `.env` を読む |

- 利用者向けエラーは `failure(status, code, message)`。プロバイダーやDBの生エラー、入力本文を返さない。
- 本人の操作は `user=` を渡してRLSを効かせる。`user` なしはservice roleなので、サーバー専用処理に限る。
- 音声・文字起こし・プロンプトはログやDBに残さない。
- OpenAI SDKの自動再試行は0。追加の呼び出しを増やさない。
- テストは外部通信をモックする。`tests/` に同名の観点があるか先に探す。
