-- Preserve an immutable audit of one-time Packing Plant quantity reconciliation.
-- Only production_mt is reconciled; running_hours and all stoppage records remain unchanged.
create table if not exists private.packing_plant_quantity_reconciliation_audit (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null,
  business_date date not null,
  asset_name text not null check (asset_name in ('Packer 1','Packer 2','Packer 3','Bulk Loading')),
  grade text not null check (grade in ('OPC53','PPC')),
  dispatch_mode text not null check (dispatch_mode in ('Bag','Bulk')),
  dispatch_product_codes text[] not null default '{}'::text[],
  original_production_mt numeric not null,
  adjusted_production_mt numeric not null,
  dispatch_target_mt numeric not null,
  adjustment_delta_mt numeric not null,
  status text not null check (status in ('adjusted','manual_review')),
  exception_reason text,
  adjustment_method text not null,
  created_at timestamptz not null default now(),
  unique (batch_id, business_date, asset_name, grade)
);

create index if not exists packing_plant_qty_recon_audit_batch_date_idx
  on private.packing_plant_quantity_reconciliation_audit (batch_id, business_date);

alter table private.packing_plant_quantity_reconciliation_audit enable row level security;
revoke all on table private.packing_plant_quantity_reconciliation_audit from public, anon, authenticated;

comment on table private.packing_plant_quantity_reconciliation_audit is
  'Immutable audit of date-wise Packing Plant production quantity reconciliation to non-cancelled cement dispatch. Running hours are never changed.';
