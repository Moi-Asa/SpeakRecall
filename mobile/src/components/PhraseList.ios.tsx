import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Button,ContentUnavailableView,ContextMenu,HStack,Host,Image,List,Menu,NavigationDestination,NavigationLink,NavigationStack,Picker,ScrollView,SwipeActions,Text,Toolbar,ToolbarItem,VStack,useNativeState} from '@expo/ui/swift-ui';
import {accessibilityLabel,background,buttonStyle,contentShape,controlSize,disabled,font,foregroundStyle,frame,labelsHidden,lineLimit,listRowBackground,listRowInsets,listStyle,navigationTitle,padding,pickerStyle,scrollContentBackground,searchable,shapes,tag,tint,toolbarTitleDisplayMode} from '@expo/ui/swift-ui/modifiers';
import {designTokens as tokens} from '../../../shared/designTokens';
import {masteryOf,type Mastery} from '../../../shared/domain/mastery';
import {phraseTitle,phraseFilters,phraseFilterLabels,kindFilters,kindFilterLabels,type KindFilter,type PhraseFilter} from '../../../shared/phraseLibrary';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';
import {useAppearance} from './Appearance';
import type {PhraseListProps} from './PhraseList.types';
import type {StoredPhrase} from '../../../shared/domain/phraseStorage';

const masterySymbol={learning:'circle',practicing:'circle.lefthalf.filled',mastering:'circle.fill'} as const satisfies Record<Mastery,string>;

/** Apple's own navigation bar, search, filter menu, swipe actions and context menu. */
export function PhraseList(props:PhraseListProps){
 const {language}=useUiLanguage(),{glass}=useAppearance();
 const [path,setPath]=useState<string[]>([]),current=useRef(props),query=useNativeState('');
 useLayoutEffect(()=>{current.current=props},[props]);
 useEffect(()=>{if(path.some(id=>!props.allCards.some(card=>card.id===id))){setPath([]);props.onDetailChange?.(false)}},[path,props.allCards,props.onDetailChange]);
 const remove=useCallback((card:StoredPhrase)=>{setPath([]);current.current.onDetailChange?.(false);current.current.onDelete(card)},[]);
 const renderRow=useCallback(({item}:{item:StoredPhrase})=>{
  const level=masteryOf(item).level,preparing=['pending','processing','failed'].includes(item.materialStatus??'');
  const status=preparing?t(item.materialStatus==='failed'?'準備に失敗':'教材を準備中'):t(phraseFilterLabels[level]);
  return <SwipeActions modifiers={[listRowBackground(tokens.colors.background),listRowInsets({top:10,bottom:10,leading:20,trailing:20})]}>
   <ContextMenu>
    <ContextMenu.Trigger>
     <NavigationLink value={item.id} modifiers={[accessibilityLabel(`${phraseTitle(item)} · ${item.english} · ${status}`)]}>
      <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
       <Image systemName={preparing?(item.materialStatus==='failed'?'exclamationmark.circle':'clock'):masterySymbol[level]} size={12} color={preparing&&item.materialStatus==='failed'?tokens.colors.error:tokens.colors.muted}/>
       <Text modifiers={[font({textStyle:'body',weight:'medium'}),lineLimit(2),frame({maxWidth:Infinity,alignment:'leading'})]}>{phraseTitle(item)}</Text>
       <Text modifiers={[font({textStyle:'subheadline'}),foregroundStyle(tokens.colors.muted),lineLimit(2),frame({maxWidth:Infinity,alignment:'leading'})]}>{item.english}</Text>
      </HStack>
     </NavigationLink>
    </ContextMenu.Trigger>
    <ContextMenu.Items>
     <Button label={t('練習する')} systemImage="mic" modifiers={[disabled(!props.enabled)]} onPress={()=>current.current.onPractice(item)}/>
     <Button label={t('編集する')} systemImage="pencil" modifiers={[disabled(!props.enabled)]} onPress={()=>current.current.onEdit(item)}/>
     <Button label={t('詳細・履歴')} systemImage="clock.arrow.circlepath" onPress={()=>current.current.onOpen(item)}/>
     <Button label={t('削除する')} systemImage="trash" role="destructive" modifiers={[disabled(!props.enabled)]} onPress={()=>remove(item)}/>
    </ContextMenu.Items>
   </ContextMenu>
   <SwipeActions.Actions edge="leading" allowsFullSwipe><Button label={t('練習する')} systemImage="mic.fill" modifiers={[tint(tokens.colors.controlBorder),disabled(!props.enabled)]} onPress={()=>current.current.onPractice(item)}/></SwipeActions.Actions>
   {/* The list's white tint would otherwise replace the destructive red. */}
   <SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
    <Button label={t('削除する')} systemImage="trash" role="destructive" modifiers={[tint(tokens.colors.destructive),disabled(!props.enabled)]} onPress={()=>current.current.onDelete(item)}/>
    <Button label={t('編集する')} systemImage="pencil" modifiers={[tint(tokens.colors.controlBorder),disabled(!props.enabled)]} onPress={()=>current.current.onEdit(item)}/>
   </SwipeActions.Actions>
  </SwipeActions>;
 },[props.enabled,language,remove]);
 const kind=props.kind??'all',active=props.filter!=='all'||kind!=='all';
 return <Host style={{flex:1}} colorScheme="dark" seedColor={tokens.colors.text}><NavigationStack path={path} onPathChange={value=>{setPath(value);current.current.onDetailChange?.(value.length>0)}}>
  <Toolbar modifiers={[navigationTitle(t('フレーズ一覧')),toolbarTitleDisplayMode('large'),searchable(query,{prompt:t('検索'),onChange:text=>current.current.onQuery(text)})]}>
   {props.cards.length
    ?<List modifiers={[listStyle('plain'),scrollContentBackground('hidden'),background(tokens.colors.background)]}><List.ForEach data={props.cards} keyExtractor={card=>card.id} estimatedItemSize={60}>{renderRow}</List.ForEach></List>
    :<ContentUnavailableView title={t(props.allCards.length?'該当するフレーズがありません。':'最初のフレーズを追加')} systemImage={props.allCards.length?'magnifyingglass':'text.book.closed'}/>}
   <Toolbar.Content>
    <ToolbarItem placement="topBarTrailing">
     <Menu label={<Image systemName={active?'line.3.horizontal.decrease.circle.fill':'line.3.horizontal.decrease'}/>} modifiers={[accessibilityLabel(active?`${t('絞り込み')} · ${[kind!=='all'?t(kindFilterLabels[kind]):'',props.filter!=='all'?t(phraseFilterLabels[props.filter]):''].filter(Boolean).join(' · ')}`:t('絞り込み'))]}>
      {props.onKind&&<Picker label={t('種類')} selection={kind} onSelectionChange={value=>current.current.onKind?.(value as KindFilter)} modifiers={[pickerStyle('inline'),labelsHidden()]}>
       {kindFilters.map(value=><Text key={value} modifiers={[tag(value)]}>{value==='all'?t('単語とフレーズ'):t(kindFilterLabels[value])}</Text>)}
      </Picker>}
      <Picker label={t('絞り込み')} selection={props.filter} onSelectionChange={value=>current.current.onFilter(value as PhraseFilter)} modifiers={[pickerStyle('inline'),labelsHidden()]}>
       {phraseFilters.map(value=><Text key={value} modifiers={[tag(value)]}>{t(phraseFilterLabels[value])}</Text>)}
      </Picker>
     </Menu>
    </ToolbarItem>
   </Toolbar.Content>
  </Toolbar>
  {path.map(id=>{const card=props.allCards.find(item=>item.id===id);return card?<NavigationDestination key={id} value={id}>
   <Toolbar modifiers={[toolbarTitleDisplayMode('inline'),navigationTitle('')]}>
    <ScrollView modifiers={[background(tokens.colors.background)]}><VStack alignment="leading" spacing={16} modifiers={[padding({horizontal:20,vertical:24}),frame({maxWidth:Infinity,alignment:'leading'})]}>
     <Text modifiers={[font({textStyle:'largeTitle',weight:'bold'})]}>{card.japanese}</Text>
     <Text modifiers={[font({textStyle:'title2'})]}>{card.english}</Text>
     <HStack spacing={8}><Image systemName={masterySymbol[masteryOf(card).level]} size={14} color={tokens.colors.muted}/><Text modifiers={[font({textStyle:'footnote'}),foregroundStyle(tokens.colors.muted)]}>{t(phraseFilterLabels[masteryOf(card).level])}{card.context?` · ${card.context}`:''}</Text></HStack>
     <Button onPress={()=>props.onPractice(card)} modifiers={[buttonStyle(glass?'glassProminent':'borderedProminent'),controlSize('large'),tint(tokens.colors.text),disabled(!props.enabled)]}>
      <HStack spacing={8} modifiers={[frame({maxWidth:Infinity,minHeight:32})]}><Image systemName="mic.fill" size={16} color={tokens.colors.background}/><Text modifiers={[font({textStyle:'headline'}),foregroundStyle(tokens.colors.background)]}>{t('練習する')}</Text></HStack>
     </Button>
    </VStack></ScrollView>
    <Toolbar.Content>
     <ToolbarItem placement="topBarTrailing"><Button label={t('編集する')} systemImage="pencil" modifiers={[disabled(!props.enabled)]} onPress={()=>props.onEdit(card)}/></ToolbarItem>
     <ToolbarItem placement="topBarTrailing"><Menu label={<Image systemName="ellipsis"/>} modifiers={[accessibilityLabel(t('{phrase}の操作',{phrase:card.japanese}))]}>
      <Button label={t('詳細・履歴')} systemImage="clock.arrow.circlepath" onPress={()=>props.onOpen(card)}/>
      <Button label={t('削除する')} systemImage="trash" role="destructive" modifiers={[disabled(!props.enabled)]} onPress={()=>remove(card)}/>
     </Menu></ToolbarItem>
    </Toolbar.Content>
   </Toolbar>
  </NavigationDestination>:null})}
 </NavigationStack></Host>;
}
