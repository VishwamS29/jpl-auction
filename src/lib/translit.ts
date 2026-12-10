// English → Marathi (Devanagari) transliteration for names, using Google's
// free input-tools service ("Rohan Patil" → "रोहन पाटील"). Used when a
// player or team registers, so nobody has to type Marathi. If the service
// is unreachable, the name is saved without Marathi and the English name is
// shown instead; the admin can fill it in later.

const cache = new Map<string, string>();

export async function toMarathi(text: string): Promise<string> {
  const input = text.trim();
  if (!input) return '';
  const hit = cache.get(input);
  if (hit !== undefined) return hit;
  try {
    const url =
      'https://inputtools.google.com/request?itc=mr-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8&text=' +
      encodeURIComponent(input);
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(url, { signal: ctrl.signal });
    window.clearTimeout(timer);
    const data = await res.json();
    // ["SUCCESS", [[input, [candidate, ...], ...]]]
    const out: string = data?.[0] === 'SUCCESS' ? data[1]?.[0]?.[1]?.[0] ?? '' : '';
    if (out) cache.set(input, out);
    return out;
  } catch {
    return '';
  }
}
