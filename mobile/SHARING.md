# ASA-69 共有範囲の棚卸し

|既存箇所|判断|今回の扱い|
|---|---|---|
|frontend/src/auth.ts の公開キー判定|プラットフォームに依存しない|shared/publicConfig.tsへ抽出しWeb/Native両方で利用|
|cloudApi.ts の利用枠・利用権限型|APIの共通契約|shared/apiContract.tsへ抽出|
|FastAPI /api/v1/bootstrap|ユーザーJWTとRLSを既に利用|既存エンドポイントをNativeから読む。バックエンド変更なし|
|cloudApi.tsのfetch・Vite環境変数・セッション供給|ランタイム依存|Native用アダプターを別作成。必要なヘルスチェックと認証済み取得のみ|
|practiceModel/mastery/reviewSchedule/grammar等|純粋ロジックが多く共有候補|このIssueは基盤のみ。画面移植のIssueで型と依存を整理して段階的に共有|
|phraseStorage/practiceSessionStorage/libraryCache|localStorage依存|直接流用しない。Nativeの学習データ保持は移植Issueで設計|
|WebのGoogleログイン|ブラウザoriginとリダイレクト依存|NativeのPKCE＋独自スキームへ。Webの認証方式は維持|
|WebのCSS/HTML/RowActions/dialog|DOM依存|React NativeのView/Text/Pressable/ScrollViewで初期確認画面を新規作成|
|AI生成・検証・ジョブ・利用枠|サーバー側に維持|NativeへOpenAIキーやサービスキーを渡さない|
|Supabase DB/RLS・招待制|共通基盤|既存の権限を変更しない|

独立したmobile/package-lock.jsonを持ち、WebのReact/依存とは混ぜていません。sharedは依存を持たないTypeScriptと型のみ。Metro/Viteはこの共有フォルダへ限定してアクセスします。
