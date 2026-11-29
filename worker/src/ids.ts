const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newId(prefix: 'sk' | 'tp', epochMs: number, random: (n: number) => Uint8Array): string {
  let time = BigInt(Math.max(0, Math.floor(epochMs)));
  let timePart = '';
  for (let index = 0; index < 10; index += 1) {
    timePart = ALPHABET.charAt(Number(time & 31n)) + timePart;
    time >>= 5n;
  }
  const bytes = random(10);
  if (bytes.length !== 10) throw new Error('random_length');
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  let randomPart = '';
  for (let index = 0; index < 16; index += 1) {
    randomPart = ALPHABET.charAt(Number(value & 31n)) + randomPart;
    value >>= 5n;
  }
  return `${prefix}_${timePart}${randomPart}`;
}
