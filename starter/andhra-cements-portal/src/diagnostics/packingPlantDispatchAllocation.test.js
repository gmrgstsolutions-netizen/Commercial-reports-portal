import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../../../../supabase/migrations/20261211090000_dispatch_weighted_tph_and_dynamic_cleaning.sql", import.meta.url), "utf8");

function allocateByRawRunMinutes({ opc, ppc, p1Minutes, p2Minutes, p3Minutes }) {
  const totalMinutes = p1Minutes + p2Minutes + p3Minutes;
  const p1Share = (opc + ppc) * p1Minutes / totalMinutes;
  const p2Share = (opc + ppc) * p2Minutes / totalMinutes;
  const p3Share = (opc + ppc) * p3Minutes / totalMinutes;
  const p1Opc = Math.min(opc, p1Share);
  const p3Ppc = Math.min(ppc, p3Share);
  const p3Opc = Math.min(Math.max(opc - p1Opc, 0), Math.max(p3Share - p3Ppc, 0));
  const p2Opc = Math.min(Math.max(opc - p1Opc - p3Opc, 0), p2Share);
  const p2Ppc = Math.min(Math.max(ppc - p3Ppc, 0), Math.max(p2Share - p2Opc, 0));
  return { p1Opc, p2Opc, p2Ppc, p3Ppc, p3Opc, p1Total: p1Opc, p2Total: p2Opc + p2Ppc, p3Total: p3Ppc + p3Opc };
}

test("10-Dec dispatch-weighted packer allocation reconciles to all bagged dispatch", () => {
  const a = allocateByRawRunMinutes({ opc: 1540.5, ppc: 1489.5, p1Minutes: 275, p2Minutes: 805, p3Minutes: 310 });
  assert.equal(Number(a.p1Total.toFixed(2)), 599.46);
  assert.equal(Number(a.p2Total.toFixed(2)), 1754.78);
  assert.equal(Number(a.p3Total.toFixed(2)), 675.76);
  assert.equal(Number((a.p1Total + a.p2Total + a.p3Total).toFixed(2)), 3030);
  assert.equal(Number((a.p1Opc + a.p2Opc + a.p2Ppc + a.p3Ppc + a.p3Opc).toFixed(2)), 3030);
  assert.equal(Number(a.p1Opc.toFixed(2)), 599.46);
  assert.equal(Number(a.p3Ppc.toFixed(2)), 675.76);
  assert.equal(Number(a.p2Opc.toFixed(2)), 941.04);
  assert.equal(Number(a.p2Ppc.toFixed(2)), 813.74);
});

test("migration removes running-minute production ceilings and hard-coded Shift C cleaning time", () => {
  assert.match(migration, /dd\.bagged_mt \* coalesce\(p1\.raw_run_min,0\) \/ nullif\(pw\.all_packer_run_min,0\)/);
  assert.match(migration, /INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY/);
  assert.match(migration, /t\.shift_code='D' and d\.auto_shift_code in \('A','B','C'\)/);
  assert.doesNotMatch(migration, /d\.start_time::time=time '05:30'/);
});
