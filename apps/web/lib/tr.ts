import { AMHARIC } from './amharic';

// Set by useTranslation() / setLanguage() in i18n.ts. A component that calls tr() must therefore
// call useTranslation() itself or be rendered by one that does.
let active: 'en' | 'am' = 'en';

export function setActiveLanguage(lang: 'en' | 'am') {
  active = lang;
}

const has = (key: string) => Object.prototype.hasOwnProperty.call(AMHARIC, key);

const fill = (text: string, args: unknown[]) =>
  text.replace(/\{(\d+)\}/g, (_, i) => (args[+i] === undefined || args[+i] === null ? '' : String(args[+i])));

let patterns: { regex: RegExp; amharic: string; order: number[] }[] | null = null;

// Server messages arrive already filled in ("Table "T01" already exists."), so they are
// matched against the templates in the dictionary, most specific first.
function getPatterns() {
  if (!patterns) {
    patterns = Object.keys(AMHARIC)
      .filter((key) => /\{\d+\}/.test(key) && (key.replace(/\{\d+\}/g, '').match(/[A-Za-z]/g) || []).length >= 3)
      .sort((a, b) => b.replace(/\{\d+\}/g, '').length - a.replace(/\{\d+\}/g, '').length)
      .map((key) => {
        const order: number[] = [];
        const source = key
          .split(/(\{\d+\})/)
          .map((part) => {
            const slot = part.match(/^\{(\d+)\}$/);
            if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            order.push(+slot[1]);
            return '([\\s\\S]*?)';
          })
          .join('');
        return { regex: new RegExp(`^${source}$`), amharic: AMHARIC[key], order };
      });
  }
  return patterns;
}

function toAmharic(text: string): string {
  if (has(text)) return AMHARIC[text];
  if (!/[A-Za-z]{2}/.test(text)) return text;
  // Dishes and categories are saved as "Cheese Burger / ቺዝ በርገር": show the Amharic half
  const bilingual = text.match(/^[^\u1200-\u137f]+ \/ ([\u1200-\u137f][^/]*)$/);
  if (bilingual) return bilingual[1].trim();
  for (const { regex, amharic, order } of getPatterns()) {
    const match = text.match(regex);
    if (!match) continue;
    const args: string[] = [];
    order.forEach((slot, i) => (args[slot] = toAmharic(match[i + 1])));
    return fill(amharic, args);
  }
  return text;
}

/** Shows `text` in the language chosen by the user. Text with no translation stays as it is. */
export function tr(text: string | null | undefined, ...args: unknown[]): string {
  if (!text) return '';
  if (active !== 'am') return args.length ? fill(text, args) : text;
  if (!args.length) return toAmharic(text);
  return fill(has(text) ? AMHARIC[text] : text, args.map((a) => (typeof a === 'string' ? toAmharic(a) : a)));
}

/**
 * Phone notifications arrive while the app is closed, so the service worker (public/sw.js) needs
 * its own copy of the dictionary. An empty copy means English.
 */
export async function savePushLanguage(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await caches.open('nitsuh-language');
    const body = JSON.stringify(active === 'am' ? AMHARIC : {});
    await cache.put('/push-dictionary', new Response(body, { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    // Notifications simply stay in English
  }
}

/** Locale for dates and times: Amharic month and day names when Amharic is on. */
export function dateLocale(): string[] {
  return active === 'am' ? ['am-ET'] : [];
}
