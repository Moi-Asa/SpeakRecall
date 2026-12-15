# Appleの連携解除 2026-11-25

アカウント削除のときに、Sign in with Appleのトークンを失効させる。変更前は `backups/before-apple-revoke-20261125/`。使い方と鍵の設定は [APPLE_LOGIN.md](../release/APPLE_LOGIN.md)。

## 決めたこと

- 登録時にAppleのトークンを保存する方法と、削除時に確認コードを取り直す方法のうち、後者にした。秘密の保存が要らず、すでに登録した人にも使える。Appleの技術文書（TN3194）は登録時の保存を勧めており、削除時に取り直す方法は書かれていない。失効の説明には、確認コードからトークンを作れるとある。
- 解除できないときも削除は止めない（TN3194）。
- サーバーの依存に `PyJWT[crypto]` を追加した（署名にES256が要る）。

## 確認

`node scripts/check.mjs` 全項目成功。Appleの応答を模したテスト: 解除→削除の順、署名の中身、別のApple Account・期限切れ・失効の失敗で消さないこと、応答にコードやトークンが出ないこと、鍵がなくても削除できること。iOS用JSの書き出し成功。

## 未確認

実際のAppleとの通信、iPhoneの確認画面、本番での削除。

## 鍵の事前確認（2026-11-25追加）

本番の起動時に、存在しない確認コードをAppleに1回だけ問い合わせ、鍵が受け付けられたかを1語だけログに出す。鍵やコードは出さない。起動を遅らせず、失敗しても止めない。本番の結果は `accepted`（2026-11-25、本人がRenderのログで確認）。

## 公開

393f7b0 をpush（2026-11-25 20:40頃）。APIが新しい削除の受け口で動き、未ログインの要求を拒否すること（401）、`/health` `/ready` が200であること、Webの新しい文言を本番で確認した。

出典（2026-11-25に参照、JSON形式の本文）: [失効](https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens)、[トークン](https://developer.apple.com/documentation/signinwithapplerestapi/generate-and-validate-tokens)、[TN3194](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple)
