/**
 * AGY Context — Lightweight BigInt-Safe Protobuf Wire Decoder.
 * Zero external dependencies. Decodes varints, length-delimited bytes, and clean UTF-8 strings.
 */

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

export function decodeVarint(buf, pos) {
  let result = 0n;
  let shift = 0n;
  const n = buf.length;
  while (pos < n) {
    const b = buf[pos++];
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return [Number(result <= 9007199254740991n ? result : 0n), pos];
    }
    shift += 7n;
    if (shift > 70n) return null;
  }
  return null;
}

export function parseProto(buf) {
  if (!buf || !buf.length) return [];
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let pos = 0;
  const n = u8.length;
  const fields = [];
  while (pos < n) {
    const tagRes = decodeVarint(u8, pos);
    if (!tagRes) return null;
    const tag = tagRes[0];
    pos = tagRes[1];
    const fieldNum = Math.floor(tag / 8);
    const wireType = tag & 7;
    if (fieldNum <= 0) return null;
    if (wireType === 0) {
      const valRes = decodeVarint(u8, pos);
      if (!valRes) return null;
      fields.push([fieldNum, 'varint', valRes[0]]);
      pos = valRes[1];
    } else if (wireType === 1) {
      if (pos + 8 > n) return null;
      pos += 8;
    } else if (wireType === 2) {
      const lenRes = decodeVarint(u8, pos);
      if (!lenRes) return null;
      const len = lenRes[0];
      pos = lenRes[1];
      if (len < 0 || pos + len > n) return null;
      fields.push([fieldNum, 'bytes', u8.subarray(pos, pos + len)]);
      pos += len;
    } else if (wireType === 5) {
      if (pos + 4 > n) return null;
      pos += 4;
    } else {
      return null;
    }
  }
  return fields;
}

export function asUtf8(raw) {
  if (!raw || !raw.length) return '';
  let s;
  try {
    s = UTF8_DECODER.decode(raw);
  } catch {
    return null;
  }
  let bad = 0;
  const sampleLen = Math.min(s.length, 512);
  for (let i = 0; i < sampleLen; i++) {
    const code = s.charCodeAt(i);
    if (code < 32 && code !== 10 && code !== 13 && code !== 9) bad++;
  }
  if (sampleLen > 0 && bad / sampleLen > 0.05) return null;
  return s;
}

export function getFirst(fields, num, kind = null) {
  if (!fields) return null;
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (f[0] === num && (kind === null || f[1] === kind)) return f[2];
  }
  return null;
}

export function getAll(fields, num, kind = null) {
  if (!fields) return [];
  const out = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (f[0] === num && (kind === null || f[1] === kind)) out.push(f[2]);
  }
  return out;
}
