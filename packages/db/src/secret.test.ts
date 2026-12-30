import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { decrypt, encrypt } from "./secret.ts";

const key = randomBytes(32).toString("base64");

test("only the same key and the same store can read the text", () => {
  const secret = encrypt("shpat_example", "store-1", key);
  expect(secret).not.toContain("shpat_example");
  expect(encrypt("shpat_example", "store-1", key)).not.toBe(secret);
  expect(decrypt(secret, "store-1", key)).toBe("shpat_example");
  expect(() => decrypt(secret, "store-2", key)).toThrow();
  expect(() => decrypt(secret, "store-1", randomBytes(32).toString("base64"))).toThrow();
  expect(() => decrypt(`${secret.slice(0, -2)}AA`, "store-1", key)).toThrow();
});

test("refuses a missing or short key", () => {
  expect(() => encrypt("text", "store-1", undefined)).toThrow("TOKEN_KEY");
  expect(() => encrypt("text", "store-1", "c2hvcnQ=")).toThrow("TOKEN_KEY");
});
