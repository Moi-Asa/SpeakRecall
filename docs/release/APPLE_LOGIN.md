# Appleログイン

## iOS（必須の設定）

1. [Apple Developer](https://developer.apple.com/account/resources/identifiers/list) → App ID `com.moiasa.speakrecall` → 「Sign in with Apple」をONにする。
2. Supabase → Authentication → Providers → Apple を有効にし、Client IDsに `com.moiasa.speakrecall` を入れる。iOSだけなら秘密鍵は不要。
3. 新しいEASビルドを作る。権限が増えるため、プロビジョニングプロファイルの作り直しが必要になる。

アプリは純正ボタンとAppleの認証画面を使い、メールだけを求める。nonceはハッシュをAppleへ、元の値をSupabaseへ渡す。Expo Goでは署名元が違うため表示しない。

## Web（設定後に表示）

1. Apple DeveloperでServices IDを作り、戻り先に `https://<project>.supabase.co/auth/v1/callback` を登録する。
2. Sign in with Apple用の鍵（.p8）からclient secretを作る。**6か月ごとに作り直す。**
3. SupabaseのClient IDsは **Services IDを先頭**、その次に `com.moiasa.speakrecall` を並べる。
4. RenderのWebに `VITE_APPLE_LOGIN=true` を設定して公開し直す。
5. 公開前に、ボタンをAppleのデザイン規定（公式ロゴ）に合わせる。今は文字だけ。

鍵やsecretはリポジトリにもチャットにも置かない。

## 招待制との関係

- 同じメールアドレスなら、Supabaseが既存の利用者に自動で結び付ける。
- 「メールを非公開」を選ぶと別のアドレスになり、招待済みの利用者と一致しない。新規登録を止めている間はログインできず、「メールを共有」を案内する。

## アカウント削除のときの連携解除（コードは用意済み、鍵は未設定）

Appleでログインした人が削除するときは、Appleの確認画面を出し、一度だけ使える確認コード（5分で切れる）をサーバーへ送る。サーバーがAppleとの連携を解除してから、アカウントを消す。Appleのトークンは保存しない。

- 別のApple Accountで確認したとき、Appleにつながらないときは、何も消さずに知らせる。「Appleの連携を解除せずに削除」も選べる（削除を止めてはいけないため）。
- 鍵がまだないとき、Web、以前のビルドでは、削除だけを行う。iOSではiPhoneの設定から解除する方法を案内する。

### 鍵の設定（本人の操作）

1. Apple Developerの「Certificates, Identifiers & Profiles」→ Keys → ＋ で鍵を作る。「Sign in with Apple」を選び、主のApp IDに `com.moiasa.speakrecall` を指定する。
2. `.p8` を保存する。**ダウンロードは1回だけ。** Key IDと、Membershipの画面のTeam IDを控える。
3. RenderのAPI（speakrecall-api）の環境変数に入れる。`APPLE_TEAM_ID`、`APPLE_KEY_ID`、`APPLE_PRIVATE_KEY`（`.p8` の中身を、BEGINとENDの行も含めて全部）。
4. APIが起動し直したあと、Renderのログで `Sign in with Apple key:` の行を見る。`accepted` なら鍵は正しい。`rejected` はKey ID・Team ID・鍵の組み合わせ、`unreadable` は鍵の貼り付け方、`unknown` は通信などで判断できない。
5. 専用のテスト用アカウントで、iPhoneからAppleでログインして削除する。iPhoneの設定の「Appleでサインイン」からSpeakRecallが消えることを見る。

`.p8` は、リポジトリにもチャットにも置かない。なくしたら、Apple Developerで取り消して作り直す。この鍵から作る署名は毎回5分で切れるので、6か月ごとの作り直しは要らない（Webのログイン用のclient secretとは別）。

## App Store提出前に残る作業

- 上の鍵の設定と、実機での確認。
- 「メールを非公開」の利用者を受け入れるか決める。

公式資料: [Supabase](https://supabase.com/docs/guides/auth/social-login/auth-apple)、[Expo](https://docs.expo.dev/versions/latest/sdk/apple-authentication/)、[アカウント削除](https://developer.apple.com/support/offering-account-deletion-in-your-app)
