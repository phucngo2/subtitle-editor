export type FontFace = {
  /** Family, full and PostScript names used by font renderers. */
  names: string[];
  bold: boolean;
  italic: boolean;
  /** OS/2 weight class: 400 is regular and 700 is bold. */
  weight: number;
  /** Null when the face has no character map this parser understands. */
  hasGlyph: ((codePoint: number) => boolean) | null;
};

/** Every face of a TrueType or OpenType file or collection. */
export const readFontFaces = (bytes: Uint8Array): FontFace[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const check = (offset: number, length: number) => {
    if (offset < 0 || offset + length > bytes.length)
      throw new Error(
        "The font file is truncated or has invalid table offsets.",
      );
  };
  const u16 = (offset: number) => {
    check(offset, 2);
    return view.getUint16(offset);
  };
  const u32 = (offset: number) => {
    check(offset, 4);
    return view.getUint32(offset);
  };
  /** Reads one character-map subtable, or null when its format is not supported. */
  const readCmap = (start: number): FontFace["hasGlyph"] => {
    const format = u16(start);
    if (format === 0) return (c) => c < 256 && bytes[start + 6 + c] > 0;
    if (format === 6) {
      const first = u16(start + 6);
      const count = u16(start + 8);
      check(start + 10, count * 2);
      return (c) =>
        c >= first &&
        c < first + count &&
        u16(start + 10 + (c - first) * 2) > 0;
    }
    if (format === 4) {
      const size = u16(start + 6);
      check(start + 16, size * 4);
      return (c) => {
        for (let i = 0; c <= 0xffff && i < size; i += 2) {
          if (u16(start + 14 + i) < c) continue;
          const first = u16(start + 16 + size + i);
          if (first > c) return false;
          const delta = u16(start + 16 + size * 2 + i);
          const rangeAt = start + 16 + size * 3 + i;
          const range = u16(rangeAt);
          if (range === 0) return ((c + delta) & 0xffff) !== 0;
          const glyph = u16(rangeAt + range + (c - first) * 2);
          return glyph !== 0 && ((glyph + delta) & 0xffff) !== 0;
        }
        return false;
      };
    }
    if (format === 12) {
      const count = u32(start + 12);
      check(start + 16, count * 12);
      return (c) => {
        for (let i = 0; i < count; i++) {
          const group = start + 16 + i * 12;
          if (c >= u32(group) && c <= u32(group + 4))
            return u32(group + 8) + c - u32(group) !== 0;
        }
        return false;
      };
    }
    return null;
  };
  /** Picks the widest Unicode character map, falling back to symbol and Mac maps. */
  const readCharacterMap = (start: number): FontFace["hasGlyph"] => {
    const maps = Array.from({ length: u16(start + 2) }, (_, i) => {
      const record = start + 4 + i * 8;
      const platform = u16(record);
      const encoding = u16(record + 2);
      const offset = start + u32(record + 4);
      const symbol = platform === 3 && encoding === 0;
      let rank = 0;
      if ((platform === 3 && encoding === 10) || u16(offset) === 12) rank = 4;
      else if ((platform === 3 && encoding === 1) || platform === 0) rank = 3;
      else if (symbol) rank = 2;
      else if (platform === 1 && encoding === 0) rank = 1;
      return { offset, rank, symbol };
    }).sort((a, b) => b.rank - a.rank);
    for (const { offset, rank, symbol } of maps) {
      const map = rank > 0 ? readCmap(offset) : null;
      // Symbol fonts store their characters in the private use area.
      if (map) return symbol ? (c) => map(c) || map(0xf000 + c) : map;
    }
    return null;
  };
  const faces: FontFace[] = [];
  const readFace = (offset: number) => {
    const signature = u32(offset);
    if (![0x00010000, 0x4f54544f, 0x74727565].includes(signature))
      throw new Error("Choose a valid TrueType or OpenType font file.");
    const count = u16(offset + 4);
    check(offset + 12, count * 16);
    const tables = new Map<number, { start: number; length: number }>();
    for (let i = 0; i < count; i++) {
      const table = offset + 12 + i * 16;
      tables.set(u32(table), {
        start: u32(table + 8),
        length: u32(table + 12),
      });
    }
    const table = (tag: string, minimum: number) => {
      const key = [...tag].reduce((n, c) => n * 256 + c.charCodeAt(0), 0);
      const found = tables.get(key);
      if (!found || found.length < minimum) return null;
      check(found.start, found.length);
      return found;
    };
    const names = new Set<string>();
    const nameTable = tables.get(0x6e616d65);
    if (nameTable) {
      const { start, length } = nameTable;
      check(start, length);
      if (length < 6) throw new Error("The font's name table is invalid.");
      const records = u16(start + 2);
      const strings = start + u16(start + 4);
      if (6 + records * 12 > length)
        throw new Error("The font's name records are invalid.");
      for (let j = 0; j < records; j++) {
        const record = start + 6 + j * 12;
        const platform = u16(record);
        const encoding = u16(record + 2);
        const nameId = u16(record + 6);
        if (![1, 4, 6, 16].includes(nameId)) continue;
        const size = u16(record + 8);
        const position = strings + u16(record + 10);
        if (position < start || position + size > start + length)
          throw new Error("The font's name string is invalid.");
        const unicode =
          platform === 0 || (platform === 3 && [0, 1, 10].includes(encoding));
        if (!unicode && !(platform === 1 && encoding === 0)) continue;
        const value = new TextDecoder(unicode ? "utf-16be" : "macintosh")
          .decode(bytes.subarray(position, position + size))
          .replace(/\0/g, "")
          .trim();
        if (value) names.add(value);
      }
    }
    const os2 = table("OS/2", 64);
    const head = table("head", 46);
    const macStyle = head ? u16(head.start + 44) : 0;
    const selection = os2 ? u16(os2.start + 62) : 0;
    const cmap = table("cmap", 4);
    faces.push({
      names: [...names],
      bold: os2 ? u16(os2.start + 4) >= 600 : (macStyle & 1) > 0,
      italic: os2 ? (selection & 1) > 0 : (macStyle & 2) > 0,
      weight: os2 ? u16(os2.start + 4) : macStyle & 1 ? 700 : 400,
      hasGlyph: cmap ? readCharacterMap(cmap.start) : null,
    });
  };
  if (u32(0) === 0x74746366) {
    const count = u32(8);
    check(12, count * 4);
    for (let i = 0; i < count; i++) readFace(u32(12 + i * 4));
  } else readFace(0);
  if (faces.every((face) => face.names.length === 0))
    throw new Error("No supported font family names were found in this file.");
  return faces;
};

export const readFontNames = (bytes: Uint8Array): string[] => [
  ...new Set(readFontFaces(bytes).flatMap((face) => face.names)),
];

export const fontNamesMatch = (names: readonly string[], family: string) => {
  const normalize = (name: string) =>
    name.trim().replace(/^@/, "").toLowerCase();
  return names.some((name) => normalize(name) === normalize(family));
};
