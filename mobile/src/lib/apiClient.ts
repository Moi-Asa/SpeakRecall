import { parseParaphraseSet } from "../../../shared/domain/paraphraseSet.ts";
import type { ApiBootstrap } from "../../../shared/apiContract.ts";
import type {
  StoredPhrase,
  PhraseDraft,
  SavedAttempt,
} from "../../../shared/domain/phraseStorage.ts";
import type { ExpressionSuggestions } from "../../../shared/domain/apiTypes.ts";
import { normalizeCard, cardBody } from "../../../shared/domain/cardWire.ts";
import { capturePreference } from "../../../shared/capturePreference.ts";
import type { LearningStats } from "../../../shared/domain/learningStats.ts";
import type { VoiceAccess, VoiceAssessment, DemoVoiceQuestion } from "../../../shared/voice.ts";
export type NativeSession = { accessToken: string; owner: string };
export type Bootstrap = ApiBootstrap<Record<string, any>>;
export class NativeApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function createNativeApi(
  base: string,
  session: () => Promise<NativeSession | null>,
  fetcher: typeof fetch = fetch,
  consent: () => Promise<void> = async () => {},
) {
  const root = base.replace(/\/$/, "");
  async function request<T>(
    path: string,
    authenticated: boolean,
    signal?: AbortSignal,
    method = "GET",
    body?: object,
    jobId?: string,
  ): Promise<T> {
    const current = authenticated ? await session() : null;
    if (authenticated && !current) throw new Error("ログインしてください。");
    const controller = new AbortController(),
      cancel = () => controller.abort(),
      timer = setTimeout(cancel, 65000);
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });
    try {
      const response = await fetcher(root + "/api/v1/" + path, {
        method,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(current
            ? { Authorization: `Bearer ${current.accessToken}` }
            : {}),
          ...(jobId ? { "X-Generation-Id": jobId } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await response.json().catch(() => null);
      if (current) {
        const next = await session();
        if (!next || next.owner !== current.owner)
          throw new Error("アカウントが切り替わりました。");
      }
      if (!response.ok) {
        const code =
          typeof data?.detail?.code === "string" &&
          /^[a-z_]{1,60}$/.test(data.detail.code)
            ? data.detail.code
            : undefined;
        const messages: Record<string, string> = {
          voice_provider_auth:'音声認識のAPIキーが無効です。管理者に設定更新を依頼してください。通常の復習は続けられます。',
          voice_provider_limit:'音声認識サービスの利用枠に達しています。通常の復習は続けられます。',
          voice_upload_timeout:'音声の送信に時間がかかっています。接続を確認するか通常の復習へ戻れます。',
          voice_input_too_large:'音声・回答が長すぎます。短くしてお試しください。',
          voice_pro_required:
            "音声・AI評価は今は使えません。通常の復習は続けられます。",
          voice_quota:
            "今日の音声評価の上限に達しました。明日また使えます。通常の復習は続けられます。",
          voice_budget:
            "音声・AI評価を現在利用できません。通常の復習は続けられます。",
          voice_rate_limit:
            "音声の操作が集中しています。少し待ってからお試しください。",
          voice_request_used:
            "この送信は処理済みです。再録音または英文を編集してからお試しください。",
          voice_busy: "音声を処理中です。少し待ってから再試行してください。",
          voice_provider_failed:
            "音声・AI評価を完了できません。再試行するか通常の復習へ戻れます。",
          invalid_audio:
            "録音を確認できません。15秒以内で録音し直してください。",
          service_quota:
            "今月のAI作成の受付を終了しました。手動登録と復習は引き続き利用できます。",
          free_ai_budget: "現在、無料プランのAI機能の利用上限に達しています。保存済みのカードは引き続き復習できます。",
          pro_ai_budget: "AI機能の利用が一時的に集中しています。保存済みのカードは引き続き復習できます。",
          provider_unavailable: "AIに接続できませんでした。しばらくしてからお試しください。",
          ai_budget_unavailable: "AIの利用状況を確認できませんでした。しばらくしてからお試しください。",
          monthly_quota:
            "今月のAI枠を使い切りました。手動登録と復習は利用できます。",
          regeneration_limit: "この教材の再試行上限に達しました。",
          generation_busy: "この教材は準備中です。",
          request_rate_limit:
            "操作が集中しています。少し待ってからお試しください。",
          invalid_materials:
            "教材を作成できませんでした。入力は保持しています。",
          generation_timeout:
            "生成に時間がかかっています。入力を保持したまま再試行できます。",
          apple_revoke_failed: "Appleとの連携を解除できませんでした。もう一度お試しください。",
          apple_account_mismatch: "ログインに使ったApple Accountで確認してください。",
          event_conflict: "保存済みの履歴と中断位置が一致していません。",
          practice_update_required: "学習履歴の設定更新が必要です。",
          store_not_configured: "購入の確認を準備しています。しばらくしてからお試しください。",
          store_unavailable: "購入を反映できませんでした。しばらくしてから「購入を復元」をお試しください。",
          invalid_purchase: "購入を確認できませんでした。しばらくしてから「購入を復元」をお試しください。",
          purchase_other_account: "この購入は別のSpeakRecallアカウントで使われています。そのアカウントでログインしてください。",
        };
        throw new NativeApiError(
          messages[code ?? ""] ??
            (response.status === 401
              ? "ログインし直してください。"
              : response.status === 403
                ? "このアカウントでは、まだ利用できません。別のアカウントでログインしてください。"
                : `APIに接続できませんでした（HTTP ${response.status}）。`),
          response.status,
          code,
        );
      }
      return data;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }
  const encoded = (id: string) => encodeURIComponent(id);
  /** Nothing the learner wrote or said is sent to the AI before the account agrees. */
  const ai = async <T>(send: () => Promise<T>) => {
    await consent();
    return send();
  };
  return {
    demoVoiceAccess: (signal?: AbortSignal) => request<VoiceAccess>('demo/voice/access', false, signal),
    demoEvaluateVoice: (id:string,transcript:string,question:DemoVoiceQuestion,signal?:AbortSignal) => ai(()=>request<VoiceAssessment>('demo/voice/evaluations',false,signal,'POST',{request_id:id,exercise_id:'demo',transcript,question})),
    voiceAccess: (signal?: AbortSignal) =>
      request<VoiceAccess>("review/voice/access", true, signal),
    evaluateVoice: (
      cardId: string,
      exerciseId: string,
      id: string,
      transcript: string,
      signal?: AbortSignal,
    ) =>
      ai(() => request<VoiceAssessment>(
        `cards/${encoded(cardId)}/voice/evaluations`,
        true,
        signal,
        "POST",
        { request_id: id, exercise_id: exerciseId, transcript },
      )),
    /** The server checks Apple's signature before any plan changes; the app never sets its own plan. */
    purchaseStatus: (signal?: AbortSignal) => request<StoreStatus>('purchases/status',true,signal),
    verifyPurchase: (signedTransaction: string) => request<StoreStatus>('purchases/app-store',true,undefined,'POST',{signed_transaction:signedTransaction}),
    capturePreference: async (signal?: AbortSignal) => capturePreference(await request<unknown>('mcp/capture-preferences',true,signal)),
    setCapturePreference: async (enabled: boolean) => capturePreference(await request<unknown>('mcp/capture-preferences',true,undefined,'PUT',{enabled})),
    deleteAccount: (appleCode?: string, signal?: AbortSignal) => request<{status:string;apple?:string}>('account/delete',true,signal,'POST',{confirm:true,...(appleCode?{apple_code:appleCode}:{})}),
    health: (signal?: AbortSignal) =>
      request<{ status: string }>("health", false, signal),
    bootstrap: (signal?: AbortSignal) =>
      request<Bootstrap>("bootstrap", true, signal),
    learningStats: (signal?: AbortSignal) =>
      request<LearningStats>("learning/stats", true, signal),
    async library(signal?: AbortSignal) {
      const result = await request<Bootstrap>("bootstrap", true, signal);
      if (
        result?.access?.authenticated !== true ||
        typeof result.access.allowed !== "boolean" ||
        !Array.isArray(result.cards)
      )
        throw new Error("利用権限を確認できませんでした。");
      return { ...result, cards: result.cards.map(normalizeCard) };
    },
    async create(draft: PhraseDraft, id: string) {
      return normalizeCard(
        await request<Record<string, any>>("cards", true, undefined, "POST", {
          ...cardBody(draft),
          legacy_id: id,
        }),
      );
    },
    async queue(
      input: {
        japanese: string;
        english: string;
        context: string;
        generationId: string;
        insight?: unknown;
        promptLanguage?: "ja" | "en" | "paraphrase";
        paraphraseLevel?: "b1" | "b2" | "c1";
        paraphraseBase?: string;
        paraphraseSiblings?: string[];
      },
      signal?: AbortSignal,
    ) {
      await consent();
      return normalizeCard(
        await request<Record<string, any>>("cards/ai", true, signal, "POST", {
          id: input.generationId,
          generation_id: input.generationId,
          japanese: input.japanese,
          english: input.english,
          context: input.context,
          ...(input.insight ? { insight: input.insight } : {}),
          // Sent only for English-to-English cards, so Japanese saves stay identical on retry.
          ...(input.promptLanguage && input.promptLanguage !== "ja" ? { prompt_language: input.promptLanguage } : {}),
          ...(input.promptLanguage === "paraphrase" && input.paraphraseLevel ? { paraphrase_level: input.paraphraseLevel } : {}),
          ...(input.promptLanguage === "paraphrase" && input.paraphraseBase ? { paraphrase_base: input.paraphraseBase, paraphrase_siblings: input.paraphraseSiblings ?? [] } : {}),
        }),
      );
    },
    async edit(id: string, draft: PhraseDraft) {
      return normalizeCard(
        await request<Record<string, any>>(
          `cards/${encoded(id)}`,
          true,
          undefined,
          "PATCH",
          cardBody(draft),
        ),
      );
    },
    remove: (id: string) =>
      request(`cards/${encoded(id)}`, true, undefined, "DELETE"),
    async retry(id: string) {
      await consent();
      return normalizeCard(
        await request<Record<string, any>>(
          `cards/${encoded(id)}/materials/retry`,
          true,
          undefined,
          "POST",
          {},
        ),
      );
    },
    attempts: (
      id: string,
      attempts: SavedAttempt[],
      complete: boolean,
      schedule: boolean,
    ) =>
      request(`cards/${encoded(id)}/attempts`, true, undefined, "POST", {
        attempts,
        complete,
        schedule,
        history_version: 3,
      }),
    async history(id: string, offset = 0): Promise<SavedAttempt[]> {
      const rows = await request<
        (SavedAttempt & { practice_methods?: unknown })[]
      >(`cards/${encoded(id)}/attempts?offset=${offset}`, true);
      return rows.map((row) => ({
        ...row,
        ...(Array.isArray(row.practice_methods)
          ? { practiceMethods: row.practice_methods }
          : {}),
      }));
    },
    async suggest(
      japanese: string,
      context: string,
      id: string,
      signal?: AbortSignal,
    ) {
      await consent();
      const data = await request<ExpressionSuggestions>(
        "phrases/draft",
        true,
        signal,
        "POST",
        { japanese, context },
        id,
      );
      if (
        !data?.main?.english ||
        !data.main.explanation ||
        !Array.isArray(data.alternatives) ||
        data.alternatives.length > 3 ||
        data.alternatives.some((item) => !item.english || !item.explanation)
      )
        throw new Error("候補の形式を確認できませんでした。");
      return data;
    },
    async japanese(
      english: string,
      context: string,
      id: string,
      signal?: AbortSignal,
    ) {
      await consent();
      const data = await request<{ japanese: string; explanation: string }>(
        "phrases/japanese-prompt",
        true,
        signal,
        "POST",
        { english, context },
        id,
      );
      if (
        typeof data?.japanese !== "string" ||
        data.japanese.length > 100 ||
        !/[\u3040-\u30ff\u3400-\u9fff]/u.test(data.japanese) ||
        typeof data.explanation !== "string" ||
        data.explanation.length > 120
      )
        throw new Error("日本語の設問を確認できませんでした。");
      return data;
    },
    // A plain word -> several more precise words; each chosen word becomes its own card.
    async paraphraseSet(
      english: string,
      context: string,
      id: string,
      level: "b1" | "b2" | "c1",
      signal?: AbortSignal,
    ) {
      await consent();
      return parseParaphraseSet(
        await request<unknown>(
          "phrases/paraphrase-set",
          true,
          signal,
          "POST",
          { english, context, paraphrase_level: level },
          id,
        ),
      );
    },
    // English-to-English cards: the recall task itself is in English.
    async englishPrompt(
      english: string,
      context: string,
      id: string,
      signal?: AbortSignal,
      // A level means a paraphrase task at that CEFR level.
      paraphrase?: "b1" | "b2" | "c1",
    ) {
      await consent();
      const data = await request<{ prompt: string; explanation: string }>(
        "phrases/english-prompt",
        true,
        signal,
        "POST",
        { english, context, ...(paraphrase ? { prompt_language: "paraphrase", paraphrase_level: paraphrase } : {}) },
        id,
      );
      if (
        typeof data?.prompt !== "string" ||
        !data.prompt.trim() ||
        data.prompt.length > 100 ||
        /[\u3040-\u30ff\u3400-\u9fff]/u.test(data.prompt) ||
        typeof data.explanation !== "string" ||
        data.explanation.length > 120
      )
        throw new Error(paraphrase ? "言い換えの問題を確認できませんでした。" : "英語の設問を確認できませんでした。");
      return data;
    },
  };
}
export type NativeApi = ReturnType<typeof createNativeApi>;
export type StoreStatus = {
  plan: 'free' | 'pro';
  manual: boolean;
  subscription: { product_id: string; status: 'active'|'grace'|'billing_retry'|'expired'|'revoked'; expires_at: string | null; auto_renew: boolean | null; environment: string } | null;
};
