// Per-registration-session cache. No prompts or generated data leave the browser.
export class RequestCache<T> {
  private entries = new Map<string, Promise<T>>()
  request(key: string, generate: () => Promise<T>): Promise<T> {
    const existing = this.entries.get(key)
    if (existing) return existing
    const pending = Promise.resolve().then(generate)
    this.entries.set(key, pending)
    void pending.catch(() => { if (this.entries.get(key) === pending) this.entries.delete(key) })
    return pending
  }
  clear() { this.entries.clear() }
}
export function registrationKey(...values: string[]): string {
  return JSON.stringify(values.map((value) => value.trim()))
}
