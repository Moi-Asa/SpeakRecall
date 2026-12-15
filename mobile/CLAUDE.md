# mobile

Expo Router（SDK 58）。開発機はWindowsで、Xcodeビルドはできない。実機用はEASクラウドで作る。

| 場所 | 役割 |
|---|---|
| `src/app/` | ルート。タブは `(tabs)/` の review / add / phrases |
| `src/features/` | 画面本体。`NativeApp` `Review` `Registration` `Phrases` `VoiceAnswer` |
| `src/components/` | 共通UI。`ui.tsx` に基本部品 |
| `src/lib/library.tsx` | カードの取得・保存・キャッシュ・デモ。書込は `serial()` で順番に処理 |
| `src/lib/` | 認証、API、音声、チェックポイント |

- `X.ios.tsx` と `X.tsx` は対で、propsを揃える。iOSはSwiftUI部品（`@expo/ui`）、Web等は代替表示。
  対象: `GlassButton` `GlassSheet` `PhraseList` `RatingChoices` `Segmented` `AnimatedSymbol` `LearningRing` `LightRing`。
- `SwiftSymbol.tsx` は `*.ios.tsx` からだけ読み込む（Webには対がない）。
- 音声はiOSの端末内認識だけ。録音や音声をサーバーへ送る処理を足さない。
- デモ（端末内のみ）と本番アカウントのデータを混ぜない。デモではAI生成をしない。
- Reduce Motion / Reduce Transparency / 大きな文字 / VoiceOver を考慮し、ジェスチャーには必ず代替操作を付ける。
- 光の色（`designTokens.celebration`）は復習完了画面だけ。状態や文字の色に使わない。
- ネイティブ依存を足すとOTA（EAS Update）では届かず、新しいTestFlightビルドが要る。そのときは `app.json` の `version` を上げる（`docs/release/OTA_UPDATE.md`）。
- Expo起動中に `npm ci` を実行しない（WindowsでEPERMになる）。
- `EXPO_PUBLIC_` 変数はアプリに埋め込まれる。秘密の値を入れない。
- 型検査・テスト・JS書き出しは実機確認の代わりにならない。
