/** Titel-Helfer ohne Server-Abhängigkeiten (auch im Browser nutzbar). */

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

/** „Rote Linsen Dal mit Basmati-Reis“ → „Rote Linsen Dal“ */
export function shortTitleFor(title: string): string {
  const head = title.split(/\s+(?:mit|und|auf|in|à la)\s+|\s+[–—-]\s+|:\s*/i)[0].trim();
  const base = head.length >= 4 ? head : title;
  if (base.length <= 26) return base;
  const words = base.split(/\s+/);
  let out = "";
  for (const w of words) {
    if ((out + " " + w).trim().length > 24) break;
    out = (out + " " + w).trim();
  }
  return out ? `${out}…` : `${base.slice(0, 24)}…`;
}
