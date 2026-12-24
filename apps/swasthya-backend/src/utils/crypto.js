import crypto from 'node:crypto';

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plain), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, nStr, rStr, pStr, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(String(plain), salt, 64, {
    N: Number(nStr),
    r: Number(rStr),
    p: Number(pStr),
  });
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateNumericOtp(digits = 6) {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

export function hashOtp(otp, salt, secret) {
  return crypto.createHmac('sha256', secret).update(`${salt}:${otp}`).digest('hex');
}

export function verifyOtpHash(otp, salt, expectedHex, secret) {
  const computed = Buffer.from(hashOtp(String(otp).trim(), salt, secret), 'hex');
  const expected = Buffer.from(String(expectedHex), 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export function maskPhone(phone) {
  if (!phone) return 'Registered Channel';
  const digits = String(phone).replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 6)}****${digits.slice(-2)}`;
}
