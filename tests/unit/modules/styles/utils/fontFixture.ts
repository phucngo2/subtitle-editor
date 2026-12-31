/** Minimal SFNT name table for metadata tests, not a renderable font. */
export const fontFixture = (family = "Arial") => {
  const bytes = new Uint8Array(46 + family.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x00010000);
  view.setUint16(4, 1);
  view.setUint32(12, 0x6e616d65);
  view.setUint32(20, 28);
  view.setUint32(24, bytes.length - 28);
  view.setUint16(30, 1);
  view.setUint16(32, 18);
  view.setUint16(34, 3);
  view.setUint16(36, 1);
  view.setUint16(38, 0x0409);
  view.setUint16(40, 1);
  view.setUint16(42, family.length * 2);
  for (let i = 0; i < family.length; i++)
    view.setUint16(46 + i * 2, family.charCodeAt(i));
  return bytes;
};
