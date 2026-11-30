import type { ExpoSpeechRecognitionModuleType } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';
export const SPEECH_PERMISSION='音声認識の許可が必要です。設定を確認してください。';
export class DeviceSpeechCapture {
  private subscriptions: {remove:()=>void}[] = [];
  private limit?: ReturnType<typeof setTimeout>;
  private grace?: ReturnType<typeof setTimeout>;
  private cancelled = false;
  private done = false;
  // An aborted session can still send its end. Only this session's own signs of life count.
  private live = false;
  private stopping = false;
  private text = '';
  private lastVoice = 0;
  private module:ExpoSpeechRecognitionModuleType;
  private completed:(text:string)=>void;
  private failed:(message:string)=>void;
  private partial:(text:string)=>void;
  constructor(module:ExpoSpeechRecognitionModuleType,completed:(text:string)=>void,failed:(message:string)=>void,partial:(text:string)=>void=()=>{}){this.module=module;this.completed=completed;this.failed=failed;this.partial=partial;}
  async start() {
    const permission = await this.module.requestPermissionsAsync();
    if (this.cancelled) return;
    if (!permission.granted) throw Error(SPEECH_PERMISSION);
    this.subscriptions = [
      this.module.addListener('start', () => {this.live=true;}),
      this.module.addListener('result', event => {if(this.cancelled||this.done)return;this.live=true;this.text=(event.results[0]?.transcript??this.text).slice(0,500);this.partial(this.text);}),
      this.module.addListener('end', () => {if(this.live||this.stopping)this.complete();}),
      this.module.addListener('error', () => {
        if (this.cancelled || this.done) return;
        this.done = true; this.cleanup(); this.module.abort();
        this.failed('端末内で認識できませんでした。もう一度お試しください。');
      }),
      this.module.addListener('volumechange', event => {
        if (event.value > 0) {this.lastVoice = Date.now();this.live=true;}
        else if (this.lastVoice && Date.now()-this.lastVoice >= 2000) this.stop();
      }),
    ];
    this.module.start({lang:'en-US',requiresOnDeviceRecognition:true,interimResults:true,
      continuous:true,recordingOptions:{persist:false},volumeChangeEventOptions:{enabled:true,intervalMillis:100}});
    this.limit = setTimeout(()=>this.stop(),14500);
  }
  stop() {
    if (this.stopping || this.cancelled || this.done) return;
    this.stopping=true; clearTimeout(this.limit); this.module.stop();
    if(this.done)return;
    this.grace=setTimeout(()=>{this.complete();this.module.abort();},2000);
  }
  private complete() {
    if (this.cancelled || this.done) return;
    this.done=true;this.cleanup();
    const text=this.text.trim().slice(0,500);this.text='';
    if(text)this.completed(text);else this.failed('英語を認識できませんでした。もう一度お試しください。');
  }
  private cleanup() {
    clearTimeout(this.limit);clearTimeout(this.grace);
    this.subscriptions.forEach(sub=>sub.remove());this.subscriptions=[];
  }
  cancel() {this.cancelled=true;this.cleanup();this.text='';this.module.abort();}
}
