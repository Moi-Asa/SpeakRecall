# frontend

React 19 + Vite。状態と画面切替は `src/App.tsx` に集約（ルーターなし、`screen` で切替）。

| ファイル | 役割 |
|---|---|
| `src/App.tsx` | ログイン、ライブラリ取得、保存、画面切替 |
| `src/PhraseRegistration.tsx` | フレーズ追加 |
| `src/ReviewDeck.tsx` `src/PracticeSession.tsx` | 復習と個別練習 |
| `src/MyPhrases.tsx` `src/PhraseDetail.tsx` | 一覧と詳細 |
| `src/WebVoiceAnswer.tsx` `src/webAudio.ts` | 音声回答 |
| `src/cloudApi.ts` `src/api.ts` `src/voiceApi.ts` | API通信 |
| `src/auth.ts` `src/browserAuth.ts` `src/authSession.ts` | 認証 |
| `src/McpConsent.tsx` `src/CapturePreferenceSettings.tsx` | ChatGPT連携の同意と設定 |

- `src/practiceModel.ts` などの1行ファイルは `shared/domain/` の再公開。実体を直す。
- Supabase SDKは認証だけに使う。データは必ずバックエンドAPIを通す。
- 非同期処理の後は、開始時の所有者と現在のログインが同じか確認してから状態を更新する（既存の `actor.current` の形）。
- `import` は `.ts` 付きのものがある。`node --test` が直接読むためで、外さない。
- テストは `src/*.test.mjs` と `tests/*.test.mjs`。DBテストはPGliteで実際のマイグレーションを流す。
- 画面確認は `tests/*-fixture.html`。通信せず合成データで開ける。本番ビルドには含まれない。
- `VITE_` 変数は公開される。秘密の値を入れない。
