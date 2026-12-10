import { assertEquals } from "jsr:@std/assert@1.0.10";
import { resolveServerApiKey } from "./diagnostics-auth.ts";

Deno.test("prefers the modern default Supabase secret key", () => {
  assertEquals(
    resolveServerApiKey('{"default":"sb_secret_modern"}', "legacy-service-role"),
    "sb_secret_modern",
  );
});

Deno.test("uses legacy service role only as a migration fallback", () => {
  assertEquals(resolveServerApiKey(null, "legacy-service-role"), "legacy-service-role");
  assertEquals(resolveServerApiKey('{"other":"sb_secret_named"}', "legacy-service-role"), "legacy-service-role");
});

Deno.test("rejects missing or malformed server key configuration", () => {
  assertEquals(resolveServerApiKey(null, null), null);
  assertEquals(resolveServerApiKey("{bad json", null), null);
});
