/**
 * Normalizes user input to E.164. Numbers without "+" are treated as Russian ones.
 * Returns null when the input is not a phone number.
 */
export function normalizePhone(input: string): string | null {
  const compact = input
    // \u2010-\u2015 are typographic dashes that come with copied numbers
    .replace(/[\s()./\-\u2010-\u2015]/g, "")
    // "+8 900..." is a common typo for "+7 900...": no country code starts with 89
    .replace(/^\+8(?=9\d{9}$)/, "+7");

  if (/^\+[1-9]\d{9,14}$/.test(compact)) {
    // Russian numbers have exactly 11 digits
    return compact.startsWith("+7") && compact.length !== 12 ? null : compact;
  }
  if (/^[78]\d{10}$/.test(compact)) return `+7${compact.slice(1)}`;
  if (/^9\d{9}$/.test(compact)) return `+7${compact}`;
  return null;
}
