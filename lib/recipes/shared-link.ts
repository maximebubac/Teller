/**
 * Web Share Target: Android/iOS-Apps teilen Links unterschiedlich – mal im Feld `url`,
 * oft aber im Fließtext (`text`, z. B. „Schau dir das an! https://vm.tiktok.com/…“).
 * Wir nehmen den ersten http(s)-Link aus url, text oder title.
 */
export function linkFromShare(params: { url?: string | null; text?: string | null; title?: string | null }): string | null {
  for (const field of [params.url, params.text, params.title]) {
    if (!field) continue;
    const match = field.match(/https?:\/\/[^\s<>"']+/i);
    if (match) return match[0].replace(/[),.!?]+$/, "");
  }
  return null;
}
