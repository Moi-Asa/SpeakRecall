# App内課金（1.1）の計画

2026-12-01。本人の決定: Appleと直接つなぐ（外部の課金サービスは使わない）、月額と年額の2つ（2026-12-02に月額900円・年額9,000円へ変更。App Storeの価格が100円単位のため）。売るのはiOSだけで、購入した人はWebでもPro。

## 先に本人がやること（App Store Connect）

1. 「ビジネス」（契約／税金／口座情報）で**有料Appの契約**に同意し、銀行口座と税の情報を入れる。これが済まないと、課金のテストもできない。
2. **App Store Small Business Program** に申し込む（手数料15%の前提。PRICING.mdの試算はこれが前提）。
3. **特定商取引法に基づく表記**を用意する（販売者名、連絡先、価格、解約方法など）。紹介ページに載せる文は案を作る。
4. 「サブスクリプション」で**サブスクリプショングループ**「SpeakRecall Pro」を作り、2つの商品を作る。
   - 月額: `com.moiasa.speakrecall.pro.monthly`（900円）
   - 年額: `com.moiasa.speakrecall.pro.yearly`（9,000円）
5. **App Store Server Notifications V2** のURLに、サーバーの受け口（下記）を入れる（本番とSandboxの両方）。
6. App Store Connect APIの**アプリ内課金用のキー**を作る（サーバーが購入を問い合わせるため）。値はRenderだけに入れる。

## 作るもの

| 場所 | 内容 |
|---|---|
| iOS | StoreKit 2（`expo-iap` などのネイティブ部品）。新しいネイティブ部品なので **1.1.0の新しいビルド**が要る。購入画面、購入の復元、解約方法の案内（Appleの管理画面へ）。入口は、カードの枠を使い切ったとき・音声の回数を使い切ったとき・アカウント画面の3か所（復習の途中では出さない） |
| サーバー | 購入の確認（Appleの署名つき取引を、Appleのルート証明書まで検証）。`appAccountToken` に利用者のIDを入れて、取引と利用者を結ぶ。Appleからの通知（更新・解約・返金・期限切れ）で `profiles.plan` を変える |
| データベース | 購入の記録（取引ID、商品、期限、状態）の表と、プランを変える関数。期限が切れたらFreeに戻す。二重の通知でも結果が同じになるようにする |
| Web | Proの表示だけ（Webでは売らない） |
| 文書 | 利用規約・プライバシーの更新、特定商取引法の表記、自動更新の説明（3.1.2） |

APIキーの振り分け（docs/business/AI_COST.md）は `profiles.plan` を見ているので、そのまま効く。

## 決まっていないこと

- （月額900円・年額9,000円に決定、2026-12-02）
- 無料体験は付けない（今回の選択）
- Proの人数が増えたときの `PRO_MONTHLY_BUDGET_USD`

## 注意

- 1.0.0の審査中は、EAS Updateで新しい機能を足さない（2.5.2）。課金は1.1.0のビルドとして審査に出す。
- 本番で課金を試すときはSandboxのテスト用アカウントを使う。本人のカードで買わない。

## できたもの（2026-12-02、未コミット・未公開）

| 場所 | ファイル |
|---|---|
| データベース | `supabase/migrations/20261202_app_store_subscriptions.sql`（購入の記録、`profiles.manual_pro`、プランの切り替え、期限切れの処理、状態の取得）。テスト `frontend/tests/app-store-subscriptions-database.test.mjs` |
| サーバー | `backend/app/app_store.py`。`POST /api/v1/purchases/app-store`（アプリからの署名つき取引）、`POST /api/v1/app-store/notifications`（Appleからの通知V2）、`GET /api/v1/purchases/status`。15分ごとに期限切れを処理。Apple公式 `app-store-server-library==3.1.2`。テスト `backend/tests/test_app_store.py` |
| iOS | `expo-iap@6.7.0`（`app.json` のプラグイン）、`mobile/src/lib/store.ios.ts`、`ProPanel.tsx`（アカウント → SpeakRecall Pro）、枠を使い切ったときの「Proにする」。**版を1.1.0に上げた** |
| 文書 | `docs/business/IAP_LEGAL_DRAFT.md`（規約・プライバシー・特定商取引法の案） |

## 公開までの順番

1. 本人: 有料Appの契約、口座・税、Small Business Program。商品2つを作る。
2. （済）AppleのルートCA証明書 G3・G2 を apple.com から取得し `backend/app/apple_certs/` に置いた（2026-12-02、本人の許可。G3のSHA-256はテストで確認）。
3. SQLを適用する（`20261202_app_store_subscriptions.sql`）。今Proの人は `manual_pro` になり、Proのまま残る。
4. 文案を承認し、公開ページを直す。
5. push。Renderに `APP_STORE_ENABLED=true`。App Store Connectの通知URLに `https://speakrecall-api.onrender.com/api/v1/app-store/notifications`（本番・Sandbox）。
6. 1.1.0をEASでビルドし、TestFlightのSandboxで購入・復元・解約・期限切れを試す。
7. 1.1.0を、課金の商品と一緒に審査に出す。

## 注意: EAS Update

`app.json` の版を1.1.0にしたので、この状態から出すEAS Updateは**1.1.0のビルドにしか届かない**。1.0.0（審査中・公開後）に直しを届けるときは、1.0.0のコミットから出す。

2026-12-15に、1.1.0を審査に出したあとの版として `app.json` を**1.1.1**に上げた。これ以降mainから出すEAS Updateは1.1.1のビルドにしか届かない。1.1.0に直しを届けるときは、1.1.1に上げる前のコミット（f741c09）から出す。

2026-12-17に `app.json` を**1.2.0**に上げ、ビルド19を作る。中身は945e2ccまでのUpdate（言い換えセット、長い問題を縮める表示）と同じ。これ以降mainから出すEAS Updateは1.2.0のビルドにしか届かない。1.1.1（ビルド18、配信中）に直しを届けるときは、1.2.0に上げる前のコミット（945e2cc）から出すか、`app.json` を一時的に1.1.1に戻して出す。

## 進み具合（2026-12-02）

- コミット06d6d04をpush（サーバーの課金は `APP_STORE_ENABLED` が未設定のためオフ）。
- 本人がSQL `20261202_app_store_subscriptions.sql` を適用（本人の報告）。
- 1.1.0（ビルド16）をEASでビルドし、TestFlightへ提出（submission ce84aa77-fdfa-4f59-9782-688e563886ad）。実機での購入画面・Sandboxでの購入は未確認。

## 1.1.0の公開と同時にやること（2026-12-03、本人の決定）

新しい無料枠（月5枚・音声1日3回、登録から7日間は月15枚・1日10回）は、1.1.0の公開と同時に始める。先に始めると、審査中の1.0.0では枠を使い切った人がProを買えない。

1. SQL `supabase/migrations/20261203_free_limits.sql` を適用する（適用した瞬間に全員に効く）。
2. `python scripts/release_1_1_pages.py --date 2026年12月◯日 --seller "（氏名）"` を実行し、`node scripts/check.mjs web` のあとpushする。紹介ページのよくある質問（新しい枠とPro）、利用規約の第3条の2、プライバシーの購入の項目、特定商取引法のページ（新規）を一度に直す。文は2026-12-03に本人が承認。氏名は `exports/release-1.1/seller.txt`（Gitに入れない）。
3. 下見は `--out exports/release-1.1/preview` で書き出して見る（2026-12-03に一度確認済み）。

購入画面（1.1.0）のバーは、すでに5枚・3回で表示する。1.1.0のTestFlightでは、SQLを適用するまでサーバーの枠は15枚・10回のまま。

## Proの入口（2026-12-03、本人の依頼）

Proで外れる上限に当たったとき、Proの画面を自動で開く（その上限ごとに起動中1回。2回目からはメッセージの下の「Proにする」）。対象は、月のAIカード（`monthly_quota`）、1日の音声（`voice_quota`）、Free全体のカード・英訳候補の上限（`service_quota`）、Freeの予算（`free_ai_budget`）。追加の画面では、今月の枠を使い切っていれば、操作の前から「Proにする」を出す。Proの人には出さない（`speakrecall_usage` の `plan`。20261203の適用後に入る）。アカウント画面の「SpeakRecall Pro」はいつでも開ける。

## TestFlightでの購入の確認（2026-12-02、本人の操作）

`APP_STORE_ENABLED=true` と通知URLの設定後、TestFlightの1.1.0（16）で、manual_proでない別のアカウントが月額を購入。DBに `plan=pro, manual_pro=false, environment=Sandbox, product=pro.monthly, status=active, auto_renew=true`、期限は購入の約1日後（TestFlightの更新は1日ごと）。Appleの署名の確認と、アカウントへの結びつけまでは本番で動いた。更新・自動更新の停止・期限切れ・復元の通知は未確認。
- 同日、iPhoneの設定で自動更新を止めた。約3分後に `auto_renew=false`（plan=pro, status=activeのまま）。Appleのサーバー通知（Sandbox）が届き、署名の確認と反映まで動いた。期限（2026-12-03 16:07）の後にFreeへ戻るかは未確認。

## Web版の流入元（UTM）の記録（2026-12-03、本人の依頼）

Web版はページを開いたときに `utm_source / utm_medium / utm_campaign / utm_content / utm_term` と `from` をブラウザに保存し（最初の1回、30日）、新しいアカウントで利用が確認できたときに一度だけ `POST /api/v1/signup-source` へ送る。サーバーは本人のセッションで `speakrecall_record_signup_source` を呼び、登録から2日以内のアカウントだけ記録する。メールアドレスや長い数字に見える値は捨てる。集計は `select * from public.speakrecall_signup_source_report();`（購入した人数・今Proの人数つき）。SQLは `supabase/migrations/20261204_signup_sources.sql`。プライバシーの文は本人が承認（2026-12-03）。iOSはApp Storeを通るため人ごとの記録はできず、App Store Connectのキャンペーンリンクで見る。
