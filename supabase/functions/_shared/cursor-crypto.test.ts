import { assertEquals, assertRejects } from "jsr:@std/assert@1.0.10";
import { decodeCursor, encodeCursor } from "./cursor-crypto.ts";

const secret = "test-only-cursor-encryption-secret-32-bytes";
const binding = {
  contract_version: "v1.reconciliation.1",
  query_version: "v1-exceptions-2026-12-10.1",
  exception_family: "cement_saved_line_overlap",
  date_from: "2026-11-01",
  date_to: "2026-11-30",
  limit: 100,
};

Deno.test("cursor round-trip preserves encrypted keyset value", async () => {
  const now = 1_800_000_000_000;
  const token = await encodeCursor(binding, "opaque-internal-row-key-123", secret, now);
  const decoded = await decodeCursor(token, binding, secret, now + 1000);
  assertEquals(decoded.last_key, "opaque-internal-row-key-123");
  assertEquals(decoded.issued_at, now);
});

Deno.test("cursor cannot be reused with different filters or family", async () => {
  const token = await encodeCursor(binding, "internal-key", secret, 1_800_000_000_000);
  await assertRejects(() => decodeCursor(token, { ...binding, limit: 50 }, secret, 1_800_000_001_000));
  await assertRejects(() => decodeCursor(token, { ...binding, exception_family: "invalid_quantity" }, secret, 1_800_000_001_000));
});

Deno.test("cursor rejects tampering and expiry", async () => {
  const now = 1_800_000_000_000;
  const token = await encodeCursor(binding, "internal-key", secret, now);
  const changed = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
  await assertRejects(() => decodeCursor(changed, binding, secret, now + 1000));
  await assertRejects(() => decodeCursor(token, binding, secret, now + 15 * 60 * 1000 + 1));
});

Deno.test("cursor requires a sufficiently long secret and bounded last key", async () => {
  await assertRejects(() => encodeCursor(binding, "key", "short", 1_800_000_000_000));
  await assertRejects(() => encodeCursor(binding, "x".repeat(513), secret, 1_800_000_000_000));
});
