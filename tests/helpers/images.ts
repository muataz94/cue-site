const u32be = (value: number): number[] => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const u32le = (value: number): number[] => [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255];

export function png(width = 1, height = 1): Uint8Array {
  return new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...u32be(13), 73, 72, 68, 82, ...u32be(width), ...u32be(height), 8, 2, 0, 0, 0, 0, 0, 0, 0,
    ...u32be(0), 73, 69, 78, 68, 0, 0, 0, 0,
  ]);
}

export function jpeg(width = 1, height = 1): Uint8Array {
  return new Uint8Array([255, 216, 255, 192, 0, 17, 8, (height >> 8) & 255, height & 255, (width >> 8) & 255, width & 255, 3, 1, 17, 0, 2, 17, 0, 3, 17, 0, 255, 217]);
}

export function webp(width = 1, height = 1, animated = false): Uint8Array {
  const body = [86, 80, 56, 88, 10, 0, 0, 0, animated ? 2 : 0, 0, 0, 0, ...u32le(width - 1).slice(0, 3), ...u32le(height - 1).slice(0, 3)];
  return new Uint8Array([82, 73, 70, 70, ...u32le(4 + body.length), 87, 69, 66, 80, ...body]);
}

export function webpVp8(width = 1, height = 1): Uint8Array {
  const body = [86, 80, 56, 32, 10, 0, 0, 0, 0, 0, 0, 157, 1, 42, width & 255, (width >> 8) & 63, height & 255, (height >> 8) & 63];
  return new Uint8Array([82, 73, 70, 70, ...u32le(4 + body.length), 87, 69, 66, 80, ...body]);
}

export function webpVp8l(width = 1, height = 1, alpha = false): Uint8Array {
  const value = (width - 1) | ((height - 1) << 14) | (alpha ? 1 << 28 : 0);
  const body = [86, 80, 56, 76, 5, 0, 0, 0, 47, value & 255, (value >> 8) & 255, (value >> 16) & 255, (value >> 24) & 255];
  return new Uint8Array([82, 73, 70, 70, ...u32le(4 + body.length), 87, 69, 66, 80, ...body]);
}
