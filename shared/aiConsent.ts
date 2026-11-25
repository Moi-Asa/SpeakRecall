/** Asked once per account on each device, before anything the learner wrote or said goes to the AI provider. */
export const aiConsentKey=(owner:string)=>`speakrecall.ai-consent.v1.${owner}`;
export const aiConsentText={
 title:'AIを使う前に',
 body:'入力した日本語・英語・場面と、iPhoneの音声回答を端末内で文字にした英文を、SpeakRecallのサーバーからOpenAIへ送ります。英訳、教材の作成、発話の評価に使います。音声そのものは送りません。',
 note:'同意しなくても、手動登録と復習は使えます。プライバシーの画面で、いつでも取り消せます。',
 agree:'同意して使う',decline:'使わない',
 declined:'AIを使うには、OpenAIへの送信に同意してください。手動登録と復習はそのまま使えます。',
 withdraw:'AIへの送信の同意を取り消す',withdrawn:'取り消しました。次にAIを使うときに、もう一度確認します。',
} as const;
type Store={read:(owner:string)=>Promise<string|null>|string|null;write:(owner:string,value:string)=>Promise<unknown>|unknown;remove:(owner:string)=>Promise<unknown>|unknown};
export function createAiConsent(store:Store,ask:(owner:string)=>Promise<boolean>){
 const given=new Set<string>(),asking=new Map<string,Promise<boolean>>();
 async function check(owner:string):Promise<boolean>{
  if(given.has(owner))return true;
  let saved:string|null=null;
  try{saved=await store.read(owner)}catch{/* Ask again when the answer cannot be read. */}
  if(saved==='agreed'){given.add(owner);return true}
  if(!await ask(owner))return false;
  given.add(owner);
  try{await store.write(owner,'agreed')}catch{/* The answer still holds until the app closes. */}
  return true;
 }
 return {
  /** Resolves when the account agreed. Throws when it did not, so nothing is sent. */
  async require(owner:string){
   let pending=asking.get(owner);
   if(!pending){pending=check(owner).finally(()=>asking.delete(owner));asking.set(owner,pending)}
   if(!await pending)throw new Error(aiConsentText.declined);
  },
  async withdraw(owner:string){given.delete(owner);await store.remove(owner)},
 };
}
