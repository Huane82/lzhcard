import argon2 from 'argon2';
import crypto from 'node:crypto';

export async function hashPasswordArgon2id(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1
  });
}

export async function verifyPasswordArgon2id(
  storedHash: string,
  plainPassword: string
): Promise<boolean> {
  try {
    return await argon2.verify(storedHash, plainPassword);
  } catch {
    return false;
  }
}

export interface FirebaseScryptConfig {
  signerKeyB64: string;
  saltSeparatorB64: string;
  rounds: number;
  memCost: number;
}

/**
 * Verifies legacy passwords imported from Firebase Auth (modified scrypt + AES-256-CTR).
 * On first successful login, auth routes immediately rehash and upgrade the row to Argon2id.
 */
export function verifyFirebaseScryptPassword(
  plainPassword: string,
  saltB64: string,
  storedHashB64: string,
  cfg: FirebaseScryptConfig
): boolean {
  if (!cfg.signerKeyB64 || !saltB64 || !storedHashB64) return false;

  try {
    const salt = Buffer.from(saltB64, 'base64');
    const saltSep = cfg.saltSeparatorB64 ? Buffer.from(cfg.saltSeparatorB64, 'base64') : Buffer.alloc(0);
    const signerKey = Buffer.from(cfg.signerKeyB64, 'base64');
    const expectedHash = Buffer.from(storedHashB64, 'base64');

    if (signerKey.length !== 32 || expectedHash.length === 0) return false;

    const N = 1 << cfg.memCost;
    const r = cfg.rounds;
    const p = 1;
    const combinedSalt = Buffer.concat([salt, saltSep]);

    const derivedKey = crypto.scryptSync(Buffer.from(plainPassword, 'utf8'), combinedSalt, 32, {
      N,
      r,
      p,
      maxmem: 128 * N * r + 8 * 1024 * 1024
    });

    const cipher = crypto.createCipheriv('aes-256-ctr', derivedKey, Buffer.alloc(16, 0));
    const computedHash = Buffer.concat([cipher.update(signerKey), cipher.final()]);

    if (computedHash.length !== expectedHash.length) return false;
    return crypto.timingSafeEqual(computedHash, expectedHash);
  } catch {
    return false;
  }
}
