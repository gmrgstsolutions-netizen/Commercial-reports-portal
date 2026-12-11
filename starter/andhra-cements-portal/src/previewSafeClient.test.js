import test from "node:test";
import assert from "node:assert/strict";
import {
  createPreviewSafeClient,
  PREVIEW_READ_ONLY_ERROR_CODE
} from "./previewSafeClient.js";

function fakeBuilder() {
  return {
    select() { return this; },
    eq() { return this; },
    insert() { throw new Error("write reached fake backend"); },
    upsert() { throw new Error("write reached fake backend"); },
    update() { throw new Error("write reached fake backend"); },
    delete() { throw new Error("write reached fake backend"); },
    then(resolve) { return Promise.resolve({ data: [], error: null }).then(resolve); }
  };
}

function fakeClient() {
  const calls = [];
  const client = {
    calls,
    from(table) {
      calls.push(["from", table]);
      return fakeBuilder();
    },
    rpc(name, args) {
      calls.push(["rpc", name, args]);
      return Promise.resolve({ data: [{ ok: true }], error: null });
    },
    storage: {
      from(bucket) {
        calls.push(["storage.from", bucket]);
        return {
          upload() { throw new Error("storage write reached fake backend"); },
          download() { return Promise.resolve({ data: "file", error: null }); }
        };
      }
    }
  };
  return client;
}

test("preview mode preserves read-only RPCs and SELECT queries", async () => {
  const raw = fakeClient();
  const safe = createPreviewSafeClient(raw, true);

  const rpc = await safe.rpc("get_dispatch_report", { p_date: "2026-12-01" });
  assert.equal(rpc.error, null);
  const query = await safe.from("dispatch_reports").select("*");
  assert.equal(query.error, null);
  assert.deepEqual(raw.calls.map(x => x[0]), ["rpc", "from"]);
});

test("preview mode blocks write RPCs before they reach the client", async () => {
  const raw = fakeClient();
  const safe = createPreviewSafeClient(raw, true);

  const result = await safe.rpc("replace_weighbridge_snapshot", { p_rows: [] });
  assert.equal(result.data, null);
  assert.equal(result.error.code, PREVIEW_READ_ONLY_ERROR_CODE);
  assert.deepEqual(raw.calls, []);
});

test("preview mode blocks table insert, upsert, update and delete", async () => {
  const raw = fakeClient();
  const safe = createPreviewSafeClient(raw, true);

  for (const method of ["insert", "upsert", "update", "delete"]) {
    const result = await safe.from("records")[method]({ sample: true });
    assert.equal(result.error.code, PREVIEW_READ_ONLY_ERROR_CODE);
  }
  assert.deepEqual(raw.calls.map(x => x[0]), ["from", "from", "from", "from"]);
});

test("preview mode blocks storage uploads but permits downloads", async () => {
  const raw = fakeClient();
  const safe = createPreviewSafeClient(raw, true);

  const upload = await safe.storage.from("imports").upload("sample.xlsx", new Uint8Array());
  assert.equal(upload.error.code, PREVIEW_READ_ONLY_ERROR_CODE);
  const download = await safe.storage.from("reports").download("sample.xlsx");
  assert.equal(download.error, null);
  assert.deepEqual(raw.calls.map(x => x[0]), ["storage.from", "storage.from"]);
});

test("normal mode returns the original client unchanged", () => {
  const raw = fakeClient();
  assert.equal(createPreviewSafeClient(raw, false), raw);
});
