import { Linking } from "react-native";
import { CHATGPT_HOME, chatgptChatUrl, chatgptPrompt } from "../../../shared/chatgptLink";
import { uiText as t } from "./uiLanguage";

/** Leaves the app. The prompt is only a draft there; the learner sends it. */
export async function openChatGpt() {
  try {
    await Linking.openURL(chatgptChatUrl(t(chatgptPrompt())));
  } catch {
    await Linking.openURL(CHATGPT_HOME).catch(() => {});
  }
}
