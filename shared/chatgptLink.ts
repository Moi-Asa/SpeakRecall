/** SpeakRecall's page in the ChatGPT directory. Empty until the review passes; filling it in also offers adding it. */
export const CHATGPT_APP_URL='';
export const CHATGPT_HOME='https://chatgpt.com/';
/** Nothing here can tell whether SpeakRecall is installed in ChatGPT. Naming it lets ChatGPT use it when it is, and the rest covers when it is not. */
export const chatgptPrompt='SpeakRecallで英会話の練習をしたいです。短い英語で話しかけて、まちがいはそのつど短く教えてください。SpeakRecallが使えるときは、「今日はここまで」と言ったら、私が英語で言えなかったことや不自然だった言い方を、最大3件選んでSpeakRecallに保存してください。使えないときは、会話だけで大丈夫です。';
/** How to save from a conversation, shown beside the saving setting. */
export const chatgptSteps=['ChatGPTでSpeakRecallを選び、英語で話す','言えないところは、日本語のままでいい','終わるときは「今日はここまで」と言う','保存の結果が出るまで、閉じずに待つ'];
/** Takes the fixed prompt. Learners' phrases never go into the address. */
export const chatgptChatUrl=(prompt:string)=>`${CHATGPT_HOME}?q=${encodeURIComponent(prompt)}`;
