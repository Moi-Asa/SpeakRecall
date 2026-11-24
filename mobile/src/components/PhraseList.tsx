import {useRef,useState} from 'react';
import {FlatList,Pressable,StyleSheet,Text} from 'react-native';
import {SwipePhraseRow} from './SwipePhraseRow';
import {colors,EmptyState,typography,ui} from './ui';
import {uiText as t} from '../lib/uiLanguage';
import type {PhraseListProps} from './PhraseList.types';
export function PhraseList({cards,enabled,onOpen,onDelete}:PhraseListProps){
 const [revealed,setRevealed]=useState<string|null>(null),swiped=useRef(false);
 function open(item:PhraseListProps['cards'][number]){onOpen(item)}
 return (
      <FlatList
        data={cards}
        onScrollBeginDrag={()=>setRevealed(null)}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState title={t("該当するフレーズがありません。")}/>
        }
        renderItem={({ item }) => (
          <SwipePhraseRow onSwipeStart={()=>{swiped.current=true}} open={revealed===item.id} enabled={enabled} onOpen={value=>setRevealed(value?item.id:null)} onDelete={()=>onDelete(item)} label={t('{phrase}を削除',{phrase:item.japanese})}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.japanese} · ${item.english}`}
              accessibilityActions={[{name:'delete',label:t('削除する')}]}
              onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='delete'){onDelete(item)}}}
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
);}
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
