import postgres from "npm:postgres@3.4.3";

export type BlankReferenceFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
};

export type BlankReferenceException = {
  source_key: string;
  source_record_id: string;
  source_date: string | null;
  reason_code: "BLANK_INVOICE_REFERENCE";
  severity: "warning";
  cursor_key: string;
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

const BLANK_REFERENCE_CTE = `with exceptions as (
  select 'cement'::text as source_key,
    md5(invoice_no) as source_record_hash,
    dispatch_date as source_date,
    'cement:' || md5(invoice_no) as cursor_key
  from private.cement_dispatch_details
  where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
    and nullif(btrim(invoice_no), '') is null
    and ($3::text in ('all', 'cement'))

  union all

  select 'saved_invoice_lines'::text as source_key,
    md5(line_key) as source_record_hash,
    report_date as source_date,
    'saved_invoice_lines:' || md5(line_key) as cursor_key
  from private.report_saved_lines
  where kind = 'invoiced'
    and report_date >= $1::date and report_date < ($2::date + 1)
    and nullif(btrim(source_ref), '') is null
    and ($3::text in ('all', 'saved_invoice_lines'))

  union all

  select 'clinker'::text as source_key,
    md5(invoice_no) as source_record_hash,
    invoice_date as source_date,
    'clinker:' || md5(invoice_no) as cursor_key
  from private.clinker_dispatch_invoices
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    and nullif(btrim(invoice_no), '') is null
    and ($3::text in ('all', 'clinker'))

  union all

  select 'scrap'::text as source_key,
    md5(line_key) as source_record_hash,
    invoice_date as source_date,
    'scrap:' || md5(line_key) as cursor_key
  from private.scrap_sales
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    and nullif(btrim(invoice_no), '') is null
    and ($3::text in ('all', 'scrap'))

  union all

  select 'dispatch_cancellations'::text as source_key,
    md5(invoice_no) as source_record_hash,
    invoice_date as source_date,
    'dispatch_cancellations:' || md5(invoice_no) as cursor_key
  from private.cancelled_dispatch_invoices
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    and nullif(btrim(invoice_no), '') is null
    and ($3::text in ('all', 'dispatch_cancellations'))
)`;

export function mapBlankReferenceException(row: Record<string, unknown>): BlankReferenceException {
  const sourceKey = String(row.source_key ?? "");
  const sourceRecordHash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  if (!["cement", "saved_invoice_lines", "clinker", "scrap", "dispatch_cancellations"].includes(sourceKey) ||
      !/^[a-f0-9]{32}$/.test(sourceRecordHash) ||
      !cursorKey.startsWith(sourceKey + ":") ||
      !/^[a-f0-9]{32}$/.test(cursorKey.slice(sourceKey.length + 1))) {
    throw new Error("INVALID_EXCEPTION_ROW");
  }
  return {
    source_key: sourceKey,
    source_record_id: sourceKey + ":" + sourceRecordHash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: "BLANK_INVOICE_REFERENCE",
    severity: "warning",
    cursor_key: cursorKey,
  };
}


export type ScrapDuplicateFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
};

export type ScrapDuplicateException = {
  source_key: "scrap";
  source_record_id: string;
  source_date: string | null;
  reason_code: "DUPLICATE_SCRAP_INVOICE_ITEM_KEY";
  severity: "warning" | "review";
  duplicate_count: number;
  raw_pair_variant_count: number;
  cursor_key: string;
};

const SCRAP_DUPLICATE_CTE = `with grouped as (
  select
    nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as invoice_key,
    nullif(regexp_replace(upper(btrim(item_code)), '[^A-Z0-9]', '', 'g'), '') as item_key,
    count(*)::bigint as duplicate_count,
    count(distinct (invoice_no, item_code))::bigint as raw_pair_variant_count,
    min(invoice_date) as source_date
  from private.scrap_sales
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
  group by 1, 2
  having count(*) > 1
), exceptions as (
  select
    md5(invoice_key || '|' || item_key) as source_record_hash,
    source_date,
    duplicate_count,
    raw_pair_variant_count,
    'scrap_duplicate:' || md5(invoice_key || '|' || item_key) as cursor_key
  from grouped
  where invoice_key is not null and item_key is not null
)`;

export function mapScrapDuplicateException(row: Record<string, unknown>): ScrapDuplicateException {
  const hash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  const duplicateCount = Number(row.duplicate_count ?? 0);
  const rawPairVariantCount = Number(row.raw_pair_variant_count ?? 0);
  if (!/^[a-f0-9]{32}$/.test(hash) || cursorKey !== "scrap_duplicate:" + hash ||
      !Number.isSafeInteger(duplicateCount) || duplicateCount < 2 ||
      !Number.isSafeInteger(rawPairVariantCount) || rawPairVariantCount < 1 ||
      rawPairVariantCount > duplicateCount) {
    throw new Error("INVALID_SCRAP_DUPLICATE_EXCEPTION");
  }
  return {
    source_key: "scrap",
    source_record_id: "scrap_duplicate:" + hash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: "DUPLICATE_SCRAP_INVOICE_ITEM_KEY",
    severity: rawPairVariantCount === 1 ? "warning" : "review",
    duplicate_count: duplicateCount,
    raw_pair_variant_count: rawPairVariantCount,
    cursor_key: cursorKey,
  };
}



export type DuplicateInvoiceKeySource = "cement" | "clinker";
export type DuplicateInvoiceKeyFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
  source: DuplicateInvoiceKeySource;
};
export type DuplicateInvoiceKeyException = {
  source_key: DuplicateInvoiceKeySource;
  source_record_id: string;
  source_date: string | null;
  reason_code: "DUPLICATE_CEMENT_INVOICE_KEY" | "DUPLICATE_CLINKER_INVOICE_KEY";
  severity: "review";
  row_count: number;
  raw_variant_count: number;
  cursor_key: string;
};

const DUPLICATE_INVOICE_KEY_SQL = {
  cement: `with grouped as (
    select nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as normalized_key,
      count(*)::bigint as row_count,
      count(distinct invoice_no)::bigint as raw_variant_count,
      min(dispatch_date) as source_date
    from private.cement_dispatch_details
    where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
    group by 1
    having count(distinct invoice_no) > 1
  ), exceptions as (
    select md5(normalized_key) as source_record_hash, source_date, row_count, raw_variant_count,
      'cement_normalized:' || md5(normalized_key) as cursor_key
    from grouped where normalized_key is not null
  )`,
  clinker: `with grouped as (
    select nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as normalized_key,
      count(*)::bigint as row_count,
      count(distinct invoice_no)::bigint as raw_variant_count,
      min(invoice_date) as source_date
    from private.clinker_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    group by 1
    having count(distinct invoice_no) > 1
  ), exceptions as (
    select md5(normalized_key) as source_record_hash, source_date, row_count, raw_variant_count,
      'clinker_normalized:' || md5(normalized_key) as cursor_key
    from grouped where normalized_key is not null
  )`,
} as const;

export function mapDuplicateInvoiceKeyException(row: Record<string, unknown>, source: DuplicateInvoiceKeySource): DuplicateInvoiceKeyException {
  const hash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  const rowCount = Number(row.row_count ?? 0);
  const rawVariantCount = Number(row.raw_variant_count ?? 0);
  const prefix = source + "_normalized:";
  if (!/^[a-f0-9]{32}$/.test(hash) || cursorKey !== prefix + hash ||
      !Number.isSafeInteger(rowCount) || rowCount < 2 ||
      !Number.isSafeInteger(rawVariantCount) || rawVariantCount < 2 ||
      rawVariantCount > rowCount) {
    throw new Error("INVALID_DUPLICATE_INVOICE_KEY_EXCEPTION");
  }
  return {
    source_key: source,
    source_record_id: prefix + hash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: source === "cement" ? "DUPLICATE_CEMENT_INVOICE_KEY" : "DUPLICATE_CLINKER_INVOICE_KEY",
    severity: "review",
    row_count: rowCount,
    raw_variant_count: rawVariantCount,
    cursor_key: cursorKey,
  };
}

export async function loadDuplicateInvoiceKeyCount(dateFrom: string, dateTo: string, dataset: string, source: DuplicateInvoiceKeySource): Promise<number | null> {
  if (dataset !== "all" && dataset !== source) return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      DUPLICATE_INVOICE_KEY_SQL[source] + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadDuplicateInvoiceKeyPage(filters: DuplicateInvoiceKeyFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      DUPLICATE_INVOICE_KEY_SQL[filters.source] + `
        select source_record_hash, source_date::text as source_date,
          row_count, raw_variant_count, cursor_key
        from exceptions
        where ($3::text is null or cursor_key > $3::text)
        order by cursor_key
        limit $4::integer`,
      [filters.date_from, filters.date_to, filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) =>
      mapDuplicateInvoiceKeyException(row as Record<string, unknown>, filters.source)
    );
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}



export type InvalidQuantityFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
  dataset: string;
};
export type InvalidQuantityException = {
  source_key: "cement" | "clinker" | "saved_invoice_lines";
  source_record_id: string;
  source_date: string | null;
  reason_code: "INVALID_DISPATCH_QUANTITY";
  severity: "review";
  quantity: string | null;
  cursor_key: string;
};

const INVALID_QUANTITY_CTE = `with exceptions as (
  select 'cement'::text as source_key, md5(invoice_no) as source_record_hash,
    dispatch_date as source_date, qty::text as quantity,
    'invalid_qty:cement:' || md5(invoice_no) as cursor_key
  from private.cement_dispatch_details
  where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
    and (qty is null or qty <= 0)
    and ($3::text in ('all', 'cement'))

  union all

  select 'clinker'::text as source_key, md5(invoice_no) as source_record_hash,
    invoice_date as source_date, qty::text as quantity,
    'invalid_qty:clinker:' || md5(invoice_no) as cursor_key
  from private.clinker_dispatch_invoices
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    and (qty is null or qty <= 0)
    and ($3::text in ('all', 'clinker'))

  union all

  select 'saved_invoice_lines'::text as source_key, md5(line_key) as source_record_hash,
    report_date as source_date, qty::text as quantity,
    'invalid_qty:saved_invoice_lines:' || md5(line_key) as cursor_key
  from private.report_saved_lines
  where kind = 'invoiced'
    and report_date >= $1::date and report_date < ($2::date + 1)
    and (qty is null or qty <= 0)
    and ($3::text in ('all', 'saved_invoice_lines'))
)`;

export function mapInvalidQuantityException(row: Record<string, unknown>): InvalidQuantityException {
  const sourceKey = String(row.source_key ?? "");
  const hash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  const quantity = row.quantity == null ? null : String(row.quantity);
  if (!["cement", "clinker", "saved_invoice_lines"].includes(sourceKey) ||
      !/^[a-f0-9]{32}$/.test(hash) ||
      cursorKey !== "invalid_qty:" + sourceKey + ":" + hash ||
      (quantity !== null && !/^-?\d+(\.\d+)?$/.test(quantity))) {
    throw new Error("INVALID_QUANTITY_EXCEPTION");
  }
  return {
    source_key: sourceKey as InvalidQuantityException["source_key"],
    source_record_id: "invalid_qty:" + sourceKey + ":" + hash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: "INVALID_DISPATCH_QUANTITY",
    severity: "review",
    quantity,
    cursor_key: cursorKey,
  };
}

export async function loadInvalidQuantityCount(dateFrom: string, dateTo: string, dataset: string): Promise<number | null> {
  if (!["cement", "clinker", "saved_invoice_lines"].includes(dataset)) return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      INVALID_QUANTITY_CTE + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo, dataset],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadInvalidQuantityPage(filters: InvalidQuantityFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      INVALID_QUANTITY_CTE + `
        select source_key, source_record_hash, source_date::text as source_date,
          quantity, cursor_key
        from exceptions
        where ($4::text is null or cursor_key > $4::text)
        order by cursor_key
        limit $5::integer`,
      [filters.date_from, filters.date_to, filters.dataset, filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) =>
      mapInvalidQuantityException(row as Record<string, unknown>)
    );
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}


export type AmbiguousNormalizedReferenceFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
};
export type AmbiguousNormalizedReferenceException = {
  source_key: "cement_saved_lines" | "clinker_saved_lines";
  source_record_id: string;
  source_date: string | null;
  reason_code: "AMBIGUOUS_NORMALIZED_INVOICE_REFERENCE";
  severity: "review";
  left_row_count: number;
  right_row_count: number;
  left_raw_variant_count: number;
  right_raw_variant_count: number;
  cursor_key: string;
};

const AMBIGUOUS_NORMALIZED_REFERENCE_CTE = \`with
  cement_left as (
    select nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as norm_key,
      count(*)::bigint as row_count, count(distinct invoice_no)::bigint as raw_variants,
      min(dispatch_date) as source_date
    from private.cement_dispatch_details
    where dispatch_date >= $1::date and dispatch_date < ($2::date + 1)
    group by 1
  ),
  cement_right as (
    select nullif(regexp_replace(upper(btrim(source_ref)), '[^A-Z0-9]', '', 'g'), '') as norm_key,
      count(*)::bigint as row_count, count(distinct source_ref)::bigint as raw_variants,
      min(report_date) as source_date
    from private.report_saved_lines
    where kind = 'invoiced' and product_code not in ('CLN', 'CLINKER')
      and report_date >= $1::date and report_date < ($2::date + 1)
    group by 1
  ),
  clinker_left as (
    select nullif(regexp_replace(upper(btrim(invoice_no)), '[^A-Z0-9]', '', 'g'), '') as norm_key,
      count(*)::bigint as row_count, count(distinct invoice_no)::bigint as raw_variants,
      min(invoice_date) as source_date
    from private.clinker_dispatch_invoices
    where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    group by 1
  ),
  clinker_right as (
    select nullif(regexp_replace(upper(btrim(source_ref)), '[^A-Z0-9]', '', 'g'), '') as norm_key,
      count(*)::bigint as row_count, count(distinct source_ref)::bigint as raw_variants,
      min(report_date) as source_date
    from private.report_saved_lines
    where kind = 'invoiced' and product_code in ('CLN', 'CLINKER')
      and report_date >= $1::date and report_date < ($2::date + 1)
    group by 1
  ),
  candidates as (
    select 'cement_saved_lines'::text as source_key, l.norm_key,
      l.row_count as left_row_count, r.row_count as right_row_count,
      l.raw_variants as left_raw_variant_count, r.raw_variants as right_raw_variant_count,
      least(l.source_date, r.source_date) as source_date
    from cement_left l join cement_right r on r.norm_key = l.norm_key
    where l.norm_key is not null
    union all
    select 'clinker_saved_lines'::text, l.norm_key,
      l.row_count, r.row_count, l.raw_variants, r.raw_variants,
      least(l.source_date, r.source_date)
    from clinker_left l join clinker_right r on r.norm_key = l.norm_key
    where l.norm_key is not null
  ),
  exceptions as (
    select source_key, md5(norm_key) as source_record_hash, source_date,
      left_row_count, right_row_count, left_raw_variant_count, right_raw_variant_count,
      source_key || ':' || md5(norm_key) as cursor_key
    from candidates
    where left_row_count > 1 or right_row_count > 1
      or left_raw_variant_count > 1 or right_raw_variant_count > 1
  )\`;

export function mapAmbiguousNormalizedReferenceException(row: Record<string, unknown>): AmbiguousNormalizedReferenceException {
  const sourceKey = String(row.source_key ?? "");
  const hash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  const count = (key: string) => {
    const value = Number(row[key] ?? 0);
    if (!Number.isSafeInteger(value) || value < 1) throw new Error("INVALID_AMBIGUOUS_NORMALIZED_REFERENCE");
    return value;
  };
  if (!["cement_saved_lines", "clinker_saved_lines"].includes(sourceKey) ||
      !/^[a-f0-9]{32}$/.test(hash) || cursorKey !== sourceKey + ":" + hash) {
    throw new Error("INVALID_AMBIGUOUS_NORMALIZED_REFERENCE");
  }
  return {
    source_key: sourceKey as AmbiguousNormalizedReferenceException["source_key"],
    source_record_id: sourceKey + ":" + hash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: "AMBIGUOUS_NORMALIZED_INVOICE_REFERENCE",
    severity: "review",
    left_row_count: count("left_row_count"),
    right_row_count: count("right_row_count"),
    left_raw_variant_count: count("left_raw_variant_count"),
    right_raw_variant_count: count("right_raw_variant_count"),
    cursor_key: cursorKey,
  };
}

export async function loadAmbiguousNormalizedReferenceCount(dateFrom: string, dateTo: string, dataset: string): Promise<number | null> {
  if (dataset !== "all") return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      AMBIGUOUS_NORMALIZED_REFERENCE_CTE + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadAmbiguousNormalizedReferencePage(filters: AmbiguousNormalizedReferenceFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      AMBIGUOUS_NORMALIZED_REFERENCE_CTE + \`
        select source_key, source_record_hash, source_date::text as source_date,
          left_row_count, right_row_count, left_raw_variant_count,
          right_raw_variant_count, cursor_key
        from exceptions
        where ($3::text is null or cursor_key > $3::text)
        order by cursor_key
        limit $4::integer\`,
      [filters.date_from, filters.date_to, filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) =>
      mapAmbiguousNormalizedReferenceException(row as Record<string, unknown>)
    );
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}

export type CancellationSource = "cement" | "clinker";
export type CancellationMatchFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
  source: CancellationSource;
};
export type CancellationMatchException = {
  source_key: "dispatch_cancellations";
  source_record_id: string;
  source_date: string | null;
  reason_code: "CEMENT_CANCELLATION_WITHOUT_DIRECT_INVOICE" | "CLINKER_CANCELLATION_WITHOUT_DIRECT_INVOICE";
  severity: "review";
  invoice_type: string;
  matched_other_direct_source: boolean;
  matched_saved_invoice_line: boolean;
  cursor_key: string;
};

const CANCELLATION_MATCH_SQL = {
  cement: `with exceptions as (
    select
      md5(c.invoice_no) as source_record_hash,
      c.invoice_date as source_date,
      c.invoice_type,
      exists(select 1 from private.clinker_dispatch_invoices k where k.invoice_no = c.invoice_no) as matched_other_direct_source,
      exists(select 1 from private.report_saved_lines s
        where s.kind = 'invoiced' and s.source_ref = c.invoice_no) as matched_saved_invoice_line,
      'cement_cancel_unmatched:' || md5(c.invoice_no) as cursor_key
    from private.cancelled_dispatch_invoices c
    where c.invoice_date >= $1::date and c.invoice_date < ($2::date + 1)
      and nullif(btrim(c.invoice_no), '') is not null
      and not exists(select 1 from private.cement_dispatch_details d where d.invoice_no = c.invoice_no)
  )`,
  clinker: `with exceptions as (
    select
      md5(c.invoice_no) as source_record_hash,
      c.invoice_date as source_date,
      c.invoice_type,
      exists(select 1 from private.cement_dispatch_details d where d.invoice_no = c.invoice_no) as matched_other_direct_source,
      exists(select 1 from private.report_saved_lines s
        where s.kind = 'invoiced' and s.source_ref = c.invoice_no) as matched_saved_invoice_line,
      'clinker_cancel_unmatched:' || md5(c.invoice_no) as cursor_key
    from private.cancelled_dispatch_invoices c
    where c.invoice_date >= $1::date and c.invoice_date < ($2::date + 1)
      and nullif(btrim(c.invoice_no), '') is not null
      and not exists(select 1 from private.clinker_dispatch_invoices k where k.invoice_no = c.invoice_no)
  )`,
} as const;

export function mapCancellationMatchException(row: Record<string, unknown>, source: CancellationSource): CancellationMatchException {
  const hash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  const prefix = source + "_cancel_unmatched:";
  if (!/^[a-f0-9]{32}$/.test(hash) || cursorKey !== prefix + hash ||
      typeof row.invoice_type !== "string" || !row.invoice_type.trim() ||
      typeof row.matched_other_direct_source !== "boolean" ||
      typeof row.matched_saved_invoice_line !== "boolean") {
    throw new Error("INVALID_CANCELLATION_MATCH_EXCEPTION");
  }
  return {
    source_key: "dispatch_cancellations",
    source_record_id: prefix + hash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: source === "cement"
      ? "CEMENT_CANCELLATION_WITHOUT_DIRECT_INVOICE"
      : "CLINKER_CANCELLATION_WITHOUT_DIRECT_INVOICE",
    severity: "review",
    invoice_type: row.invoice_type,
    matched_other_direct_source: row.matched_other_direct_source,
    matched_saved_invoice_line: row.matched_saved_invoice_line,
    cursor_key: cursorKey,
  };
}

export async function loadCancellationMatchCount(dateFrom: string, dateTo: string, dataset: string, source: CancellationSource): Promise<number | null> {
  if (dataset !== "all" && dataset !== source) return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      CANCELLATION_MATCH_SQL[source] + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadCancellationMatchPage(filters: CancellationMatchFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      CANCELLATION_MATCH_SQL[filters.source] + `
        select source_record_hash, source_date::text as source_date, invoice_type,
          matched_other_direct_source, matched_saved_invoice_line, cursor_key
        from exceptions
        where ($3::text is null or cursor_key > $3::text)
        order by cursor_key
        limit $4::integer`,
      [filters.date_from, filters.date_to, filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) =>
      mapCancellationMatchException(row as Record<string, unknown>, filters.source)
    );
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}

export type ScrapInvoiceTotalConflictFilters = {
  date_from: string;
  date_to: string;
  limit: number;
  last_key: string | null;
};

export type ScrapInvoiceTotalConflictException = {
  source_key: "scrap";
  source_record_id: string;
  source_date: string | null;
  reason_code: "SCRAP_INVOICE_TOTAL_CONFLICT";
  severity: "review";
  line_count: number;
  total_value_variant_count: number;
  minimum_total_value: string;
  maximum_total_value: string;
  cursor_key: string;
};

const SCRAP_INVOICE_TOTAL_CONFLICT_CTE = `with grouped as (
  select
    invoice_no,
    count(*)::bigint as line_count,
    count(distinct total_value)::bigint as total_value_variant_count,
    min(total_value)::numeric as minimum_total_value,
    max(total_value)::numeric as maximum_total_value,
    min(invoice_date) as source_date
  from private.scrap_sales
  where invoice_date >= $1::date and invoice_date < ($2::date + 1)
    and nullif(btrim(invoice_no), '') is not null
  group by invoice_no
  having count(distinct total_value) > 1
), exceptions as (
  select
    md5(invoice_no) as source_record_hash,
    source_date,
    line_count,
    total_value_variant_count,
    minimum_total_value::text as minimum_total_value,
    maximum_total_value::text as maximum_total_value,
    'scrap_total_conflict:' || md5(invoice_no) as cursor_key
  from grouped
)`;

export function mapScrapInvoiceTotalConflictException(row: Record<string, unknown>): ScrapInvoiceTotalConflictException {
  const hash = String(row.source_record_hash ?? "");
  const cursorKey = String(row.cursor_key ?? "");
  const lineCount = Number(row.line_count ?? 0);
  const totalValueVariantCount = Number(row.total_value_variant_count ?? 0);
  const minimumTotalValue = String(row.minimum_total_value ?? "");
  const maximumTotalValue = String(row.maximum_total_value ?? "");
  if (!/^[a-f0-9]{32}$/.test(hash) || cursorKey !== "scrap_total_conflict:" + hash ||
      !Number.isSafeInteger(lineCount) || lineCount < 2 ||
      !Number.isSafeInteger(totalValueVariantCount) || totalValueVariantCount < 2 ||
      totalValueVariantCount > lineCount ||
      !/^-?\d+(\.\d+)?$/.test(minimumTotalValue) ||
      !/^-?\d+(\.\d+)?$/.test(maximumTotalValue)) {
    throw new Error("INVALID_SCRAP_TOTAL_CONFLICT_EXCEPTION");
  }
  return {
    source_key: "scrap",
    source_record_id: "scrap_total_conflict:" + hash,
    source_date: row.source_date == null ? null : String(row.source_date),
    reason_code: "SCRAP_INVOICE_TOTAL_CONFLICT",
    severity: "review",
    line_count: lineCount,
    total_value_variant_count: totalValueVariantCount,
    minimum_total_value: minimumTotalValue,
    maximum_total_value: maximumTotalValue,
    cursor_key: cursorKey,
  };
}

export async function loadScrapInvoiceTotalConflictCount(dateFrom: string, dateTo: string, dataset: string): Promise<number | null> {
  if (dataset !== "all" && dataset !== "scrap") return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      SCRAP_INVOICE_TOTAL_CONFLICT_CTE + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadScrapInvoiceTotalConflictPage(filters: ScrapInvoiceTotalConflictFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      SCRAP_INVOICE_TOTAL_CONFLICT_CTE + `
        select source_record_hash, source_date::text as source_date,
          line_count, total_value_variant_count, minimum_total_value,
          maximum_total_value, cursor_key
        from exceptions
        where ($3::text is null or cursor_key > $3::text)
        order by cursor_key
        limit $4::integer`,
      [filters.date_from, filters.date_to, filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) => mapScrapInvoiceTotalConflictException(row as Record<string, unknown>));
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}

export async function loadScrapDuplicateExceptionCount(dateFrom: string, dateTo: string, dataset: string): Promise<number | null> {
  if (dataset !== "all" && dataset !== "scrap") return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      SCRAP_DUPLICATE_CTE + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadScrapDuplicateExceptionPage(filters: ScrapDuplicateFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      SCRAP_DUPLICATE_CTE + `
        select source_record_hash, source_date::text as source_date,
          duplicate_count, raw_pair_variant_count, cursor_key
        from exceptions
        where ($3::text is null or cursor_key > $3::text)
        order by cursor_key
        limit $4::integer`,
      [filters.date_from, filters.date_to, filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) => mapScrapDuplicateException(row as Record<string, unknown>));
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}

export async function loadBlankReferenceExceptionCount(dateFrom: string, dateTo: string, dataset: string): Promise<number | null> {
  if (dataset === "saved_allocations") return null;
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      BLANK_REFERENCE_CTE + " select count(*)::bigint as exception_count from exceptions",
      [dateFrom, dateTo, dataset],
    );
    const count = Number(rows[0]?.exception_count ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("INVALID_EXCEPTION_COUNT");
    return count;
  });
}

export async function loadBlankReferenceExceptionPage(filters: BlankReferenceFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const db = getClient();
  return await db.begin(async (tx) => {
    await tx.unsafe("set transaction isolation level repeatable read, read only");
    await tx.unsafe("set local statement_timeout = '8000ms'");
    await tx.unsafe("set local lock_timeout = '1000ms'");
    const rows = await tx.unsafe(
      BLANK_REFERENCE_CTE + `
        select source_key, source_record_hash, source_date::text as source_date, cursor_key
        from exceptions
        where ($4::text is null or cursor_key > $4::text)
        order by cursor_key
        limit $5::integer`,
      [filters.date_from, filters.date_to, "all", filters.last_key, filters.limit + 1],
    );
    const hasMore = rows.length > filters.limit;
    const selected = rows.slice(0, filters.limit).map((row) => mapBlankReferenceException(row as Record<string, unknown>));
    const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
    return {
      rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
      has_more: hasMore,
      next_last_key: lastKey,
    };
  });
}
