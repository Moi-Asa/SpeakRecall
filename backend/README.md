# SpeakRecall backend

FastAPI + Pydantic. No database or API credentials required.

## Windows / PowerShell

Run from the SpeakRecall folder:

```powershell
cd C:\Users\asahi\speakrecall\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Virtual environment activation is optional; these commands also work when PowerShell script execution is restricted.
Use requirements.txt instead for runtime dependencies only. requirements-lock.txt records the verified development environment.

- Health: http://127.0.0.1:8000/api/v1/health
- API docs: http://127.0.0.1:8000/docs
- Expected JSON: {"status":"healthy","service":"speakrecall-api"}

CORS_ORIGINS is a JSON array of exact frontend origins. localhost and 127.0.0.1 are different origins. Ports 5173 and 5174 are allowed by default. Restart the backend after editing .env. Keep real .env files and credentials out of Git.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

## Frontend connection check

Start the frontend separately with npm.cmd run dev, then open /health.html on its local URL (for example http://localhost:5173/health.html). Press Check connection to fetch the backend with the browser's CORS checks enabled.

The frontend uses http://127.0.0.1:8000 by default. To override it, copy frontend/.env.example to frontend/.env.local, set VITE_API_BASE_URL, and restart Vite. VITE_ variables are public; never put credentials in them.

## AI phrase generation (ASA-11)

Set OPENAI_API_KEY in backend/.env and restart Uvicorn. Never paste the key into frontend files or commit .env. OPENAI_EXPRESSION_MODEL defaults to gpt-6-luna for suggestions/classification; OPENAI_MATERIALS_MODEL defaults to gpt-6.1-terra for exercises. Reasoning effort is independently configurable with OPENAI_EXPRESSION_REASONING_EFFORT and OPENAI_MATERIALS_REASONING_EFFORT (both default none). Legacy OPENAI_MODEL is ignored. All configured models must support Responses API structured outputs.

POST /api/v1/phrases/generate accepts {"japanese":"もう一度言ってもらえますか？","context":"英会話レッスン"} and returns english, explanation, target_structure, sentence_practice (prompt/reference), and conversation_practice (context/partner/prompt/reference). Requests go from the backend to OpenAI; the API key never goes to the browser.

Timeout defaults to 20 seconds; output is limited to 3600 tokens. The in-memory global budget is 30 provider attempts per hour per server process, including failed attempts. It resets on restart; use one worker locally. This is an alpha cost guard, not a persistent per-user quota. No automatic retries are sent to the provider.

Tests replace the external provider with controlled responses and require no key. A live smoke test requires your backend key and API account credit.


## 初めて起動する場合（Windows）

1. PowerShellを開き、バックエンドを起動します。

```powershell
cd C:\Users\asahi\speakrecall\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

2. 別のPowerShellでフロントエンドを起動します。

```powershell
cd C:\Users\asahi\speakrecall\frontend
npm.cmd run dev
```

3. Viteが表示したURLをブラウザで開きます。
4. Add a phraseを押し、日本語と会話の状況を入力します。
5. Generate Englishを押すと、英文・説明・構文・瞬間英作文・会話問題が表示されます。
6. 英文を必要に応じて編集し、Save phraseで確定します。保存内容はこのブラウザのlocalStorageに残り、同じURLで開けば再読み込み後もPractice nowから練習できます。

OpenAI公式Python SDKのResponses APIとPydanticの型付き出力を使用しています。設定変更時はバックエンドを再起動してください。APIキーの値を画面やチャットに貼る必要はありません。



ASA-22: The response also includes variations: exactly three objects with prompt, reference, and structure. The backend validates count, distinct prompts/references, and consistent target_structure. All exercises are generated in one SDK call, with no automatic retry. Semantic grammar quality still depends on the AI output; users can inspect generated materials before saving.

## ASA-24: 表現確定後の教材生成

- POST /api/v1/phrases/suggest: Japanese/contextからmainとalternatives（最大3つ）だけを返す。応用問題は生成しない。
- POST /api/v1/phrases/materials: japanese/context/english（確定済み）から教材を生成。englishは入力と完全一致を検証する。
- practice_type: pattern / reaction / fixed_phrase / vocabulary。reactionとfixed_phraseでは、異なる状況で同じ英文を繰り返す教材を許可する。問題文の重複は許可しない。
- 既存の/generateは互換用に保持。新しい登録画面は/suggestと/materialsを利用する。

Python SDK・APIキー・モデル設定・タイムアウト・プロセス単位の呼び出し上限は共通です。新しいAPIを使う前にバックエンドを再起動してください（--reloadの場合は自動反映）。

## 教材の制約と検証

AIにはcontext（日本語の状況）、partner（相手の先行発言）、prompt（学習者への日本語の指示）、reference（学習者の返答）の役割を分けて指示します。

- reaction / fixed_phrase：瞬間英作文・応用3問・会話のすべてのreferenceが確定英文と一致することを検証（大小文字・句読点などを正規化）。
- pattern / vocabulary：target_formsに固定部分や語形を列挙し、元の英文とすべてのreferenceに対象表現が単語単位で含まれることを検証。
- 相手の発言とreferenceが同一なら拒否。
- 条件違反はinvalid_materialsエラー。応答やAPIキーの生値はエラーに含めず、自動再試行もしません。

語形・文字列の検証は、文法全体や意味・自然さの正しさの証明ではありません。AIへの役割と意味の指示を併用します。将来の意味評価は別機能です。

ASA-25: 新規/materialsのpracticeTypeはreaction/pattern/vocabularyの3分類のみ。targetExpressionと合わせて返します。SDKもこのスキーマで分類と問題3問を1回で生成します。旧/generateと旧localStorageのfixed_phraseは互換用として保持します。/suggestは分類・問題を含まない別スキーマで、SDK呼び出しは最大1回です。各操作に自動再試行はありません。
