import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSession } from "./session";
import { apiUrl, supabase } from "./supabase";
import { createNativeApi, NativeApiError } from "./apiClient";
import { aiConsent } from "./aiConsent";
import { removeCheckpoint } from "./checkpoint";
import { accessAfterRefreshFailure, LIBRARY_RETRY_SECONDS } from "./libraryAccess";
import type { NativeApi } from "./apiClient";
import { demoCards, memoryCards } from "./demo";
import {
  readPhrases,
  savePhrase,
  editManualPhrase,
  deletePhrase,
  saveLocalAttempts,
} from "../../../shared/domain/phraseStorage";
import type {
  StoredPhrase,
  PhraseDraft,
  SavedAttempt,
} from "../../../shared/domain/phraseStorage";
import { rememberAttempts } from "../../../shared/domain/rememberAttempts";
import type { ApiUsage } from "../../../shared/apiContract";
import { forgetVoiceAccess, voiceAccessKey } from "../../../shared/voiceAccessCache";

type Snapshot = {
  owner: string | null;
  cards: StoredPhrase[];
  usage: ApiUsage | null;
  ready: boolean;
  allowed: boolean;
  error: string;
};
type Library = Snapshot & {
  demo: boolean;
  canWrite: boolean;
  /** Cards are on screen and the account check has not failed. Saving still waits for canWrite. */
  canAnswer: boolean;
  api: NativeApi;
  enterDemo: () => void;
  leaveDemo: () => void;
  refresh: () => Promise<void>;
  create: (draft: PhraseDraft, id: string) => Promise<StoredPhrase>;
  queue: NativeApi["queue"];
  edit: (card: StoredPhrase, draft: PhraseDraft) => Promise<StoredPhrase>;
  remove: (card: StoredPhrase) => Promise<void>;
  retry: (card: StoredPhrase) => Promise<void>;
  /** Deletes the signed-in account on the server, then everything this device kept for it. */
  logout: (signOut: () => Promise<void>) => Promise<void>;
  deleteAccount: (owner: string, appleCode?: string) => Promise<{ apple?: string }>;
  attempts: (
    card: StoredPhrase,
    records: SavedAttempt[],
    complete: boolean,
    schedule: boolean,
  ) => Promise<void>;
};
const initial: Snapshot = {
  owner: null,
  cards: [],
  usage: null,
  ready: false,
  allowed: false,
  error: "",
};
const offlineMessage = "最新データを取得できません。保存済みの内容は閲覧できます。";
const Context = createContext<Library | null>(null);
const key = (owner: string) => `speakrecall.native.cards.v1.${owner}`;
/** Removes the cards and voice access remembered for an account that left or lost access. */
function forget(owner: string) {
  forgetVoiceAccess(owner);
  void AsyncStorage.removeItem(voiceAccessKey(owner)).catch(() => {});
  void AsyncStorage.removeItem(key(owner)).catch(() => {});
}
function parseCache(raw: string | null): StoredPhrase[] {
  if (!raw) return [];
  return readPhrases({ getItem: () => raw, setItem: () => {} });
}
export function LibraryProvider({ children }: { children: ReactNode }) {
  const { session } = useSession(),
    [demo, setDemo] = useState(false),
    [snapshot, setSnapshot] = useState<Snapshot>(initial);
  const owner = session?.user.id ?? (demo ? "demo" : null),
    current = useRef(owner),
    state = useRef(snapshot),
    epoch = useRef(0),
    revision = useRef(0),
    refreshing = useRef(false),
    writes = useRef<Promise<unknown>>(Promise.resolve());
  current.current = owner;
  state.current = snapshot;
  const api = useMemo(
    () =>
      createNativeApi(apiUrl, async () => {
        if (!supabase) return null;
        const { data, error } = await supabase.auth.getSession();
        return !error && data.session && data.session.user.id === owner
          ? {
              owner: data.session.user.id,
              accessToken: data.session.access_token,
            }
          : null;
      }, fetch, async () => {
        if (owner) await aiConsent.require(owner);
      }),
    [owner],
  );
  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem("speakrecall.native.mode")
      .then((value) => {
        if (alive && value === "demo") setDemo(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (session) {
      setDemo(false);
      void AsyncStorage.setItem("speakrecall.native.mode", "login").catch(
        () => {},
      );
    }
  }, [session?.user.id, demo]);
  const refresh = useCallback(async () => {
    const expected = current.current;
    if (!expected || expected === "demo" || refreshing.current) return;
    refreshing.current = true;
    const generation = epoch.current,
      version = revision.current;
    try {
      const result = await api.library();
      if (current.current !== expected || epoch.current !== generation) return;
      if (!result.access.allowed) {
        state.current = {
          ...initial,
          owner: expected,
          ready: true,
          error: "このアカウントでは、まだ利用できません。別のアカウントでログインしてください。",
        };
        setSnapshot(state.current);
        forget(expected);
        return;
      }
      setSnapshot((previous) => ({
        owner: expected,
        cards: version === revision.current ? result.cards : previous.cards,
        usage: result.usage,
        allowed: true,
        ready: true,
        error: "",
      }));
      if (version === revision.current)
        void AsyncStorage.setItem(
          key(expected),
          JSON.stringify({ version: 1, phrases: result.cards }),
        ).catch(() => {});
    } catch (cause) {
      if (current.current !== expected || epoch.current !== generation) return;
      const denied =
        cause instanceof NativeApiError && [401, 403].includes(cause.status);
      if (denied) forget(expected);
      setSnapshot((previous) => ({
        ...previous,
        owner: expected,
        cards: denied ? [] : previous.cards,
        usage: null,
        allowed: accessAfterRefreshFailure(previous, expected, denied),
        ready: true,
        error: denied ? "ログインと利用権限を確認してください。" : offlineMessage,
      }));
    } finally {
      if (generation === epoch.current) refreshing.current = false;
    }
  }, [api]);
  useEffect(() => {
    const generation = ++epoch.current;
    refreshing.current = false;
    revision.current++;
    if (!owner) {
      setSnapshot({ ...initial, ready: true });
      return;
    }
    setSnapshot({ ...initial, owner });
    void (async () => {
      let cards: StoredPhrase[] = [];
      try {
        const raw = await AsyncStorage.getItem(key(owner));
        cards =
          owner === "demo" && raw === null ? demoCards() : parseCache(raw);
        if (owner === "demo" && raw === null)
          await AsyncStorage.setItem(
            key(owner),
            JSON.stringify({ version: 1, phrases: cards }),
          );
      } catch {
        if (current.current === owner && epoch.current === generation) {
          setSnapshot({
            ...initial,
            owner,
            ready: true,
            error: "端末の保存データを読み込めません。",
          });
          if (owner !== "demo") void refresh();
        }
        return;
      }
      if (current.current !== owner || epoch.current !== generation) return;
      setSnapshot((previous) => ({
        ...previous,
        owner,
        cards,
        ready: true,
        allowed: owner === "demo",
      }));
      if (owner !== "demo") void refresh();
    })();
    return () => {
      epoch.current++;
    };
  }, [owner, refresh]);
  const pending =
    snapshot.owner === owner &&
    snapshot.cards.some(
      (card) =>
        card.materialStatus === "pending" ||
        card.materialStatus === "processing",
    );
  const offline = snapshot.owner === owner && snapshot.error === offlineMessage;
  useEffect(() => {
    if (!owner || owner === "demo") return;
    const update = () => {
      if (AppState.currentState === "active") void refresh();
    };
    const subscription = AppState.addEventListener("change", (value) => {
      if (value === "active") void refresh();
    });
    // A failed refresh is retried instead of waiting for the app to come back to the foreground.
    const timer = pending
      ? setInterval(update, 3000)
      : offline
        ? setInterval(update, LIBRARY_RETRY_SECONDS * 1000)
        : null;
    return () => {
      subscription.remove();
      if (timer) clearInterval(timer);
    };
  }, [owner, pending, offline, refresh]);
  function assertOwner(expected: string | null) {
    if (
      !expected ||
      current.current !== expected ||
      state.current.owner !== expected ||
      !state.current.allowed
    )
      throw new Error("接続とアカウントを確認して再試行してください。");
  }
  async function commit(expected: string, cards: StoredPhrase[]) {
    if (current.current !== expected)
      throw new Error("アカウントが切り替わりました。");
    if (expected === "demo")
      await AsyncStorage.setItem(
        key(expected),
        JSON.stringify({ version: 1, phrases: cards }),
      );
    if (current.current !== expected)
      throw new Error("アカウントが切り替わりました。");
    revision.current++;
    state.current = { ...state.current, cards };
    setSnapshot(state.current);
    if (expected !== "demo")
      void AsyncStorage.setItem(
        key(expected),
        JSON.stringify({ version: 1, phrases: cards }),
      ).catch(() => {});
  }
  function serial<T>(task: (expected: string) => Promise<T>): Promise<T> {
    const expected = current.current;
    assertOwner(expected);
    const result = writes.current
      .catch(() => {})
      .then(async () => {
        assertOwner(expected);
        return task(expected!);
      });
    writes.current = result;
    return result;
  }
  const value: Library = {
    ...(snapshot.owner === owner ? snapshot : { ...initial, owner }),
    demo: owner === "demo",
    canWrite: snapshot.owner === owner && snapshot.allowed,
    canAnswer:
      snapshot.owner === owner &&
      (snapshot.allowed || (snapshot.ready && !snapshot.error)),
    api,
    enterDemo: () => {
      setDemo(true);
      void AsyncStorage.setItem("speakrecall.native.mode", "demo").catch(
        () => {},
      );
    },
    leaveDemo: () => {
      setDemo(false);
      void AsyncStorage.setItem("speakrecall.native.mode", "login").catch(
        () => {},
      );
    },
    refresh,
    create: (draft, id) =>
      serial(async (expected) => {
        const memory = memoryCards(state.current.cards);
        const card =
          expected === "demo"
            ? savePhrase(memory, draft, id)
            : await api.create(draft, id);
        await commit(
          expected,
          expected === "demo"
            ? readPhrases(memory)
            : [
                card,
                ...state.current.cards.filter((item) => item.id !== card.id),
              ],
        );
        if (expected !== "demo") void refresh();
        return card;
      }),
    queue: (input) =>
      serial(async (expected) => {
        if (expected === "demo")
          throw new Error("AI生成はログイン後に利用できます。");
        const duplicate = state.current.cards.find(
          (c) =>
            c.source === "ai" &&
            c.japanese.trim() === input.japanese.trim() &&
            c.english === input.english &&
            c.context.trim() === input.context.trim(),
        );
        if (duplicate) return duplicate;
        const card = await api.queue(input);
        await commit(expected, [
          card,
          ...state.current.cards.filter((item) => item.id !== card.id),
        ]);
        void refresh();
        return card;
      }),
    edit: (card, draft) =>
      serial(async (expected) => {
        const memory = memoryCards(state.current.cards);
        const updated =
          expected === "demo"
            ? editManualPhrase(memory, card.id, draft)
            : await api.edit(card.id, draft);
        await commit(
          expected,
          expected === "demo"
            ? readPhrases(memory)
            : state.current.cards.map((c) => (c.id === card.id ? updated : c)),
        );
        return updated;
      }),
    remove: (card) =>
      serial(async (expected) => {
        const memory = memoryCards(state.current.cards);
        if (expected === "demo") deletePhrase(memory, card.id);
        else await api.remove(card.id);
        await commit(
          expected,
          expected === "demo"
            ? readPhrases(memory)
            : state.current.cards.filter((c) => c.id !== card.id),
        );
      }),
    retry: (card) =>
      serial(async (expected) => {
        if (expected === "demo") return;
        const updated = await api.retry(card.id);
        await commit(
          expected,
          state.current.cards.map((c) => (c.id === card.id ? updated : c)),
        );
      }),
    logout: async (signOut) => {
      const expected = current.current;
      // A save in progress may finish, but a dead connection must not hold the logout.
      await Promise.race([writes.current.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
      await signOut();
      epoch.current++;
      if (expected && expected !== "demo") forget(expected);
    },
    deleteAccount: async (owner, appleCode) => {
      const expected = current.current;
      if (!expected || expected === "demo") throw new Error("ログインしてください。");
      if (expected !== owner) throw new Error("アカウントが切り替わりました。");
      await writes.current.catch(() => {});
      if (current.current !== expected)
        throw new Error("アカウントが切り替わりました。");
      const result = await api.deleteAccount(appleCode);
      epoch.current++;
      forget(expected);
      await Promise.all([
        removeCheckpoint(expected, "review"),
        removeCheckpoint(expected, "individual"),
        aiConsent.withdraw(expected),
      ]).catch(() => {});
      return { apple: result.apple };
    },
    attempts: (card, records, complete, schedule) =>
      serial(async (expected) => {
        const original = state.current.cards.find((c) => c.id === card.id);
        if (!original) throw new Error("フレーズが見つかりません。");
        if (expected === "demo") {
          const memory = memoryCards(state.current.cards);
          saveLocalAttempts(memory, card.id, records, complete, schedule);
          await commit(expected, readPhrases(memory));
        } else {
          await api.attempts(card.id, records, complete, schedule);
          await commit(
            expected,
            state.current.cards.map((c) =>
              c.id === card.id
                ? rememberAttempts(c, records, complete, schedule)
                : c,
            ),
          );
        }
      }),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useLibrary() {
  const value = useContext(Context);
  if (!value) throw new Error("LibraryProvider is required");
  return value;
}
