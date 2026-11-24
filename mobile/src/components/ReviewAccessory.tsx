import {Pressable,StyleSheet,Text,View} from 'react-native';
import {router} from 'expo-router';
import {NativeTabs} from 'expo-router/native-tabs';
import {SymbolView} from 'expo-symbols';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';
import {colors} from './ui';

/** Sits in the system's glass accessory above the tab bar (iOS 26), like a mini player. UIKit shows it inline when the bar minimizes. */
export function ReviewAccessory({count}:{count:number}){
 useUiLanguage();
 const inline=NativeTabs.BottomAccessory.usePlacement()==='inline';
 return <Pressable accessibilityRole="button" accessibilityLabel={`${t('復習')} · ${count===1?t('残り1フレーズ'):t('残り{count}フレーズ',{count})}`} onPress={()=>router.navigate('/review')} style={({pressed})=>[styles.bar,pressed&&styles.pressed]}>
  <SymbolView name="rectangle.stack" size={18} tintColor={colors.text}/>
  {!inline&&<Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={styles.title}>{t('復習')}</Text>}
  <Text maxFontSizeMultiplier={1.3} style={styles.count}>{count}</Text>
  <View style={styles.space}/>
  <SymbolView name="play.fill" size={18} tintColor={colors.text}/>
 </Pressable>;
}
const styles=StyleSheet.create({
 bar:{flex:1,minHeight:44,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:20},pressed:{opacity:.6},space:{flex:1},
 title:{fontSize:15,fontWeight:'600',color:colors.text},count:{fontSize:15,fontWeight:'600',fontVariant:['tabular-nums'],color:colors.muted},
});
