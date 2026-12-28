// Reading of a ZIP file (the import of word sets). No libraries: the browser unpacks with DecompressionStream.
// Only what is needed: files that are stored (0) or deflated (8); no passwords, no ZIP64.
// readZip(buffer, { maxEntries, maxBytes }) -> [{ name, bytes }]  (name: path inside the archive, with "/")
// Folders, hidden files and "__MACOSX" are skipped. An archive that cannot be read throws an Error.

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(buffer, { maxEntries = 1000, maxBytes = 8 * 1024 * 1024 } = {}) {
  const view = new DataView(buffer);
  const data = new Uint8Array(buffer);
  // The end record is in the last 64 KB
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 22 - 65535); i--) {
    if (u32(view, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("not a zip");
  const count = u16(view, end + 10);
  let pos = u32(view, end + 16);
  if (count > maxEntries * 4) throw new Error("too many files");
  const decoder = new TextDecoder("utf-8");
  const out = [];
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (u32(view, pos) !== 0x02014b50) throw new Error("bad directory");
    const flags = u16(view, pos + 8);
    const method = u16(view, pos + 10);
    const compressed = u32(view, pos + 20);
    const size = u32(view, pos + 24);
    const nameLen = u16(view, pos + 28);
    const extraLen = u16(view, pos + 30);
    const commentLen = u16(view, pos + 32);
    const local = u32(view, pos + 42);
    const name = decoder.decode(data.subarray(pos + 46, pos + 46 + nameLen)).replace(/\\/g, "/");
    pos += 46 + nameLen + extraLen + commentLen;
    const parts = name.split("/");
    const hidden = parts.some((p) => p.startsWith(".") || p === "__MACOSX");
    if (name.endsWith("/") || hidden || (flags & 1)) continue;
    if (out.length >= maxEntries) throw new Error("too many files");
    if (u32(view, local) !== 0x04034b50) throw new Error("bad file header");
    const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
    const raw = data.subarray(start, start + compressed);
    if (size > maxBytes || (total += size) > maxBytes * 4) throw new Error("too large");
    if (method === 0) out.push({ name, bytes: raw.slice() });
    else if (method === 8) out.push({ name, bytes: await inflate(raw) });
  }
  return out;
}

// ---- Writing: files that are only stored (the word sets are small) ----
let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// [{ name, text }] -> Uint8Array of a ZIP (names in UTF-8)
export function writeZip(files, date = new Date()) {
  const enc = new TextEncoder();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const parts = [];
  const central = [];
  let offset = 0;
  const push = (bytes) => {
    parts.push(bytes);
    offset += bytes.length;
  };
  for (const file of files) {
    const name = enc.encode(file.name);
    const body = enc.encode(file.text);
    const crc = crc32(body);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true); // names are UTF-8
    head.setUint16(10, dosTime, true);
    head.setUint16(12, dosDate, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, body.length, true);
    head.setUint32(22, body.length, true);
    head.setUint16(26, name.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(12, dosTime, true);
    entry.setUint16(14, dosDate, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, body.length, true);
    entry.setUint32(24, body.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);
    push(new Uint8Array(head.buffer));
    push(name);
    push(body);
  }
  const start = offset;
  central.forEach(push);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, offset - start, true);
  end.setUint32(16, start, true);
  push(new Uint8Array(end.buffer));
  const out = new Uint8Array(offset);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
