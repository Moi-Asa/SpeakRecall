import {useEffect,useRef,useState} from 'react';
import {ScrollView,StyleSheet,Switch,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GlassButton} from '../components/GlassButton';
import {GlassSheet} from '../components/GlassSheet';
import {LiquidDock} from '../components/LiquidDock';
import {MotionText,AmbientResponse} from '../components/MotionText';
import {AppearancePreview} from '../components/Appearance';
import {ControlIcon} from '../components/ControlIcon';
import {ThinkingCapsule,ThinkingDots,ThinkingText} from '../components/Thinking';
import {ui,colors} from '../components/ui';
import {ProView} from './ProPanel';

export default function ComponentGallery(){
 const [reduced,setReduced]=useState(false),[solid,setSolid]=useState(false);
 return <AppearancePreview reduceMotion={reduced} solid={solid}><SafeAreaView style={styles.page}>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <Text accessibilityRole="header" style={ui.title}>Liquid Glass</Text><Text style={ui.note}>ASA-94 · Preview only · No network</Text>
   <View style={styles.setting}><Text style={ui.text}>Reduce Motion</Text><Switch accessibilityLabel="Reduce Motion preview" value={reduced} onValueChange={setReduced}/></View>
   <View style={styles.setting}><Text style={ui.text}>Solid surface</Text><Switch accessibilityLabel="Solid surface preview" value={solid} onValueChange={setSolid}/></View>
   <Samples/>
   <ProSample/>
  </ScrollView>
 </SafeAreaView></AppearancePreview>;
}
function Samples(){
 const [selected,setSelected]=useState(0),[calls,setCalls]=useState(0),[saved,setSaved]=useState(0),[busy,setBusy]=useState(false),[sheet,setSheet]=useState(false),[nested,setNested]=useState(false),[text,setText]=useState('Preview phrase'),[ambient,setAmbient]=useState(0);
 const pending=useRef<ReturnType<typeof setTimeout>|null>(null);
 const stop=()=>{if(pending.current)clearTimeout(pending.current);pending.current=null;setBusy(false)};
 useEffect(()=>()=>{if(pending.current)clearTimeout(pending.current)},[]);
 function run(){if(pending.current)return;setBusy(true);pending.current=setTimeout(()=>{pending.current=null;setBusy(false);setSaved(value=>value+1)},800)}
 return <>
  <Text accessibilityRole="header" style={ui.section}>GlassButton</Text>
  <GlassButton label="Normal" description="Press responds immediately" onPress={()=>setCalls(value=>value+1)}/>
  <GlassButton label="Primary" primary onPress={()=>{setCalls(value=>value+1);setAmbient(value=>value+1)}}/>
  <GlassButton label="Disabled" disabled onPress={()=>setCalls(value=>value+1000)}/>
  <GlassButton label="Loading" loading onPress={()=>setCalls(value=>value+1000)}/>
  <GlassButton label="Try again" error="Preview error. No request was sent." onPress={()=>setCalls(value=>value+1)}/>
  <Text style={ui.note} accessibilityLiveRegion="polite">Actions: {calls}</Text>
  <View style={{position:'relative'}}><AmbientResponse signal={ambient}/><MotionText transitionKey={saved} live><Text style={ui.text}>Saved: {saved}</Text></MotionText></View>
  <GlassButton label="Simulate save" loading={busy} onPress={run}/><GlassButton label="Cancel save" disabled={!busy} onPress={stop}/>
  <Text accessibilityRole="header" style={ui.section}>Thinking</Text><ThinkingCapsule label="Preview waiting"/>
  <View style={{alignItems:'center',gap:4}}><ControlIcon size={72} loading busyContent={<ThinkingDots size={28}/>} name="mic" fallback="♩" label="Preview microphone" onPress={()=>setCalls(value=>value+1000)}/><ThinkingText style={ui.note}>AI評価中…</ThinkingText></View>
  <Text accessibilityRole="header" style={ui.section}>LiquidDock</Text>
  <LiquidDock selected={selected} label="Preview navigation" items={['Review','Add','Phrases'].map((label,i)=>({id:label,label,onSelect:()=>setSelected(i)}))}/>
  <Text style={ui.note} accessibilityLiveRegion="polite">Selected: {['Review','Add','Phrases'][selected]}</Text>
  <Text accessibilityRole="header" style={ui.section}>GlassSheet</Text><GlassButton label="Open sheet" onPress={()=>setSheet(true)}/>
  <GlassSheet visible={sheet} title="Edit preview" onClose={()=>setSheet(false)}>
   <Text style={ui.note}>Swipe the header down, use Escape or close. Background controls cannot be activated.</Text>
   <TextInput accessibilityLabel="Preview phrase" value={text} onChangeText={setText} style={styles.input}/>
   <GlassButton label="Save preview" onPress={()=>{setSaved(value=>value+1);setSheet(false)}}/>
   <GlassButton label="Open nested sheet" onPress={()=>setNested(true)}/>
   <GlassSheet visible={nested&&sheet} title="Nested preview" onClose={()=>setNested(false)}><Text style={ui.text}>Only the top panel is interactive.</Text><GlassButton label="Done" onPress={()=>setNested(false)}/></GlassSheet>
  </GlassSheet>
 </>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:24,gap:16,maxWidth:700,width:'100%',alignSelf:'center'},setting:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:16},input:{color:colors.text,borderWidth:1,borderColor:colors.controlBorder,borderRadius:12,padding:12,minHeight:48}});

/** The Pro sheet with sample App Store prices; nothing is bought. */
function ProSample(){
 const [choice,setChoice]=useState<'com.moiasa.speakrecall.pro.monthly'|'com.moiasa.speakrecall.pro.yearly'>('com.moiasa.speakrecall.pro.yearly');
 const products=[{id:'com.moiasa.speakrecall.pro.monthly' as const,price:'¥900',period:'month' as const,amount:900,currency:'JPY'},{id:'com.moiasa.speakrecall.pro.yearly' as const,price:'¥9,000',period:'year' as const,amount:9000,currency:'JPY'}];
 return <View style={{gap:12,paddingTop:24}}><Text style={ui.section}>SpeakRecall Pro</Text>
  <ProView pro={false} subscription={null} products={products} choice={choice} onChoose={setChoice} busy={null} message="" onBuy={()=>{}} onRestore={()=>{}} onManage={()=>{}}/>
 </View>;
}
