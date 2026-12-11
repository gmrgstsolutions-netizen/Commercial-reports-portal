import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../../../../supabase/migrations/20261211045444_dispatch_weighted_tph_and_dynamic_cleaning.sql", import.meta.url), "utf8");
const repairMigration = await readFile(new URL("../../../../supabase/migrations/20261211045541_fix_stoppage_report_calendar_date_replacement.sql", import.meta.url), "utf8");
const placeholderMigration = await readFile(new URL("../../../../supabase/migrations/20261211045858_ignore_stale_whole_day_stoppages_for_cleaning.sql", import.meta.url), "utf8");
const roundingMigration = await readFile(new URL("../../../../supabase/migrations/20261211090000_round_packer_grade_allocations_to_half_mt.sql", import.meta.url), "utf8");
const reportSource = await readFile(new URL("../PackingPlantReportsConnected.jsx", import.meta.url), "utf8");
const packingSource = await readFile(new URL("../PackingPlantConnected.jsx", import.meta.url), "utf8");

function adjustedMinutes(quantity, rawMinutes, minTph, maxTph) {
  const rawTph = quantity / (rawMinutes / 60);
  if (rawTph < minTph) return quantity / minTph * 60;
  if (rawTph > maxTph) return quantity / maxTph * 60;
  return rawMinutes;
}

function allocateByRawRunMinutes({ opc, ppc, p1Minutes, p2Minutes, p3Minutes }) {
  const totalMinutes = p1Minutes + p2Minutes + p3Minutes;
  const p1Share = (opc + ppc) * p1Minutes / totalMinutes;
  const p2Share = (opc + ppc) * p2Minutes / totalMinutes;
  const p3Share = (opc + ppc) * p3Minutes / totalMinutes;
  const halfTonnes = Number.isInteger(opc * 2) && Number.isInteger(ppc * 2);
  const nearestHalf = value => Math.round(value * 2) / 2;
  const floorHalf = value => Math.floor((value + 1e-9) * 2) / 2;
  const p1Raw = Math.min(opc, p1Share);
  const p1Opc = halfTonnes ? Math.min(floorHalf(opc), nearestHalf(p1Raw)) : p1Raw;
  const p3PpcRaw = Math.min(ppc, p3Share);
  const p3Ppc = halfTonnes ? Math.min(floorHalf(ppc), nearestHalf(p3PpcRaw)) : p3PpcRaw;
  const p3OpcRaw = Math.min(Math.max(opc - p1Opc, 0), Math.max(p3Share - p3Ppc, 0));
  const p3Opc = halfTonnes ? floorHalf(p3OpcRaw) : p3OpcRaw;
  const p2OpcRaw = Math.min(Math.max(opc - p1Opc - p3Opc, 0), p2Share);
  const p2Opc = halfTonnes ? Math.max(opc - p1Opc - p3Opc, 0) : p2OpcRaw;
  const p2PpcRaw = Math.min(Math.max(ppc - p3Ppc, 0), Math.max(p2Share - p2Opc, 0));
  const p2Ppc = halfTonnes ? Math.max(ppc - p3Ppc, 0) : p2PpcRaw;
  return { p1Opc, p2Opc, p2Ppc, p3Ppc, p3Opc, p1Total: p1Opc, p2Total: p2Opc + p2Ppc, p3Total: p3Ppc + p3Opc };
}

test("10-Dec packer production uses 0.50 MT increments and exactly reconciles to bagged dispatch", () => {
  const a = allocateByRawRunMinutes({ opc: 1540.5, ppc: 1489.5, p1Minutes: 275, p2Minutes: 805, p3Minutes: 310 });
  assert.equal(a.p1Total, 599.5);
  assert.equal(a.p2Total, 1754.5);
  assert.equal(a.p3Total, 676);
  assert.equal(a.p1Opc, 599.5);
  assert.equal(a.p2Opc, 941);
  assert.equal(a.p2Ppc, 813.5);
  assert.equal(a.p3Ppc, 676);
  assert.equal(a.p3Opc, 0);
  assert.equal(a.p1Total + a.p2Total + a.p3Total, 3030);
  for (const qty of [a.p1Opc, a.p2Opc, a.p2Ppc, a.p3Ppc, a.p3Opc]) assert.equal(Number.isInteger(qty * 2), true);
});

test("04-Dec through 10-Dec rounded grade allocations preserve each day's dispatch total", () => {
  const days = [
    { opc:524,ppc:1019,mins:[275,545,335],expected:[367.5,728,447.5] },
    { opc:990.5,ppc:1244,mins:[270,720,380],expected:[440.5,1174,620] },
    { opc:682.5,ppc:1119,mins:[505,890,155],expected:[587,1034.5,180] },
    { opc:786.5,ppc:921,mins:[590,660,305],expected:[648,724.5,335] },
    { opc:933,ppc:1001,mins:[580,855,320],expected:[639,942.5,352.5] },
    { opc:803,ppc:1313.5,mins:[500,1020,270],expected:[591,1206.5,319] },
    { opc:1540.5,ppc:1489.5,mins:[275,805,310],expected:[599.5,1754.5,676] }
  ];
  for (const day of days) {
    const a = allocateByRawRunMinutes({opc:day.opc,ppc:day.ppc,p1Minutes:day.mins[0],p2Minutes:day.mins[1],p3Minutes:day.mins[2]});
    assert.deepEqual([a.p1Total,a.p2Total,a.p3Total],day.expected);
    assert.equal(a.p1Total+a.p2Total+a.p3Total,day.opc+day.ppc);
    for (const qty of [a.p1Opc,a.p2Opc,a.p2Ppc,a.p3Ppc,a.p3Opc]) assert.equal(Number.isInteger(qty*2),true);
  }
});

test("non-half-tonne grade dispatch keeps exact allocation instead of losing dispatch quantity", () => {
  const a = allocateByRawRunMinutes({ opc: 10.33, ppc: 20.21, p1Minutes: 100, p2Minutes: 200, p3Minutes: 100 });
  assert.equal(Number((a.p1Total+a.p2Total+a.p3Total).toFixed(2)),30.54);
  assert.equal(Number.isInteger(a.p1Total*2),false);
});

test("rounded packer production keeps adjusted running hours inside the established TPH bands", () => {
  const a = allocateByRawRunMinutes({ opc: 1540.5, ppc: 1489.5, p1Minutes: 275, p2Minutes: 805, p3Minutes: 310 });
  const p1Run = adjustedMinutes(a.p1Total, 275, 95, 102);
  const p2Run = adjustedMinutes(a.p2Total, 805, 95, 102);
  const p3Run = adjustedMinutes(a.p3Total, 310, 130, 140);
  assert.equal(Number((a.p1Total/(p1Run/60)).toFixed(2)),102);
  assert.equal(Number((a.p2Total/(p2Run/60)).toFixed(2)),102);
  assert.equal(Number((a.p3Total/(p3Run/60)).toFixed(2)),130.84);
  assert.ok(p1Run <= 1440 && p2Run <= 1440 && p3Run <= 1440);
});

test("half-tonne migration updates both stoppage and performance allocations without touching historical uploads", () => {
  assert.match(roundingMigration, /get_packing_plant_stoppage_report/);
  assert.match(roundingMigration, /get_packing_plant_performance_report/);
  assert.match(roundingMigration, /mod\(opc_bagged_mt\*2,1\)=0 and mod\(ppc_bagged_mt\*2,1\)=0/);
  assert.match(roundingMigration, /floor\(least\(greatest\(opc_bagged_mt-p1_opc_mt,0\),greatest\(p3_capacity_mt-p3_ppc_mt,0\)\)\*2\)\/2/);
  assert.match(roundingMigration, /Historical actual uploads through 03-Dec-2026 are intentionally untouched/);
});

test("migration removes running-minute production ceilings and hard-coded Shift C cleaning time", () => {
  assert.match(migration, /dd\.bagged_mt \* coalesce\(p1\.raw_run_min,0\) \/ nullif\(pw\.all_packer_run_min,0\)/);
  assert.match(migration, /INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY/);
  assert.match(migration, /adjustment_status like 'INFEASIBLE%' then null/);
  assert.match(migration, /Expected report TPH expressions not found/);
  assert.match(migration, /t\.shift_code='D' and d\.auto_shift_code in \('A','B','C'\)/);
  const newCleaningPredicate = migration.match(/v_new_clean text := \$new\$([\s\S]*?)\$new\$;/)?.[1] || "";
  assert.doesNotMatch(newCleaningPredicate, /05:30/);
  assert.ok(migration.includes("'calendar_date',case when reason_snapshot='Packer Cleaning' and clean_shift_code='C' then business_date+1"));
  assert.match(migration, /select distinct on/);
  assert.ok(migration.includes("v_source_ids := v_source_ids || array"));
  assert.ok(migration.includes("if v_idx = 1 and v_stoppage.end_minute > v_segment_end then"));
});

test("automatic Packer Cleaning follows the last qualifying run in A, B and C shifts", () => {
  assert.match(migration, /v_old_c_clean text := \$oldc\$/);
  assert.match(migration, /v_new_c_clean text := \$newc\$/);
  assert.match(migration, /v_cleaner := replace\(v_cleaner, v_old_c_clean, v_new_c_clean\)/);
  const newCPlacement = migration.match(/v_new_c_clean text := \$newc\$([\s\S]*?)\$newc\$;/)?.[1] || "";
  assert.ok(newCPlacement.includes("last qualifying running interval's end"));
  assert.doesNotMatch(newCPlacement, /v_shift_end\s*-\s*30|05:30/);
});

test("calendar_date is added only to stoppage rows, not running or historical JSON", () => {
  assert.match(migration, /replace\(v_stop, v_old_json, v_new_json\)/);
  assert.match(repairMigration, /v_count = 3/);
  assert.match(repairMigration, /overlay\(v_stop placing v_old_json from v_third for length\(v_new_json\)\)/);
  assert.match(repairMigration, /overlay\(v_stop placing v_old_json from v_second for length\(v_new_json\)\)/);
});

test("stale whole-day No-trucks placeholders do not block cleaning when detailed intervals exist", () => {
  assert.match(placeholderMigration, /v_new_overlap text/);
  assert.match(placeholderMigration, /detailed\.start_minute>0 or detailed\.end_minute<1440/);
  assert.match(placeholderMigration, /from public\.pp_stoppages st/);
  assert.match(placeholderMigration, /revoke all on function public\.replace_packing_plant_shift_stoppages\(uuid,jsonb\) from public, anon/);
});

test("internal automatic-cleaning archive is not exposed through the public Data API", () => {
  assert.match(migration, /alter table public\.pp_auto_packer_cleaning_adjustments enable row level security/i);
  assert.match(migration, /revoke all privileges on table public\.pp_auto_packer_cleaning_adjustments from public, anon, authenticated/i);
});

test("migration declares report TPH replacement variables only once", () => {
  assert.equal((migration.match(/v_old_tph text :=/g) || []).length, 1);
  assert.equal((migration.match(/v_new_tph text :=/g) || []).length, 1);
});

test("Daily Stoppage Report preserves adjusted minute-level running and stoppage totals", () => {
  assert.match(reportSource, /group\.dayRunningHours = rawDayRunningHours == null \? null : rawDayRunningHours;/);
  assert.doesNotMatch(reportSource, /Math\.round\(rawDayRunningHours \* 60 \/ 5\)/);
  assert.match(reportSource, /function normalizeClockMinute\(value\)/);
  assert.doesNotMatch(reportSource, /Math\.round\(Number\(group\.dayRunningHours\)\*60\/5\)\*5/);
});

test("shift stoppages are replaced atomically and cleaning sync runs once per statement", () => {
  assert.match(migration, /public\.replace_packing_plant_shift_stoppages/);
  assert.match(migration, /for each statement/i);
  assert.match(migration, /referencing old table as old_rows new table as new_rows/i);
  assert.match(packingSource, /supabase\.rpc\("replace_packing_plant_shift_stoppages"/);
  assert.doesNotMatch(packingSource, /supabase\.from\("pp_stoppages"\)\.delete/);
  assert.doesNotMatch(packingSource, /supabase\.from\("pp_stoppages"\)\.insert/);
});
