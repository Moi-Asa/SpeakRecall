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

## App Store提出前に残る作業

- Appleは、アプリ内でのアカウント削除と、削除時のSign in with Appleトークンの失効を求めている。現在の削除は管理者への依頼制で、トークンの失効もしていない。
- 「メールを非公開」の利用者を受け入れるか決める。

公式資料: [Supabase](https://supabase.com/docs/guides/auth/social-login/auth-apple)、[Expo](https://docs.expo.dev/versions/latest/sdk/apple-authentication/)、[アカウント削除](https://developer.apple.com/support/offering-account-deletion-in-your-app)
