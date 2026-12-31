/** Family, full and PostScript names used by font renderers, from each SFNT face. */
export const readFontNames = (bytes: Uint8Array): string[] => {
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
  const names = new Set<string>();
  const readFace = (offset: number) => {
    const signature = u32(offset);
    if (![0x00010000, 0x4f54544f, 0x74727565].includes(signature))
      throw new Error("Choose a valid TrueType or OpenType font file.");
    const count = u16(offset + 4);
    check(offset + 12, count * 16);
    for (let i = 0; i < count; i++) {
      const table = offset + 12 + i * 16;
      if (u32(table) !== 0x6e616d65) continue;
      const start = u32(table + 8);
      const length = u32(table + 12);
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
  };
  if (u32(0) === 0x74746366) {
    const count = u32(8);
    check(12, count * 4);
    for (let i = 0; i < count; i++) readFace(u32(12 + i * 4));
  } else readFace(0);
  if (names.size === 0)
    throw new Error("No supported font family names were found in this file.");
  return [...names];
};

export const fontNamesMatch = (names: readonly string[], family: string) => {
  const normalize = (name: string) =>
    name.trim().replace(/^@/, "").toLowerCase();
  return names.some((name) => normalize(name) === normalize(family));
};
