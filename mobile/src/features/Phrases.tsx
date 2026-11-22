import {SwipePhraseRow} from "../components/SwipePhraseRow";
import {useDeletionQueue} from "../lib/useDeletionQueue";
import {useAppearance} from "../components/Appearance";
import {useFocusEffect} from 'expo-router';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  LayoutAnimation, AppState, AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { StoredPhrase } from "../../../shared/domain/phraseStorage";
import { masteryOf } from "../../../shared/domain/mastery";
import { useLibrary } from "../lib/library";
import { Practice } from "./Review";
import { appendHistory, emptyHistory } from "../lib/historyPage";
import {
  Button,
  Field,
  LinkButton,
  Notice,
  Sheet,
  ui,
  colors, SearchField, EmptyState, typography,
} from "../components/ui";

export default function Phrases() {
 useUiLanguage();
  const lib = useLibrary(),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [mode, setMode] = useState<
      "detail" | "edit" | "delete" | "practice" | "history"
    >("detail"),
    [jp, setJp] = useState(""),
    [en, setEn] = useState(""),
    [context, setContext] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [historyPage, setHistoryPage] = useState(emptyHistory),
    [showMaterials, setShowMaterials] = useState(false);
  const swiped=useRef(false);
  const locked = useRef(false),
    request = useRef(0),
    card = lib.cards.find((c) => c.id === selected);
  function open(item: StoredPhrase) {
    request.current++;
    setSelected(item.id);
    setMode("detail");
    setShowMaterials(false);
    setHistoryPage(emptyHistory());
    setError("");
  }
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "操作を完了できませんでした。",
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function loadHistory(append = false) {
    if (!card || locked.current) return;
    const expected = ++request.current;
    await run(async () => {
      const offset = append ? historyPage.offset : 0,
        rows = lib.demo
          ? (card.attempts ?? []).slice(offset, offset + 50)
          : await lib.api.history(card.id, offset);
      if (request.current !== expected) return;
      setHistoryPage((previous) =>
        appendHistory(append ? previous : emptyHistory(), rows),
      );
      setMode("history");
    });
  }
  const {reduceMotion}=useAppearance();
  const [revealed,setRevealed]=useState<string|null>(null);
  const deletion=useDeletionQueue(lib.owner??'none',lib.remove,()=>{if(!reduceMotion)LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)});
  useFocusEffect(useCallback(()=>()=>deletion.queue.cancelPending(),[deletion.queue]));
  useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state!=='active')deletion.queue.cancelPending()});return()=>sub.remove()},[deletion.queue]);
  function stageDelete(item:StoredPhrase){
    if(!lib.canWrite)return;
    setSelected(null);setRevealed(null);deletion.queue.stage(item);
    AccessibilityInfo.announceForAccessibility(t('削除しました。元に戻せます。'));
  }
  const filtered = lib.cards.filter((c) => !deletion.hidden.has(c.id)&&
    `${c.japanese} ${c.english}`
      .toLocaleLowerCase()
      .includes(query.toLocaleLowerCase()),
  );
  return (
    <View style={ui.page}>
      <View style={ui.row}>
        <Text accessibilityRole="header" style={ui.title}>{t("フレーズ一覧")}</Text>
        <Text style={ui.note}>{lib.cards.filter(item=>!deletion.hidden.has(item.id)).length}</Text>
      </View>
      <SearchField
        label={t("フレーズを検索")}
        placeholder="Search"
        placeholderTextColor={colors.muted}
        value={query}
        onChangeText={setQuery}
      />
      <FlatList
        data={filtered}
        onScrollBeginDrag={()=>setRevealed(null)}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState title={t("該当するフレーズがありません。")}/>
        }
        renderItem={({ item }) => (
          <SwipePhraseRow onSwipeStart={()=>{swiped.current=true}} open={revealed===item.id} enabled={lib.canWrite} onOpen={value=>setRevealed(value?item.id:null)} onDelete={()=>stageDelete(item)} label={t('{phrase}を削除',{phrase:item.japanese})}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.japanese} · ${item.english}`}
              accessibilityActions={[{name:'delete',label:t('削除する')}]}
              onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='delete'){open(item);setMode('delete')}}}
              onPressIn={()=>{swiped.current=false}}
              onPress={() => {if(!swiped.current)open(item)}}
              style={styles.pair}
            >
              <Text numberOfLines={2} style={styles.jp}>
                {item.japanese}
              </Text>
              <Text numberOfLines={2} style={styles.en}>
                {item.english}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('{phrase}の操作',{phrase:item.japanese})}
              style={styles.menu}
              onPressIn={()=>{swiped.current=false}}
              onPress={() => {if(!swiped.current)open(item)}}
            >
              <Text style={ui.text}>···</Text>
              {["pending", "processing", "failed"].includes(
                item.materialStatus ?? "",
              ) && (
                <Text style={ui.note}>
                  {item.materialStatus === "failed" ? "!" : "◌"}
                </Text>
              )}
            </Pressable>
          </SwipePhraseRow>
        )}
      />
      {deletion.state.entries.length>0&&<View style={styles.undo} accessibilityLiveRegion="polite">
        <Text style={ui.note}>{deletion.undoCount?t('削除しました。元に戻せます。'):t('削除中…')}</Text>
        {deletion.undoCount>0&&<LinkButton label={t('元に戻す')} onPress={()=>deletion.queue.undoAll()} onFocus={()=>deletion.queue.pause()} onBlur={()=>deletion.queue.resume()}/>}
      </View>}
      <Notice message={deletion.state.error?t('削除できませんでした。元の位置に戻しました。'):''}/>
      <Sheet
        visible={!!card}
        title={
          mode === "practice"
            ? t("声に出す練習")
            : mode === "edit"
              ? t("編集")
              : mode === "delete"
                ? t("削除の確認")
                : mode === "history"
                  ? t("学習履歴")
                  : t("フレーズ")
        }
        onClose={() => {
          if (!busy) {
            request.current++;
            setSelected(null);
          }
        }}
      >
        {card && (
          <>
            {mode === "practice" ? (
              <View style={{ height: 520 }}>
                <Practice
                  key={card.id}
                  card={card}
                  scheduled={false}
                  onDone={() => setMode("detail")}
                />
              </View>
            ) : mode === "edit" ? (
              <>
                <Field
                  label={t("日本語")}
                  value={jp}
                  maxLength={1000}
                  onChangeText={setJp}
                />
                <Field
                  label="English"
                  value={en}
                  maxLength={2000}
                  onChangeText={setEn}
                />
                <Field
                  label={t("場面")}
                  value={context}
                  maxLength={2000}
                  onChangeText={setContext}
                />
                <Text style={ui.note}>
                  {t("編集すると手動フレーズになります。生成済み教材は外れ、学習履歴は残ります。")}</Text>
                <Button
                  label={t("変更を保存")}
                  loading={busy}
                  disabled={!lib.canWrite || !jp.trim() || !en.trim()}
                  onPress={() => {
                    void run(async () => {
                      await lib.edit(card, {
                        japanese: jp.trim(),
                        english: en.trim(),
                        context: context.trim(),
                        explanation: "",
                        materials: null,
                        source: "manual",
                      });
                      setMode("detail");
                    });
                  }}
                />
              </>
            ) : mode === "delete" ? (
              <>
                <Text style={ui.text}>
                  「{card.japanese}{t("」と学習履歴を削除します。")}</Text>
                <Button
                  label={t("削除する")}
                  loading={busy}
                  disabled={!lib.canWrite}
                  onPress={() => {
                    stageDelete(card);
                  }}
                />
              </>
            ) : mode === "history" ? (
              <>
                {historyPage.items.length === 0 && (
                  <Text style={ui.note}>{t("まだ学習履歴はありません。")}</Text>
                )}
                {historyPage.items.map((item) => (
                  <View key={item.event_id} style={styles.history}>
                    <Text style={ui.note}>
                      {new Date(item.practiced_at).toLocaleString()} ·{" "}
                      {item.is_recalled === true
                        ? t("言えた")
                        : item.is_recalled === false
                          ? t("まだ")
                          : item.self_rating}
                    </Text>
                    <Text style={ui.text}>{item.prompt}</Text>
                    <Text style={ui.text}>{item.reference}</Text>
                  </View>
                ))}
                {historyPage.hasMore && (
                  <Button
                    quiet
                    label={t("さらに読み込む")}
                    loading={busy}
                    onPress={() => {
                      void loadHistory(true);
                    }}
                  />
                )}
                <LinkButton
                  label={t("フレーズの詳細")}
                  onPress={() => setMode("detail")}
                />
              </>
            ) : (
              <>
                <Text style={ui.text}>{card.japanese}</Text>
                <Text style={ui.text}>{card.english}</Text>
                <Text style={ui.note}>
                  {masteryOf(card).level}
                  {card.context ? ` · ${card.context}` : ""}
                </Text>
                <Button
                  label={t("このフレーズを練習")}
                  disabled={!lib.canWrite}
                  onPress={() => setMode("practice")}
                />
                {["pending", "processing"].includes(
                  card.materialStatus ?? "",
                ) && (
                  <Text style={ui.note}>
                    {t("教材を準備しています。元のフレーズは練習できます。")}</Text>
                )}
                {card.materialStatus === "failed" && (
                  <>
                    <Text style={ui.note}>{t("教材を準備できませんでした。")}</Text>
                    <Button
                      label={t("教材の準備を再試行")}
                      loading={busy}
                      disabled={!lib.canWrite}
                      onPress={() => {
                        void run(() => lib.retry(card));
                      }}
                    />
                  </>
                )}
                <Button
                  quiet
                  label={t("学習履歴")}
                  loading={busy}
                  onPress={() => {
                    void loadHistory();
                  }}
                />
                <LinkButton
                  label={t("編集")}
                  disabled={!lib.canWrite || busy}
                  onPress={() => {
                    setJp(card.japanese);
                    setEn(card.english);
                    setContext(card.context);
                    setMode("edit");
                  }}
                />
                <LinkButton
                  label={t("削除")}
                  disabled={!lib.canWrite || busy}
                  onPress={() => setMode("delete")}
                />
                {card.materials && (
                  <LinkButton
                    label={showMaterials ? t("教材を閉じる") : t("教材を見る")}
                    onPress={() => setShowMaterials(!showMaterials)}
                  />
                )}
                {showMaterials && card.explanation && (
                  <Text style={ui.text}>{card.explanation}</Text>
                )}
                {showMaterials && card.materials && (
                  <>
                    <Text style={ui.section}>{t("学習する表現")}</Text>
                    <Text style={ui.text}>
                      {card.materials.target_structure}
                    </Text>
                    {card.materials.variations?.map((item, i) => (
                      <View key={`a${i}`} style={styles.history}>
                        <Text style={ui.note}>{t("応用")}{i + 1}</Text>
                        <Text style={ui.text}>{item.prompt}</Text>
                        <Text style={ui.text}>{item.reference}</Text>
                      </View>
                    ))}
                    {(
                      card.materials.conversations ?? [
                        card.materials.conversation_practice,
                      ]
                    ).map((item, i) => (
                      <View key={`c${i}`} style={styles.history}>
                        <Text style={ui.note}>
                          {t("会話")}{i + 1} · {item.context}
                        </Text>
                        <Text style={ui.text}>{item.partner}</Text>
                        <Text style={ui.text}>{item.prompt}</Text>
                        <Text style={ui.text}>{item.reference}</Text>
                      </View>
                    ))}
                  </>
                )}
              </>
            )}
            <Notice message={t(error)} />
          </>
        )}
      </Sheet>
    </View>
  );
}
const styles = StyleSheet.create({
  undo:{padding:12,borderRadius:12,backgroundColor:colors.surface,gap:4},
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: colors.border,
    minHeight: 60,
  },
  pair: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  jp: { flex: 1, ...typography.label, color: colors.text },
  en: { flex: 1, ...typography.label, color: colors.muted },
  menu: { width: 44, alignItems: "center", justifyContent: "center" },
  history: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
});
