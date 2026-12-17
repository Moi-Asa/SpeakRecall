import {ContextHint} from '../components/ContextHint';
import { cardPromptLanguage } from "../../../shared/domain/registrationLanguage";
import {filterPhrases,filterKind,phraseFilters,phraseFilterLabels,kindFilters,kindFilterLabels,type KindFilter,type PhraseFilter} from '../../../shared/phraseLibrary';
import {PhraseList} from '../components/PhraseList';
import {useDeletionQueue} from "../lib/useDeletionQueue";
import {useAppearance} from "../components/Appearance";
import {SafeAreaView} from 'react-native-screens/experimental';
import {useFocusEffect} from 'expo-router';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutAnimation, AppState, AccessibilityInfo, Platform,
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
  const {reduceMotion}=useAppearance(),native=Platform.OS==='ios';
  const [browsingDetail,setBrowsingDetail]=useState(false),[showSearch,setShowSearch]=useState(false),[showFilters,setShowFilters]=useState(false),[filter,setFilter]=useState<PhraseFilter>('all'),[kind,setKind]=useState<KindFilter>('all');
  const deletion=useDeletionQueue(lib.owner??'none',lib.remove,()=>{if(!reduceMotion)LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)});
  useFocusEffect(useCallback(()=>()=>deletion.queue.cancelPending(),[deletion.queue]));
  useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state!=='active')deletion.queue.cancelPending()});return()=>sub.remove()},[deletion.queue]);
  function stageDelete(item:StoredPhrase){
    if(!lib.canWrite)return;
    setSelected(null);deletion.queue.stage(item);
    AccessibilityInfo.announceForAccessibility(t('削除しました。元に戻せます。'));
  }
  const visibleCards=lib.cards.filter(card=>!deletion.hidden.has(card.id));
  const filtered=filterKind(filterPhrases(visibleCards,query,filter),kind);
  return (
    <View style={[ui.page,native&&styles.native]}>
      {!native&&!browsingDetail&&<View style={ui.row}>
        <Text accessibilityRole="header" style={ui.title}>{t("フレーズ一覧")}</Text>
        <Text style={ui.note}>{lib.cards.filter(item=>!deletion.hidden.has(item.id)).length}</Text>
      </View>}
      {!native&&!browsingDetail&&<View style={ui.row}><LinkButton label={t(showSearch?'検索を閉じる':'検索')} onPress={()=>{setShowSearch(value=>!value);if(showSearch)setQuery('')}}/><LinkButton label={t(showFilters?'絞り込みを閉じる':'絞り込み')} onPress={()=>setShowFilters(value=>!value)}/><Text style={ui.note}>{[kind!=='all'?t(kindFilterLabels[kind]):'',filter!=='all'?t(phraseFilterLabels[filter]):''].filter(Boolean).join(' · ')}</Text></View>}
      {!native&&!browsingDetail&&showSearch&&<SearchField
        label={t("フレーズを検索")}
        placeholder={t("検索")}
        placeholderTextColor={colors.muted}
        value={query}
        onChangeText={setQuery}
      />}
      {!native&&!browsingDetail&&showFilters&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>{kindFilters.map(value=><LinkButton key={value} label={`${kind===value?'✓ ':''}${value==='all'?t('単語とフレーズ'):t(kindFilterLabels[value])}`} onPress={()=>setKind(value)}/>)}</View>}
      {!native&&!browsingDetail&&showFilters&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>{phraseFilters.map(value=><LinkButton key={value} label={`${filter===value?'✓ ':''}${t(phraseFilterLabels[value])}`} onPress={()=>setFilter(value)}/>)}</View>}
      {(!native||!browsingDetail)&&<View style={native&&styles.inset}><ContextHint id="swipe" enabled={!browsingDetail&&visibleCards.length>0}/></View>}
      {native||filtered.length||browsingDetail?<PhraseList key={lib.owner} cards={filtered} allCards={native?visibleCards:lib.cards} filter={filter} onFilter={setFilter} kind={kind} onKind={setKind} onQuery={setQuery} enabled={lib.canWrite} onOpen={open} onDelete={stageDelete} onDetailChange={setBrowsingDetail} onPractice={item=>{open(item);setMode('practice')}} onEdit={item=>{open(item);setJp(item.japanese);setEn(item.english);setContext(item.context);setMode('edit')}}/>:<EmptyState title={t(visibleCards.length?'該当するフレーズがありません。':'最初のフレーズを追加')}/>}
      {deletion.state.entries.length>0&&<UndoPlace native={native}><View style={styles.undo} accessibilityLiveRegion="polite">
        <Text style={ui.note}>{deletion.undoCount?t('削除しました。元に戻せます。'):t('削除中…')}</Text>
        {deletion.undoCount>0&&<LinkButton label={t('元に戻す')} onPress={()=>deletion.queue.undoAll()} onFocus={()=>deletion.queue.pause()} onBlur={()=>deletion.queue.resume()}/>}
      </View></UndoPlace>}
      <Notice message={deletion.state.error?t('削除できませんでした。元の位置に戻しました。'):''}/>
      <Sheet dismissible={!busy}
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
                  onSkip={() => setMode("detail")}
                />
              </View>
            ) : mode === "edit" ? (
              <>
                <Field
                  label={cardPromptLanguage(card) !== "ja" ? t("設問") : t("日本語")}
                  value={jp}
                  maxLength={1000}
                  onChangeText={setJp}
                />
                <Field
                  label={t("英語")}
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
/** The undo bar stays above the system tab bar while the list scrolls beneath it. */
function UndoPlace({native,children}:{native:boolean;children:ReactNode}){
  return native?<SafeAreaView edges={{bottom:true}} pointerEvents="box-none" style={styles.undoPlace}><View pointerEvents="box-none" style={styles.undoInset}>{children}</View></SafeAreaView>:<>{children}</>;
}
const styles = StyleSheet.create({
  native:{gap:0},
  inset:{paddingHorizontal:20},
  undoPlace:{position:"absolute",left:0,right:0,bottom:0},
  undoInset:{padding:16},
  undo:{paddingHorizontal:16,paddingVertical:4,minHeight:52,borderRadius:26,backgroundColor:colors.pressed,gap:4,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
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
