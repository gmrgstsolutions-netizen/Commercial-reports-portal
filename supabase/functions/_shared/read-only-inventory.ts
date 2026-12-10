import postgres from "npm:postgres@3.4.3";

export type InventoryFilters = {
  date_from: string;
  date_to: string;
  dataset: string;
};

type InventoryRow = {
  source_key: string; physical_source: string; grain: string; date_field: string; unit: string;
  row_count: number; business_key_group_count: number; blank_key_count: number;
  duplicate_key_group_count: number; duplicate_excess_row_count: number;
  min_date: string | null; max_date: string | null; quantity_total: string | null;
};

let client: ReturnType<typeof postgres> | null = null;

function getClient() {
  const connectionString = Deno.env.get("SUPABASE_DB_URL");
  if (!connectionString) throw new Error("DATABASE_NOT_CONFIGURED");
  if (!client) {
    client = postgres(connectionString, {
      max: 1, idle_timeout: 5, connect_timeout: 10, prepare: false, onnotice: () => {},
    });
  }
  return client;
}

export function mapInventoryRow(row: Record<string, unknown>, spec: Pick<InventoryRow,
  "source_key" | "physical_source" | "grain" | "date_field" | "unit">): InventoryRow {
  const numberField = (key: string) => {
    const value = Number(row[key] ?? 0);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("INVALID_DATABASE_COUNT");
    return value;
  };
  return {
    ...spec,
    row_count: numberField("row_count"),
    business_key_group_count: numberField("business_key_group_count"),
    blank_key_count: numberField("blank_key_count"),
    duplicate_key_group_count: numberField("duplicate_key_group_count"),
    duplicate_excess_row_count: numberField("duplicate_excess_row_count"),
    min_date: row.min_date == null ? null : String(row.min_date),
    max_date: row.max_date == null ? null : String(row.max_date),
    quantity_total: spec.unit === "Item UOM unresolved" || row.quantity_total == null ? null : String(row.quantity_total),
  };
}

const CEMENT_SQL = `with base as materialized (
  select invoice_no as candidate_key, dispatch_date as date_value, qty as quantity
  from private.cement_dispatch_details
  where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
), key_groups as (
  select nullif(regexp_replace(upper(btrim(candidate_key)), '[^A-Z0-9]', '', 'g'), '') as normalized_key,
         count(*)::bigint as group_rows
  from base group by 1
)
select (select count(*)::bigint from base) as row_count,
  (select count(*)::bigint from key_groups where normalized_key is not null) as business_key_group_count,
  (select count(*)::bigint from base where nullif(btrim(candidate_key), '') is null) as blank_key_count,
  (select count(*)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_key_group_count,
  (select coalesce(sum(group_rows - 1), 0)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_excess_row_count,
  (select min(date_value)::text from base) as min_date,
  (select max(date_value)::text from base) as max_date,
  (select coalesce(sum(quantity), 0)::text from base) as quantity_total`;

const SAVED_SQL = `with base as materialized (
  select source_ref as candidate_key, report_date as date_value, qty as quantity
  from private.report_saved_lines
  where kind = $1 and report_date >= $2::date and report_date < ($3::date + 1)
), key_groups as (
  select nullif(regexp_replace(upper(btrim(candidate_key)), '[^A-Z0-9]', '', 'g'), '') as normalized_key,
         count(*)::bigint as group_rows
  from base group by 1
)
select (select count(*)::bigint from base) as row_count,
  (select count(*)::bigint from key_groups where normalized_key is not null) as business_key_group_count,
  (select count(*)::bigint from base where nullif(btrim(candidate_key), '') is null) as blank_key_count,
  (select count(*)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_key_group_count,
  (select coalesce(sum(group_rows - 1), 0)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_excess_row_count,
  (select min(date_value)::text from base) as min_date,
  (select max(date_value)::text from base) as max_date,
  (select coalesce(sum(quantity), 0)::text from base) as quantity_total`;

const CLINKER_SQL = `with base as materialized (
  select invoice_no as candidate_key, invoice_date as date_value, qty as quantity
  from private.clinker_dispatch_invoices
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
), key_groups as (
  select nullif(regexp_replace(upper(btrim(candidate_key)), '[^A-Z0-9]', '', 'g'), '') as normalized_key,
         count(*)::bigint as group_rows
  from base group by 1
)
select (select count(*)::bigint from base) as row_count,
  (select count(*)::bigint from key_groups where normalized_key is not null) as business_key_group_count,
  (select count(*)::bigint from base where nullif(btrim(candidate_key), '') is null) as blank_key_count,
  (select count(*)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_key_group_count,
  (select coalesce(sum(group_rows - 1), 0)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_excess_row_count,
  (select min(date_value)::text from base) as min_date,
  (select max(date_value)::text from base) as max_date,
  (select coalesce(sum(quantity), 0)::text from base) as quantity_total`;

const SCRAP_SQL = `with base as materialized (
  select invoice_no, item_code, invoice_date as date_value
  from private.scrap_sales
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
), key_groups as (
  select nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as invoice_key,
         nullif(regexp_replace(upper(btrim(item_code)), '[^A-Z0-9]', '', 'g'), '') as item_key,
         count(*)::bigint as group_rows
  from base group by 1, 2
)
select (select count(*)::bigint from base) as row_count,
  (select count(*)::bigint from key_groups where invoice_key is not null and item_key is not null) as business_key_group_count,
  (select count(*)::bigint from base where nullif(btrim(invoice_no), '') is null or nullif(btrim(item_code), '') is null) as blank_key_count,
  (select count(*)::bigint from key_groups where invoice_key is not null and item_key is not null and group_rows > 1) as duplicate_key_group_count,
  (select coalesce(sum(group_rows - 1), 0)::bigint from key_groups where invoice_key is not null and item_key is not null and group_rows > 1) as duplicate_excess_row_count,
  (select min(date_value)::text from base) as min_date,
  (select max(date_value)::text from base) as max_date,
  null::text as quantity_total`;

const CANCELLATION_SQL = `with base as materialized (
  select invoice_no as candidate_key, invoice_date as date_value
  from private.cancelled_dispatch_invoices
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
), key_groups as (
  select nullif(regexp_replace(upper(btrim(candidate_key)), '[^A-Z0-9]', '', 'g'), '') as normalized_key,
         count(*)::bigint as group_rows
  from base group by 1
)
select (select count(*)::bigint from base) as row_count,
  (select count(*)::bigint from key_groups where normalized_key is not null) as business_key_group_count,
  (select count(*)::bigint from key_groups where normalized_key is null) as blank_key_count,
  (select count(*)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_key_group_count,
  (select coalesce(sum(group_rows - 1), 0)::bigint from key_groups where normalized_key is not null and group_rows > 1) as duplicate_excess_row_count,
  (select min(date_value)::text from base) as min_date,
  (select max(date_value)::text from base) as max_date,
  null::text as quantity_total`;


const NORMALIZED_OVERLAP_SQL = {
  M1: `with lbase as materialized (
    select invoice_no as raw_key,
      nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as norm_key
    from private.cement_dispatch_details
    where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
  ), rbase as materialized (
    select source_ref as raw_key,
      nullif(regexp_replace(upper(btrim(source_ref)), '[^A-Z0-9]', '', 'g'), '') as norm_key
    from private.report_saved_lines
    where kind = 'invoiced' and product_code not in ('CLN', 'CLINKER')
      and report_date >= $1::date and report_date < ($2::date + 1)
  ), l as (
    select norm_key, count(*)::bigint as row_count,
      count(distinct raw_key)::bigint as raw_variants, min(raw_key) as single_raw
    from lbase where norm_key is not null group by norm_key
  ), r as (
    select norm_key, count(*)::bigint as row_count,
      count(distinct raw_key)::bigint as raw_variants, min(raw_key) as single_raw
    from rbase where norm_key is not null group by norm_key
  ), j as (
    select l.norm_key as lk, r.norm_key as rk,
      l.row_count as ln, r.row_count as rn,
      l.raw_variants as lv, r.raw_variants as rv,
      l.single_raw as lraw, r.single_raw as rraw
    from l full join r on l.norm_key = r.norm_key
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as normalized_left_only_count,
    count(*) filter (where lk is null and rk is not null)::bigint as normalized_right_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1 and lv = 1 and rv = 1 and lraw = rraw)::bigint as normalized_exact_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1 and lv = 1 and rv = 1 and lraw <> rraw)::bigint as normalized_candidate_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1 or lv > 1 or rv > 1))::bigint as normalized_ambiguous_count
  from j`,
  M2: `with lbase as materialized (
    select invoice_no as raw_key,
      nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as norm_key
    from private.clinker_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
  ), rbase as materialized (
    select source_ref as raw_key,
      nullif(regexp_replace(upper(btrim(source_ref)), '[^A-Z0-9]', '', 'g'), '') as norm_key
    from private.report_saved_lines
    where kind = 'invoiced' and product_code in ('CLN', 'CLINKER')
      and report_date >= $1::date and report_date < ($2::date + 1)
  ), l as (
    select norm_key, count(*)::bigint as row_count,
      count(distinct raw_key)::bigint as raw_variants, min(raw_key) as single_raw
    from lbase where norm_key is not null group by norm_key
  ), r as (
    select norm_key, count(*)::bigint as row_count,
      count(distinct raw_key)::bigint as raw_variants, min(raw_key) as single_raw
    from rbase where norm_key is not null group by norm_key
  ), j as (
    select l.norm_key as lk, r.norm_key as rk,
      l.row_count as ln, r.row_count as rn,
      l.raw_variants as lv, r.raw_variants as rv,
      l.single_raw as lraw, r.single_raw as rraw
    from l full join r on l.norm_key = r.norm_key
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as normalized_left_only_count,
    count(*) filter (where lk is null and rk is not null)::bigint as normalized_right_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1 and lv = 1 and rv = 1 and lraw = rraw)::bigint as normalized_exact_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1 and lv = 1 and rv = 1 and lraw <> rraw)::bigint as normalized_candidate_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1 or lv > 1 or rv > 1))::bigint as normalized_ambiguous_count
  from j`
} as const;

const OVERLAP_SQL = {
  M1: `with l as (
    select invoice_no as k, count(*)::bigint as n
    from private.cement_dispatch_details
    where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), r as (
    select source_ref as k, count(*)::bigint as n
    from private.report_saved_lines
    where kind = 'invoiced' and product_code not in ('CLN', 'CLINKER')
      and report_date >= $1::date and report_date < ($2::date + 1)
      and nullif(btrim(source_ref), '') is not null
    group by source_ref
  ), j as (
    select l.k as lk, r.k as rk, l.n as ln, r.n as rn
    from l full join r on l.k = r.k
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as left_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1)::bigint as matched_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1))::bigint as matched_multiple_count,
    count(*) filter (where lk is null and rk is not null)::bigint as right_only_count,
    (select count(*)::bigint from private.cement_dispatch_details where dispatch_date >= $1::date and dispatch_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as left_blank_count,
    (select count(*)::bigint from private.report_saved_lines where kind = 'invoiced' and product_code not in ('CLN', 'CLINKER') and report_date >= $1::date and report_date < ($2::date + 1) and nullif(btrim(source_ref), '') is null) as right_blank_count
  from j`,
  M2: `with l as (
    select invoice_no as k, count(*)::bigint as n
    from private.clinker_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), r as (
    select source_ref as k, count(*)::bigint as n
    from private.report_saved_lines
    where kind = 'invoiced' and product_code in ('CLN', 'CLINKER')
      and report_date >= $1::date and report_date < ($2::date + 1)
      and nullif(btrim(source_ref), '') is not null
    group by source_ref
  ), j as (
    select l.k as lk, r.k as rk, l.n as ln, r.n as rn
    from l full join r on l.k = r.k
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as left_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1)::bigint as matched_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1))::bigint as matched_multiple_count,
    count(*) filter (where lk is null and rk is not null)::bigint as right_only_count,
    (select count(*)::bigint from private.clinker_dispatch_invoices where invoice_date >= $1::date and invoice_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as left_blank_count,
    (select count(*)::bigint from private.report_saved_lines where kind = 'invoiced' and product_code in ('CLN', 'CLINKER') and report_date >= $1::date and report_date < ($2::date + 1) and nullif(btrim(source_ref), '') is null) as right_blank_count
  from j`,
  M3: `with l as (
    select invoice_no as k, count(*)::bigint as n
    from private.cement_dispatch_details
    where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), r as (
    select invoice_no as k, count(*)::bigint as n
    from private.clinker_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), j as (
    select l.k as lk, r.k as rk, l.n as ln, r.n as rn
    from l full join r on l.k = r.k
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as left_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1)::bigint as matched_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1))::bigint as matched_multiple_count,
    count(*) filter (where lk is null and rk is not null)::bigint as right_only_count,
    (select count(*)::bigint from private.cement_dispatch_details where dispatch_date >= $1::date and dispatch_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as left_blank_count,
    (select count(*)::bigint from private.clinker_dispatch_invoices where invoice_date >= $1::date and invoice_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as right_blank_count
  from j`,
  M4: `with l as (
    select invoice_no as k, count(*)::bigint as n
    from private.cancelled_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), r as (
    select invoice_no as k, count(*)::bigint as n
    from private.cement_dispatch_details
    where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), j as (
    select l.k as lk, r.k as rk, l.n as ln, r.n as rn
    from l full join r on l.k = r.k
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as left_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1)::bigint as matched_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1))::bigint as matched_multiple_count,
    count(*) filter (where lk is null and rk is not null)::bigint as right_only_count,
    (select count(*)::bigint from private.cancelled_dispatch_invoices where invoice_date >= $1::date and invoice_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as left_blank_count,
    (select count(*)::bigint from private.cement_dispatch_details where dispatch_date >= $1::date and dispatch_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as right_blank_count
  from j`,
  M5: `with l as (
    select invoice_no as k, count(*)::bigint as n
    from private.cancelled_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), r as (
    select invoice_no as k, count(*)::bigint as n
    from private.clinker_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), j as (
    select l.k as lk, r.k as rk, l.n as ln, r.n as rn
    from l full join r on l.k = r.k
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as left_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1)::bigint as matched_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1))::bigint as matched_multiple_count,
    count(*) filter (where lk is null and rk is not null)::bigint as right_only_count,
    (select count(*)::bigint from private.cancelled_dispatch_invoices where invoice_date >= $1::date and invoice_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as left_blank_count,
    (select count(*)::bigint from private.clinker_dispatch_invoices where invoice_date >= $1::date and invoice_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as right_blank_count
  from j`,
  M6: `with l as (
    select invoice_no as k, count(*)::bigint as n
    from private.cancelled_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
      and nullif(btrim(invoice_no), '') is not null
    group by invoice_no
  ), r as (
    select source_ref as k, count(*)::bigint as n
    from private.report_saved_lines
    where kind = 'invoiced'
      and report_date >= $1::date and report_date < ($2::date + 1)
      and nullif(btrim(source_ref), '') is not null
    group by source_ref
  ), j as (
    select l.k as lk, r.k as rk, l.n as ln, r.n as rn
    from l full join r on l.k = r.k
  )
  select
    count(*) filter (where lk is not null and rk is null)::bigint as left_only_count,
    count(*) filter (where lk is not null and rk is not null and ln = 1 and rn = 1)::bigint as matched_one_to_one_count,
    count(*) filter (where lk is not null and rk is not null and (ln > 1 or rn > 1))::bigint as matched_multiple_count,
    count(*) filter (where lk is null and rk is not null)::bigint as right_only_count,
    (select count(*)::bigint from private.cancelled_dispatch_invoices where invoice_date >= $1::date and invoice_date < ($2::date + 1) and nullif(btrim(invoice_no), '') is null) as left_blank_count,
    (select count(*)::bigint from private.report_saved_lines where kind = 'invoiced' and report_date >= $1::date and report_date < ($2::date + 1) and nullif(btrim(source_ref), '') is null) as right_blank_count
  from j`
} as const;

export function mapOverlapRow(passKey: string, row: Record<string, unknown>) {
  const count = (key: string) => {
    const value = Number(row[key] ?? 0);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("INVALID_OVERLAP_COUNT");
    return value;
  };
  return {
    pass_key: passKey,
    status: "complete",
    match_mode: "raw_exact",
    left_only_count: count("left_only_count"),
    matched_one_to_one_count: count("matched_one_to_one_count"),
    matched_multiple_count: count("matched_multiple_count"),
    right_only_count: count("right_only_count"),
    left_blank_count: count("left_blank_count"),
    right_blank_count: count("right_blank_count"),
  };
}

export function mapNormalizedOverlapRow(passKey: string, row: Record<string, unknown>) {
  const count = (key: string) => {
    const value = Number(row[key] ?? 0);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("INVALID_NORMALIZED_OVERLAP_COUNT");
    return value;
  };
  return {
    pass_key: passKey,
    status: "complete",
    match_mode: "normalized_candidate",
    normalized_left_only_count: count("normalized_left_only_count"),
    normalized_right_only_count: count("normalized_right_only_count"),
    normalized_exact_count: count("normalized_exact_count"),
    normalized_candidate_one_to_one_count: count("normalized_candidate_one_to_one_count"),
    normalized_ambiguous_count: count("normalized_ambiguous_count"),
  };
}

export async function loadMonthlyOverlaps(filters: InventoryFilters) {
  const passes = ["M1", "M2", "M3", "M4", "M5", "M6"] as const;
  if (filters.dataset !== "all") {
    return [
      ...passes.map(pass_key => ({ pass_key, status: "not_run", reason_code: "ALL_DATASETS_REQUIRED" })),
      { pass_key: "M7", status: "unavailable", reason_code: "SCRAP_CANCELLATION_SOURCE_NOT_PRESENT" },
    ];
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const results = [];
    for (const passKey of passes) {
      const rows = await tx.unsafe(OVERLAP_SQL[passKey], [filters.date_from, filters.date_to]);
      results.push(mapOverlapRow(passKey, rows[0] as Record<string, unknown>));
      if (passKey === "M1" || passKey === "M2") {
        const normalizedRows = await tx.unsafe(NORMALIZED_OVERLAP_SQL[passKey], [filters.date_from, filters.date_to]);
        results.push(mapNormalizedOverlapRow(passKey, normalizedRows[0] as Record<string, unknown>));
      }
    }
    results.push({
      pass_key: "M7",
      status: "unavailable",
      reason_code: "SCRAP_CANCELLATION_SOURCE_NOT_PRESENT",
    });
    return results;
  });
}

export async function loadMonthlyInventory(filters: InventoryFilters): Promise<InventoryRow[]> {
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const from = filters.date_from;
    const to = filters.date_to;
    const rows: InventoryRow[] = [];
    const wants = (dataset: string) => filters.dataset === "all" || filters.dataset === dataset;

    if (wants("cement")) {
      const result = await tx.unsafe(CEMENT_SQL, [from, to]);
      rows.push(mapInventoryRow(result[0] as Record<string, unknown>, {
        source_key: "cement", physical_source: "private.cement_dispatch_details",
        grain: "invoice", date_field: "dispatch_date", unit: "MT",
      }));
    }

    for (const [kind, sourceKey] of [["invoiced", "saved_invoice_lines"], ["allocated", "saved_allocations"]] as const) {
      if (!wants(sourceKey)) continue;
      const result = await tx.unsafe(SAVED_SQL, [kind, from, to]);
      rows.push(mapInventoryRow(result[0] as Record<string, unknown>, {
        source_key: sourceKey, physical_source: "private.report_saved_lines",
        grain: kind === "invoiced" ? "legacy invoice line" : "allocation record",
        date_field: "report_date", unit: "MT",
      }));
    }

    if (wants("clinker")) {
      const result = await tx.unsafe(CLINKER_SQL, [from, to]);
      rows.push(mapInventoryRow(result[0] as Record<string, unknown>, {
        source_key: "clinker", physical_source: "private.clinker_dispatch_invoices",
        grain: "invoice", date_field: "invoice_date", unit: "MT",
      }));
    }

    if (wants("scrap")) {
      const result = await tx.unsafe(SCRAP_SQL, [from, to]);
      rows.push(mapInventoryRow(result[0] as Record<string, unknown>, {
        source_key: "scrap", physical_source: "private.scrap_sales",
        grain: "invoice item line", date_field: "invoice_date", unit: "Item UOM unresolved",
      }));
    }

    if (wants("dispatch_cancellations")) {
      const result = await tx.unsafe(CANCELLATION_SQL, [from, to]);
      rows.push(mapInventoryRow(result[0] as Record<string, unknown>, {
        source_key: "dispatch_cancellations", physical_source: "private.cancelled_dispatch_invoices",
        grain: "cancellation event", date_field: "invoice_date", unit: "Not applicable",
      }));
    }
    return rows;
  });
}
