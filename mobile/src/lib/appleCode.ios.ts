import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { appleLoginAvailable } from "./appleLogin";

/** A one-time code, valid for five minutes, that lets the server end the Apple link. Nothing is kept here. */
export async function appleDeletionCode(): Promise<{ state: "unavailable" | "cancelled" } | { state: "confirmed"; code: string }> {
  if (!(await appleLoginAvailable())) return { state: "unavailable" };
  const state = Crypto.randomUUID();
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [], state });
    if (!credential.authorizationCode || credential.state !== state) throw new Error("code");
    return { state: "confirmed", code: credential.authorizationCode };
  } catch (cause) {
    if ((cause as { code?: string } | null)?.code === "ERR_REQUEST_CANCELED") return { state: "cancelled" };
    throw new Error("Appleの確認を完了できませんでした。もう一度お試しください。");
  }
}
