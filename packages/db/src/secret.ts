import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Encrypts what we store about a shop's access, with AES-256-GCM.
// "owner" ties the text to its store: copied to another store, it cannot be read.

function readKey(key: string | undefined): Buffer {
  const bytes = Buffer.from(key ?? "", "base64");
  if (bytes.length !== 32) throw new Error("TOKEN_KEY must be 32 bytes in base64. See .env.example");
  return bytes;
}

export function encrypt(text: string, owner: string, key: string | undefined): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", readKey(key), iv).setAAD(Buffer.from(owner));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
}

export function decrypt(secret: string, owner: string, key: string | undefined): string {
  const [version, iv, tag, data] = secret.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Encrypted text not valid");
  const decipher = createDecipheriv("aes-256-gcm", readKey(key), Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(owner))
    .setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
