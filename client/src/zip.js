// A plain .zip in the browser, files stored uncompressed: enough to hand a
// student a folder of small CSVs and PDFs without a dependency.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
// [value, byte width] pairs, little-endian.
const record = (fields) => {
  const out = new DataView(new ArrayBuffer(fields.reduce((n, [, w]) => n + w, 0)));
  let at = 0;
  for (const [v, w] of fields) { if (w === 4) out.setUint32(at, v, true); else out.setUint16(at, v, true); at += w; }
  return new Uint8Array(out.buffer);
};

/** files: [{ path: 'Folder/name.csv', bytes: ArrayBuffer }] → Blob */
export function zipFiles(files) {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const body = [];
  const directory = [];
  let offset = 0;
  for (const f of files) {
    const data = new Uint8Array(f.bytes);
    const name = new TextEncoder().encode(f.path);
    // Version 2.0, UTF-8 names (0x800), method 0 (stored).
    const common = [[20, 2], [0x800, 2], [0, 2], [time, 2], [date, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = record([[0x04034b50, 4], ...common]);
    body.push(local, name, data);
    directory.push(record([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), name);
    offset += local.length + name.length + data.length;
  }
  const size = directory.reduce((n, p) => n + p.length, 0);
  const end = record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]]);
  return new Blob([...body, ...directory, end], { type: 'application/zip' });
}
