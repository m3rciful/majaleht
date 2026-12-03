import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "./secrets";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("secrets", () => {
  it("encrypts and decrypts, with a new value every time", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "first-secret");
    const a = encryptSecret("pa$$wörd");
    const b = encryptSecret("pa$$wörd");
    expect(a).not.toBe(b);
    expect(a).not.toContain("pa$$");
    expect(decryptSecret(a)).toBe("pa$$wörd");
  });

  it("cannot read a value after the secret changed", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "first-secret");
    const stored = encryptSecret("password");
    vi.stubEnv("BETTER_AUTH_SECRET", "second-secret");
    expect(decryptSecret(stored)).toBeNull();
  });

  it("rejects a damaged or foreign value", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "first-secret");
    const [version, iv, tag, data] = encryptSecret("password").split(".");
    const flipped = `${data?.[0] === "A" ? "B" : "A"}${data?.slice(1)}`;
    expect(decryptSecret([version, iv, tag, flipped].join("."))).toBeNull();
    expect(decryptSecret("password")).toBeNull();
    expect(decryptSecret("v2.a.b.c")).toBeNull();
  });

  it("needs the secret in production", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => encryptSecret("password")).toThrow(/BETTER_AUTH_SECRET/);
  });
});
