export type ImageFailure = { ok: false; reason: 'unknown_type' | 'mime_mismatch' | 'truncated' | 'trailing_data' | 'animated' | 'markup' | 'too_large' | 'dimensions' };
type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';
export type ImageResult = { ok: true; mime: ImageMime; width: number; height: number } | ImageFailure;

const patterns = ['<svg', '<script', '<html', '<!doctype', '<iframe'].map((text) => [...text].map((char) => char.charCodeAt(0)));
const hasMarkup = (bytes: Uint8Array): boolean => patterns.some((pattern) => {
  for (let offset = 0; offset <= bytes.length - pattern.length; offset += 1) {
    let matched = true;
    for (let index = 0; index < pattern.length; index += 1) {
      const byte = bytes[offset + index];
      const wanted = pattern[index];
      if (byte === undefined || wanted === undefined || (byte >= 65 && byte <= 90 ? byte + 32 : byte) !== wanted) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
});

const u16be = (bytes: Uint8Array, offset: number): number => (bytes[offset] ?? 0) * 256 + (bytes[offset + 1] ?? 0);
const u32be = (bytes: Uint8Array, offset: number): number =>
  ((bytes[offset] ?? 0) * 16777216) + ((bytes[offset + 1] ?? 0) * 65536) + ((bytes[offset + 2] ?? 0) * 256) + (bytes[offset + 3] ?? 0);
const u32le = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] ?? 0) + ((bytes[offset + 1] ?? 0) * 256) + ((bytes[offset + 2] ?? 0) * 65536) + ((bytes[offset + 3] ?? 0) * 16777216);
const ascii = (bytes: Uint8Array, offset: number, text: string): boolean =>
  [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
const dimensions = (mime: ImageMime, width: number, height: number): ImageResult =>
  width < 1 || height < 1 || width > 2560 || height > 2560 ? { ok: false, reason: 'dimensions' } : { ok: true, mime, width, height };

const png = (bytes: Uint8Array): ImageResult => {
  if (bytes.length < 45 || u32be(bytes, 8) !== 13 || !ascii(bytes, 12, 'IHDR')) return { ok: false, reason: 'truncated' };
  let iend = -1;
  for (let index = 8; index <= bytes.length - 12; index += 1) {
    if (u32be(bytes, index) === 0 && ascii(bytes, index + 4, 'IEND')) iend = index;
  }
  if (iend < 0) return { ok: false, reason: 'truncated' };
  if (iend !== bytes.length - 12) return { ok: false, reason: 'trailing_data' };
  return dimensions('image/png', u32be(bytes, 16), u32be(bytes, 20));
};

const jpeg = (bytes: Uint8Array): ImageResult => {
  let eoi = -1;
  for (let index = 2; index < bytes.length - 1; index += 1) if (bytes[index] === 255 && bytes[index + 1] === 217) eoi = index;
  if (eoi < 0) return { ok: false, reason: 'truncated' };
  if (eoi !== bytes.length - 2) return { ok: false, reason: 'trailing_data' };
  let offset = 2;
  while (offset < eoi) {
    if (bytes[offset] !== 255) { offset += 1; continue; }
    const marker = bytes[offset + 1];
    if (marker === undefined) return { ok: false, reason: 'truncated' };
    const length = u16be(bytes, offset + 2);
    if (length < 2 || offset + 2 + length > bytes.length) return { ok: false, reason: 'truncated' };
    const sof = marker >= 192 && marker <= 207 && marker !== 196 && marker !== 200 && marker !== 204;
    if (sof) return dimensions('image/jpeg', u16be(bytes, offset + 7), u16be(bytes, offset + 5));
    offset += 2 + length;
  }
  return { ok: false, reason: 'truncated' };
};

const webp = (bytes: Uint8Array): ImageResult => {
  if (bytes.length < 20 || u32le(bytes, 4) !== bytes.length - 8) return { ok: false, reason: bytes.length < 20 ? 'truncated' : 'trailing_data' };
  if (ascii(bytes, 12, 'VP8X')) {
    if (bytes.length < 30) return { ok: false, reason: 'truncated' };
    if (((bytes[20] ?? 0) & 2) !== 0) return { ok: false, reason: 'animated' };
    const width = 1 + (bytes[24] ?? 0) + ((bytes[25] ?? 0) << 8) + ((bytes[26] ?? 0) << 16);
    const height = 1 + (bytes[27] ?? 0) + ((bytes[28] ?? 0) << 8) + ((bytes[29] ?? 0) << 16);
    return dimensions('image/webp', width, height);
  }
  if (ascii(bytes, 12, 'VP8L')) {
    if (bytes.length < 25 || bytes[20] !== 47) return { ok: false, reason: 'truncated' };
    const width = 1 + (bytes[21] ?? 0) + (((bytes[22] ?? 0) & 63) << 8);
    const height = 1 + (((bytes[22] ?? 0) & 192) >> 6) + ((bytes[23] ?? 0) << 2) + (((bytes[24] ?? 0) & 15) << 10);
    if (((bytes[24] ?? 0) & 16) !== 0) return { ok: false, reason: 'animated' };
    return dimensions('image/webp', width, height);
  }
  if (ascii(bytes, 12, 'VP8 ')) {
    if (bytes.length < 30 || bytes[23] !== 157 || bytes[24] !== 1 || bytes[25] !== 42) return { ok: false, reason: 'truncated' };
    return dimensions('image/webp', u16be(bytes, 26) & 16383, u16be(bytes, 28) & 16383);
  }
  return { ok: false, reason: 'unknown_type' };
};

export function sniffImage(bytes: Uint8Array, declaredMime: string): ImageResult {
  if (bytes.length > 409600) return { ok: false, reason: 'too_large' };
  if (hasMarkup(bytes)) return { ok: false, reason: 'markup' };
  let mime: 'image/png' | 'image/jpeg' | 'image/webp' | null = null;
  if (bytes.length >= 8 && bytes[0] === 137 && ascii(bytes, 1, 'PNG') && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10) mime = 'image/png';
  else if (bytes[0] === 255 && bytes[1] === 216) mime = 'image/jpeg';
  else if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) mime = 'image/webp';
  if (mime === null) return { ok: false, reason: 'unknown_type' };
  if (declaredMime !== mime) return { ok: false, reason: 'mime_mismatch' };
  return mime === 'image/png' ? png(bytes) : mime === 'image/jpeg' ? jpeg(bytes) : webp(bytes);
}
