type Options = {
  /** Adds an OS/2 table with this weight class. */
  weight?: number;
  italic?: boolean;
  /** Adds a format 12 character map covering these characters. */
  chars?: string;
  /** Adds this character map instead: (platform, encoding, subtable). */
  cmap?: [number, number, number[]];
};

const unicodeMap = (chars: string): [number, number, number[]] => {
  const codes = [...new Set(Array.from(chars, (c) => c.codePointAt(0)!))].sort(
    (a, b) => a - b,
  );
  const long = (value: number) => [value >>> 16, value & 0xffff];
  const groups = codes.flatMap((code, i) => [
    ...long(code),
    ...long(code),
    ...long(i + 1),
  ]);
  const length = 16 + codes.length * 12;
  return [
    3,
    10,
    [12, 0, ...long(length), 0, 0, ...long(codes.length), ...groups],
  ];
};

const words = (values: number[]) => {
  const bytes = new Uint8Array(values.length * 2);
  const view = new DataView(bytes.buffer);
  values.forEach((value, i) => view.setUint16(i * 2, value & 0xffff));
  return bytes;
};

/** Minimal SFNT font for metadata tests, not a renderable font. */
export const fontFixture = (family = "Arial", options: Options = {}) => {
  const nameLength = family.length * 2;
  const tables: [string, Uint8Array][] = [
    [
      "name",
      words([
        0,
        1,
        18,
        3,
        1,
        0x0409,
        1,
        nameLength,
        0,
        ...Array.from(family, (c) => c.charCodeAt(0)),
      ]),
    ],
  ];
  if (options.weight !== undefined || options.italic !== undefined) {
    const os2 = new Array<number>(32).fill(0);
    os2[2] = options.weight ?? 400;
    os2[31] = options.italic ? 1 : 0;
    tables.push(["OS/2", words(os2)]);
  }
  const cmap =
    options.cmap ??
    (options.chars === undefined ? undefined : unicodeMap(options.chars));
  if (cmap) {
    const [platform, encoding, subtable] = cmap;
    tables.push([
      "cmap",
      words([0, 1, platform, encoding, 0, 12, ...subtable]),
    ]);
  }
  const start = 12 + tables.length * 16;
  const bytes = new Uint8Array(
    tables.reduce((size, [, data]) => size + data.length, start),
  );
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x00010000);
  view.setUint16(4, tables.length);
  let offset = start;
  tables.forEach(([tag, data], i) => {
    const record = 12 + i * 16;
    for (let j = 0; j < 4; j++) view.setUint8(record + j, tag.charCodeAt(j));
    view.setUint32(record + 8, offset);
    view.setUint32(record + 12, data.length);
    bytes.set(data, offset);
    offset += data.length;
  });
  return bytes;
};
