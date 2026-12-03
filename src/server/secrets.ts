// Encryption of secrets kept in the database (passwords of a building's
// accounts at outside services). AES-256-GCM with a key derived from
// BETTER_AUTH_SECRET, so a database dump alone does not reveal them. After a
// change of BETTER_AUTH_SECRET old secrets cannot be read: they are entered
// again.
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const VERSION = "v1";
const DEV_SECRET = "majaleht-development-only";

function key(): Buffer {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    (process.env.NODE_ENV === "production" ? undefined : DEV_SECRET);
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return Buffer.from(hkdfSync("sha256", secret, "", "majaleht secrets v1", 32));
}

/** `v1.<iv>.<tag>.<ciphertext>`, base64url. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
    .join(".");
}

/** The secret, or null if it cannot be read (other key, damaged value). */
export function decryptSecret(stored: string): string | null {
  const [version, iv, tag, data, ...rest] = stored.split(".");
  if (version !== VERSION || !iv || !tag || data === undefined || rest.length)
    return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key(),
      Buffer.from(iv, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(data, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
