import postgres from "npm:postgres@3.4.3";

export type UndatedSourceCount = {
  source_key: "cement" | "saved_invoice_lines" | "saved_allocations" | "clinker" | "scrap" | "dispatch_cancellations";
  status: "complete" | "not_run";
  count: number | null;
};

const UNDated_SOURCE_SQL = `with source_counts as (
  select 'cement'::text as source_key, count(*)::text as row_count
  from private.cement_dispatch_details
  where dispatch_date is null and ($1::text = 'all' or $1::text = 'cement')

  union all
  select 'saved_invoice_lines', count(*)::text
  from private.report_saved_lines
  where kind = 'invoiced' and report_date is null
    and ($1::text = 'all' or $1::text = 'saved_invoice_lines')

  union all
  select 'saved_allocations', count(*)::text
  from private.report_saved_lines
  where kind = 'allocated' and report_date is null
    and ($1::text = 'all' or $1::text = 'saved_allocations')

  union all
  select 'clinker', count(*)::text
  from private.clinker_dispatch_invoices
  where invoice_date is null and ($1::text = 'all' or $1::text = 'clinker')

  union all
  select 'scrap', count(*)::text
  from private.scrap_sales
  where invoice_date is null and ($1::text = 'all' or $1::text = 'scrap')

  union all
  select 'dispatch_cancellations', count(*)::text
  from private.cancelled_dispatch_invoices
  where invoice_date is null and ($1::text = 'all' or $1::text = 'dispatch_cancellations')
)
select source_key, row_count from source_counts order by source_key`;

const SOURCE_KEYS = [
  "cement", "saved_invoice_lines", "saved_allocations",
  "clinker", "scrap", "dispatch_cancellations",
] as const;

export async function loadUndatedCanonicalDateCounts(dataset: string): Promise<UndatedSourceCount[]> {
  if (!["all", ...SOURCE_KEYS].includes(dataset as "all" | typeof SOURCE_KEYS[number])) {
    throw new Error("INVALID_UNDATED_DATASET");
  }
  const connectionString = Deno.env.get("SUPABASE_DB_URL");
  if (!connectionString) throw new Error("DATABASE_NOT_CONFIGURED");
  const db = postgres(connectionString, {
    max: 1, idle_timeout: 5, connect_timeout: 10, prepare: false, onnotice: () => {},
  });
  try {
    return await db.begin(async (tx) => {
      await tx.unsafe("set transaction isolation level repeatable read, read only");
      await tx.unsafe("set local statement_timeout = '8000ms'");
      await tx.unsafe("set local lock_timeout = '1000ms'");
      const rows = await tx.unsafe(UNDated_SOURCE_SQL, [dataset]);
      const bySource = new Map<string, number>();
      for (const row of rows) {
        const key = String(row.source_key ?? "");
        const rawCount = String(row.row_count ?? "");
        const count = Number(rawCount);
        if (!(SOURCE_KEYS as readonly string[]).includes(key) ||
            !/^\d+$/.test(rawCount) || !Number.isSafeInteger(count) || count < 0) {
          throw new Error("INVALID_UNDATED_SOURCE_COUNT");
        }
        bySource.set(key, count);
      }
      return SOURCE_KEYS.map((sourceKey) => {
        const selected = dataset === "all" || dataset === sourceKey;
        return {
          source_key: sourceKey,
          status: selected ? "complete" as const : "not_run" as const,
          count: selected ? bySource.get(sourceKey) ?? 0 : null,
        };
      });
    });
  } finally {
    await db.end({ timeout: 1 });
  }
}


export type UndatedExceptionFilters = {
  limit: number;
  last_key: string | null;
};

export type UndatedExceptionRow = {
  source_key: UndatedSourceCount["source_key"];
  source_record_id: string;
  source_date: null;
  reason_code: "MISSING_CANONICAL_DATE";
  severity: "review";
  cursor_key: string;
};

const UNDated_EXCEPTION_SQL = `with exceptions as (
  select 'cement'::text as source_key, md5(invoice_no) as record_hash,
    'cement:' || md5(invoice_no) as cursor_key
  from private.cement_dispatch_details where dispatch_date is null

  union all
  select 'saved_invoice_lines', md5(line_key), 'saved_invoice_lines:' || md5(line_key)
  from private.report_saved_lines where kind = 'invoiced' and report_date is null

  union all
  select 'saved_allocations', md5(line_key), 'saved_allocations:' || md5(line_key)
  from private.report_saved_lines where kind = 'allocated' and report_date is null

  union all
  select 'clinker', md5(invoice_no), 'clinker:' || md5(invoice_no)
  from private.clinker_dispatch_invoices where invoice_date is null

  union all
  select 'scrap', md5(line_key), 'scrap:' || md5(line_key)
  from private.scrap_sales where invoice_date is null

  union all
  select 'dispatch_cancellations', md5(invoice_no), 'dispatch_cancellations:' || md5(invoice_no)
  from private.cancelled_dispatch_invoices where invoice_date is null
)
select source_key, record_hash, cursor_key from exceptions
where ($1::text is null or cursor_key > $1::text)
order by cursor_key
limit $2::integer`;

export async function loadUndatedCanonicalDateExceptionPage(filters: UndatedExceptionFilters) {
  if (!Number.isSafeInteger(filters.limit) || filters.limit < 1 || filters.limit > 500) {
    throw new Error("INVALID_EXCEPTION_PAGE_LIMIT");
  }
  const connectionString = Deno.env.get("SUPABASE_DB_URL");
  if (!connectionString) throw new Error("DATABASE_NOT_CONFIGURED");
  const db = postgres(connectionString, {
    max: 1, idle_timeout: 5, connect_timeout: 10, prepare: false, onnotice: () => {},
  });
  try {
    return await db.begin(async (tx) => {
      await tx.unsafe("set transaction isolation level repeatable read, read only");
      await tx.unsafe("set local statement_timeout = '8000ms'");
      await tx.unsafe("set local lock_timeout = '1000ms'");
      const rows = await tx.unsafe(UNDated_EXCEPTION_SQL, [filters.last_key, filters.limit + 1]);
      const hasMore = rows.length > filters.limit;
      const selected = rows.slice(0, filters.limit).map((row) => {
        const sourceKey = String(row.source_key ?? "");
        const hash = String(row.record_hash ?? "");
        const cursorKey = String(row.cursor_key ?? "");
        if (!(SOURCE_KEYS as readonly string[]).includes(sourceKey) ||
            !/^[a-f0-9]{32}$/.test(hash) || cursorKey !== sourceKey + ":" + hash) {
          throw new Error("INVALID_UNDATED_EXCEPTION_ROW");
        }
        return {
          source_key: sourceKey as UndatedExceptionRow["source_key"],
          source_record_id: sourceKey + ":" + hash,
          source_date: null,
          reason_code: "MISSING_CANONICAL_DATE" as const,
          severity: "review" as const,
          cursor_key: cursorKey,
        };
      });
      const lastKey = hasMore && selected.length ? selected[selected.length - 1].cursor_key : null;
      return {
        rows: selected.map(({ cursor_key: _cursorKey, ...safeRow }) => safeRow),
        has_more: hasMore,
        next_last_key: lastKey,
      };
    });
  } finally {
    await db.end({ timeout: 1 });
  }
}
