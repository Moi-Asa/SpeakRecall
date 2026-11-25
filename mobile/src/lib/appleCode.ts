/** Only iOS can ask Apple for a code. */
export async function appleDeletionCode(): Promise<{ state: "unavailable" | "cancelled" } | { state: "confirmed"; code: string }> {
  return { state: "unavailable" };
}
