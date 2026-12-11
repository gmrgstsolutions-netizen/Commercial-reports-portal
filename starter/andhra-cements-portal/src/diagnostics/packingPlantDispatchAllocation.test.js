import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../../../../supabase/migrations/20261211045444_dispatch_weighted_tph_and_dynamic_cleaning.sql", import.meta.url), "utf8");
const repairMigration = await readFile(new URL("../../../../supabase/migrations/20261211045541_fix_stoppage_report_calendar_date_replacement.sql", import.meta.url), "utf8");
const placeholderMigration = await readFile(new URL("../../../../supabase/migrations/20261211045858_ignore_stale_whole_day_stoppages_for_cleaning.sql", import.meta.url), "utf8");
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

test("10-Dec adjusted running hours respect each asset's TPH band without forcing the upper limit", () => {
  const a = allocateByRawRunMinutes({ opc: 1540.5, ppc: 1489.5, p1Minutes: 275, p2Minutes: 805, p3Minutes: 310 });
  const p1Run = adjustedMinutes(a.p1Total, 275, 95, 102);
  const p2Run = adjustedMinutes(a.p2Total, 805, 95, 102);
  const p3Run = adjustedMinutes(a.p3Total, 310, 130, 140);
  const bulkRun = adjustedMinutes(1875.18, 940, 115, 120);
  assert.equal(Math.round(p1Run), 353);
  assert.equal(Math.round(p2Run), 1032);
  assert.equal(p3Run, 310);
  assert.equal(bulkRun, 940);
  assert.equal(Number((a.p1Total / (p1Run / 60)).toFixed(2)), 102);
  assert.equal(Number((a.p2Total / (p2Run / 60)).toFixed(2)), 102);
  assert.equal(Number((a.p3Total / (p3Run / 60)).toFixed(2)), 130.79);
  assert.equal(Number((1875.18 / (bulkRun / 60)).toFixed(2)), 119.69);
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
  assert.match(migration, /overlay\(v_stop placing v_new_json from v_start for length\(v_old_json\)\)/);
  assert.doesNotMatch(migration, /replace\(v_stop,\s*v_old_json,\s*v_new_json\)/);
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
