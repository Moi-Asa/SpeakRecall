/** SpeakRecall's page in the ChatGPT directory. Empty until the review passes; filling it in also offers saving. */
export const CHATGPT_APP_URL='';
export const CHATGPT_HOME='https://chatgpt.com/';
export const chatgptPrompts={
 talk:'英語で会話の練習をしたいです。短い英語で話しかけて、まちがいはそのつど短く教えてください。',
 save:'SpeakRecallを使って英会話の練習をしよう。「今日はここまで」と言ったら、役立つ表現を最大3件選んでSpeakRecallに保存して。',
} as const;
export const chatgptPrompt=(appUrl:string=CHATGPT_APP_URL)=>appUrl?chatgptPrompts.save:chatgptPrompts.talk;
/** Takes one of the fixed prompts. Learners' phrases never go into the address. */
export const chatgptChatUrl=(prompt:string)=>`${CHATGPT_HOME}?q=${encodeURIComponent(prompt)}`;
