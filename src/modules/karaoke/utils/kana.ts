/**
 * Hiragana syllables and their romaji readings, as used by Aegisub's karaoke matcher. Katakana follows the
 * same pattern at a fixed code point offset, so it is derived rather than listed.
 */
const HIRAGANA_PAIRS = `
あ a い i う u え e お o
か ka き ki く ku け ke こ ko が ga ぎ gi ぐ gu げ ge ご go
さ sa し shi す su せ se そ so ざ za じ ji ず zu ぜ ze ぞ zo
た ta ち chi つ tsu て te と to だ da ぢ ji づ zu で de ど do
な na に ni ぬ nu ね ne の no
は ha ひ hi ふ fu へ he ほ ho ば ba び bi ぶ bu べ be ぼ bo ぱ pa ぴ pi ぷ pu ぺ pe ぽ po
ま ma み mi む mu め me も mo
や ya ゆ yu よ yo ら ra り ri る ru れ re ろ ro わ wa を wo ん n
ぁ a ぃ i ぅ u ぇ e ぉ o ゃ ya ゅ yu ょ yo
きゃ kya きゅ kyu きょ kyo ぎゃ gya ぎゅ gyu ぎょ gyo
しゃ sha しゅ shu しょ sho じゃ ja じゅ ju じょ jo
ちゃ cha ちゅ chu ちょ cho にゃ nya にゅ nyu にょ nyo
ひゃ hya ひゅ hyu ひょ hyo びゃ bya びゅ byu びょ byo ぴゃ pya ぴゅ pyu ぴょ pyo
みゃ mya みゅ myu みょ myo りゃ rya りゅ ryu りょ ryo
`;

const KATAKANA_OFFSET = 0x60;
const HIRAGANA_RANGE = /^[\u3041-\u3096]+$/u;

const toKatakana = (text: string): string =>
  Array.from(text, (char) =>
    HIRAGANA_RANGE.test(char)
      ? String.fromCodePoint(char.codePointAt(0)! + KATAKANA_OFFSET)
      : char,
  ).join("");

const pairs: [kana: string, romaji: string][] = [];
const tokens = HIRAGANA_PAIRS.split(/\s+/).filter(Boolean);
for (let i = 0; i < tokens.length; i += 2) {
  const kana = tokens[i];
  const romaji = tokens[i + 1];
  pairs.push([kana, romaji], [toKatakana(kana), romaji]);
}

const byRomaji = new Map<string, string[]>();
const byKana = new Map<string, string[]>();
for (const [kana, romaji] of pairs) {
  byRomaji.set(romaji, [...(byRomaji.get(romaji) ?? []), kana]);
  byKana.set(kana, [...(byKana.get(kana) ?? []), romaji]);
}

/** Kana whose romaji reading is the start of the given text, longest reading first, as Aegisub searches. */
export const romajiToKana = (
  text: string,
): { kana: string; romaji: string }[] => {
  for (let length = Math.min(3, text.length); length > 0; length -= 1) {
    const romaji = text.slice(0, length);
    const kanas = byRomaji.get(romaji);
    if (kanas) return kanas.map((kana) => ({ kana, romaji }));
  }
  return [];
};

/** Romaji readings of an exact kana string. */
export const kanaToRomaji = (kana: string): string[] => byKana.get(kana) ?? [];

/** Whether a character is a hiragana or katakana character. */
export const isKana = (char: string): boolean =>
  /^[\u3040-\u30ff]$/u.test(char);
