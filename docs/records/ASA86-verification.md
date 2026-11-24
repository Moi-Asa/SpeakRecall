# ASA-86 デザインシステム統一

2026-11-21。実装・ローカル検証完了。GitHubプッシュ、本番デプロイ、TestFlight新ビルドの配布は未実施。

## 実装

- shared/designTokens.ts：背景・面・文字・境界・操作境界・押下・フォーカス・状態色、文字サイズ/行高、余白、角丸、最小44pxの操作領域を定義。
- frontend/src/design-tokens.css：上記から scripts/generate_design_css.mjs で生成。手編集せず `node scripts/generate_design_css.mjs` を実行する。生成結果の同期をテスト。
- モバイル共通Button / LinkButton / Field / SearchField / LoadingState / EmptyState / Notice / SheetとControlIconへ適用。押下、読み込み、無効、フォーカスを揃え、フォーカスでボタンの大きさが変わらないよう境界領域を予約。
- 通常の面・補助ボタンの余分な境界を減らし、入力欄は視認できる境界を保持。アイコン21px、タップ領域44px以上。大きなマイクは72pxを維持。
- Web版も同じ色・文字・角丸トークン、フォーカス、押下、エラー、reduced motionを適用。
- Review / Add Phrase / Phrasesと画面フレームへ適用。小画面だけ入力欄・問題文字/余白を調整。追加時の重複した説明を短縮し、音声エラー時の一般案内の重複を抑制。
- Perfect緑/Good黄/Bad赤、streak、学習ロジック、生成数・最大出題数・履歴・権限・音声上限、iOS Liquid Glassの判定は変更していない。

## 検証

- モバイル TypeScript検査成功。
- モバイル28テスト成功（既存26 + コントラスト/トークン同期2）。
- Web/DBテスト50件成功、Web build/lint成功、ビルド済みWebの秘密情報検査成功。
- 本文・補足・意味のある状態色は主要4面で4.5:1以上。入力境界・フォーカスは3:1以上。無効状態は対象外。
- React Native Webで390×844、320×568、768×1024、初期1280×720を確認。主要アイコン44×44、主ボタン48px、補助操作44px。Phrasesは横並びとデータ間余白なしを保持。
- Web既存の合成データfixtureで復習/応用、44px操作領域、Tabによるフォーカス表示を確認。
- 検証画像：exports/asa86/native-add-phone.jpg、native-phrases-phone.jpg、native-empty-phone.jpg、native-add-small.jpg、native-add-tablet.jpg、web-review-desktop.jpg。
- iOS用JS exportを実施。署名済みIPAやiPhoneのネイティブ描画の実機検証を代替しない。小画面・大きな文字・長文・エラー時は内容を隠さずスクロールできる既存の逃げ道を保持。

## バックアップと配布

変更前の対象ファイルは backups/asa86-20261121 に保存。既存のAPIキー・認証設定の変更を上書きしていない。
現在インストール済みTestFlightビルド3には今回のUI変更は含まれない。次回配布時は最新ソースでビルドし直す（以前のexports/asa72-20261121/build-sourceは今回のUIを未反映）。
