# 内容を変えない軽量化（2026-11-12）

## バックアップ

変更前のソース390ファイルをbackups/before-optimization-20261112-041159/source.zipへ保存。ZIPのCRCを検証し、manifest.jsonへSHA-256を記録した。秘密の.env、依存パッケージ、生成物、ユーザーデータは含めていない。実際の.envは変更していない。

## 変更内容

1. Webが実際に使うSupabase機能はauthのみ。公開exportのAuthClientを同じSDKから直接使用し、未使用のDB・Storage・Realtimeクライアントを本番バンドルから除外した。認証エンジン・SDKのバージョン・依存パッケージは変更していない。
2. 元のcreateClientと同じauth/v1 URL、プロジェクト別storageKey、ヘッダー、implicit flow、persistSession、autoRefreshToken、detectSessionInUrl、hasCustomAuthorizationHeader設定を維持。既存セッションの移行やログアウトは行わない。カードやAIとの通信は既存のアプリAPIを引き続き使用する。
3. キャッシュはJSONを読み取った後にもう一度文字列化・解析していた。同じカード検証・正規化関数を直接呼ぶよう共通化し、重いJSON往復をなくした。不正データ・重複IDの拒否と所有者確認は維持。
4. App初期化で同じローカルカードを2回読んでいた処理を1回にした。更新は既存の不変データ方式を維持し、移行元の内容を保持する。
5. ローカルstreak集計は日本時間の日付とカードが同じ間は再利用する。30秒ごとの時計更新だけで全履歴を集計し直さない。日本時間の日付変更とカード更新では再計算する。

UIの構成・文言・CSS・教材・出題・評価・利用上限は変更していない。App.css、index.css、uiEnglish.ts、教材生成・音声評価のプロンプト、SpeakingAnswer、nativeのReviewは変更前バックアップとバイト一致を確認した。

## 計測

同じ環境・設定でproduction buildを比較。KB表記は1,000 bytes。

| 対象 | 変更前 | 変更後 | 削減 |
| --- | ---: | ---: | ---: |
| 全JS（非圧縮） | 645,245 B | 535,697 B | 17.0% |
| 全JS（gzip level 9） | 194,354 B | 164,505 B | 15.4% |
| entry + 初期共有JS（非圧縮） | 565,316 B | 455,768 B | 19.4% |
| entry + 初期共有JS（gzip level 9） | 164,055 B | 134,216 B | 18.2% |

初期JSはindexとjsx-runtimeのチャンク合計。実ネットワークのウォーターフォール計測ではない。CSSや遅延読込、HTTPキャッシュ、サーバーの待機時間もあるため、起動時間全体がこの割合で短縮されるという意味ではない。

合成カード1,000枚・履歴20,000件（JSON約3.78MB）のキャッシュ読み込みを、ウォームアップ後に前後を交互に15回計測した。中央値は15.06ms→4.44ms（約70.5%減）。出力内容は一致。ネットワーク時間を含まず、端末・データ量によって効果は変わる。

ローカル計測記録: exports/optimization/before.json、after.json、cache-benchmark.json。

## 検証

- 元のcreateClientと軽量版を比較する認証テスト。設定・既存セッション読込・期限切れセッションの自動更新・OTP shouldCreateUser=false・パスワード認証・明示的更新・ログアウト・Google OAuth URL・認証イベントが一致。
- 比較は合成アカウントとモックfetchで行い、実際のメール送信・Google遷移・実アカウントの認証は行っていない。ブラウザーをまたいだログインやiPhone実機の確認は未実施。
- カードの旧JSON経由と新直接検証の結果、不正データ拒否、日本時間の日付境界でのstreak集計の一致を検証。
- Webのproduction build・lint、native typecheck成功。Web/DB342件・native26件、計368件の回帰テスト成功。
- 軽量版production previewで既存のログイン前画面・説明・招待条件・Google／メール操作が表示されることを確認。ユーザーカードやAIへのアクセスなし。

コード・設定はワークスペースに実装済み。push・公開反映は未実施。
