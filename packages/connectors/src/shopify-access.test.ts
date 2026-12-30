import { createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { readIdToken } from "./shopify-access.ts";

const app = { clientId: "client-1", clientSecret: "test-secret" };
const now = Date.parse("2027-01-20T10:00:00Z");
const claims = {
  iss: "https://demo.myshopify.com/admin",
  dest: "https://demo.myshopify.com",
  aud: "client-1",
  nbf: now / 1000 - 10,
  exp: now / 1000 + 50,
};
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (change: object = {}, secret = app.clientSecret, header: object = { alg: "HS256", typ: "JWT" }) => {
  const text = `${encode(header)}.${encode({ ...claims, ...change })}`;
  return `${text}.${createHmac("sha256", secret).update(text).digest("base64url")}`;
};

test("reads the shop of a true ID token", () => {
  expect(readIdToken(token(), app, now)).toBe("demo.myshopify.com");
});

test("refuses every other ID token", () => {
  const evil = "https://evil.example.com";
  for (const bad of [
    "",
    "a.b",
    `${token()}=`,
    token({}, "wrong"),
    token({}, app.clientSecret, { alg: "none" }),
    token({ exp: now / 1000 - 1 }),
    token({ exp: undefined }),
    token({ nbf: now / 1000 + 60 }),
    token({ aud: "client-2" }),
    token({ iss: "https://other.myshopify.com/admin" }),
    token({ dest: evil, iss: `${evil}/admin` }),
    token({ dest: "https://demo.myshopify.com.evil.com", iss: "https://demo.myshopify.com.evil.com/admin" }),
  ]) {
    expect(readIdToken(bad, app, now), bad).toBeNull();
  }
  expect(() => readIdToken(token(), { ...app, clientSecret: "" }, now)).toThrow("empty");
});
