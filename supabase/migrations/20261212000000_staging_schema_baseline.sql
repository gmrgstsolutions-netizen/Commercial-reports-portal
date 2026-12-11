-- Staging-only baseline reconstructed from production schema metadata.

-- No production rows, auth users, secrets, or storage objects are included.

-- Review security grants and Edge Function secrets separately before portal testing.

create schema if not exists private;



create sequence "private"."weighbridge_upload_log_id_seq" as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1 no cycle;

create sequence "public"."app_report_activity_id_seq" as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1 no cycle;

create sequence "public"."report_summaries_id_seq" as bigint increment by 1 minvalue 1 maxvalue 9223372036854775807 start with 1 cache 1 no cycle;



create table "private"."app_flash_messages" (
  "id" uuid default gen_random_uuid() not null,
  "message" text not null,
  "priority" integer default 50 not null,
  "style" text default 'info'::text not null,
  "starts_at" timestamp with time zone default now() not null,
  "ends_at" timestamp with time zone,
  "is_active" boolean default true not null,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "private"."app_flash_settings" (
  "id" boolean default true not null,
  "daily_target_qty" numeric default 0 not null,
  "automatic_enabled" boolean default true not null,
  "updated_by" uuid,
  "updated_at" timestamp with time zone default now() not null,
  "cement_daily_target_qty" numeric default 0 not null,
  "clinker_daily_target_qty" numeric default 0 not null
);

create table "private"."cancelled_dispatch_invoices" (
  "invoice_no" text not null,
  "invoice_date" date,
  "invoice_type" text default ''::text not null,
  "uploaded_at" timestamp with time zone default now() not null,
  "uploaded_by" uuid default auth.uid() not null
);

create table "private"."cement_dispatch_details" (
  "invoice_no" text not null,
  "dispatch_date" date,
  "product_code" text,
  "qty" numeric,
  "invoice_amount" numeric,
  "oa_no" text,
  "packslip_no" text,
  "sales_channel" text,
  "transporter_code" text,
  "transporter_name" text,
  "warehouse" text,
  "district_name" text,
  "state_name" text,
  "updated_at" timestamp with time zone default now() not null,
  "updated_by" uuid,
  "line_key" text default ''::text not null,
  "customer_name" text default ''::text not null,
  "vehicle_no" text default ''::text not null,
  "taxable_value" numeric,
  "igst" numeric,
  "cgst" numeric,
  "sgst" numeric,
  "total_tax" numeric,
  "total_value" numeric
);

create table "private"."clinker_dispatch_invoices" (
  "invoice_no" text not null,
  "invoice_date" date not null,
  "dispatch_date" date not null,
  "product_code" text not null,
  "qty" numeric not null,
  "vehicle_no" text not null,
  "source_key" text not null,
  "imported_at" timestamp with time zone default now() not null,
  "customer_code" text,
  "customer_name" text,
  "invoice_type" text,
  "company_code" text,
  "order_no" text,
  "transporter_code" text,
  "warehouse" text,
  "ou_code" text,
  "destination_name" text,
  "mandal_name" text,
  "district_name" text,
  "state_name" text,
  "destination_code" text,
  "mandal_code" text,
  "district_code" text,
  "state_code" text,
  "source_file_name" text
);

create table "private"."clinker_dispatch_source_files" (
  "source_key" text not null,
  "source_file_name" text not null,
  "period_from" date not null,
  "period_to" date not null,
  "invoice_count" integer not null,
  "total_qty" numeric not null,
  "completed_at" timestamp with time zone default now() not null
);

create table "private"."packing_bag_stock_baselines" (
  "bag_type_id" uuid not null,
  "as_of_date" date not null,
  "opening_balance" numeric not null,
  "receipts_od" numeric default 0 not null,
  "receipts_mtd" numeric default 0 not null,
  "receipts_ytd" numeric default 0 not null,
  "consumption_od" numeric default 0 not null,
  "consumption_mtd" numeric default 0 not null,
  "consumption_ytd" numeric default 0 not null,
  "damages_od" numeric default 0 not null,
  "damages_mtd" numeric default 0 not null,
  "damages_ytd" numeric default 0 not null,
  "closing_balance" numeric not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "private"."packing_plant_quantity_reconciliation_audit" (
  "id" uuid default gen_random_uuid() not null,
  "batch_id" uuid not null,
  "business_date" date not null,
  "asset_name" text not null,
  "grade" text not null,
  "dispatch_mode" text not null,
  "dispatch_product_codes" text[] default '{}'::text[] not null,
  "original_production_mt" numeric not null,
  "adjusted_production_mt" numeric not null,
  "dispatch_target_mt" numeric not null,
  "adjustment_delta_mt" numeric not null,
  "status" text not null,
  "exception_reason" text,
  "adjustment_method" text not null,
  "created_at" timestamp with time zone default now() not null
);

create table "private"."report_import_lines" (
  "import_id" uuid not null,
  "owner_id" uuid not null,
  "line_key" text not null,
  "report_date" date not null,
  "product_code" text not null,
  "product_name" text not null,
  "kind" text not null,
  "qty" numeric not null,
  "truck" text default ''::text not null,
  "truck_count" integer default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "source_ref" text,
  "carrier_code" text,
  "state_name" text,
  "district_name" text,
  "order_no" text,
  "customer_name" text
);

create table "private"."report_saved_lines" (
  "line_key" text not null,
  "report_date" date not null,
  "product_code" text not null,
  "product_name" text not null,
  "kind" text not null,
  "qty" numeric not null,
  "truck" text default ''::text not null,
  "truck_count" integer default 0 not null,
  "source_ref" text,
  "carrier_code" text,
  "state_name" text,
  "district_name" text,
  "order_no" text,
  "customer_name" text
);

create table "private"."scrap_sales" (
  "line_key" text not null,
  "invoice_no" text not null,
  "invoice_date" date not null,
  "item_code" text not null,
  "customer_code" text default ''::text not null,
  "customer_name" text default ''::text not null,
  "vehicle_no" text default ''::text not null,
  "destination_name" text default ''::text not null,
  "mandal_name" text default ''::text not null,
  "district_name" text default ''::text not null,
  "state_name" text default ''::text not null,
  "sales_channel" text default ''::text not null,
  "warehouse" text default ''::text not null,
  "quantity" numeric not null,
  "basic_value" numeric default 0 not null,
  "cgst" numeric default 0 not null,
  "sgst" numeric default 0 not null,
  "igst" numeric default 0 not null,
  "tax" numeric default 0 not null,
  "total_value" numeric default 0 not null,
  "uploaded_at" timestamp with time zone default now() not null,
  "uploaded_by" uuid default auth.uid() not null
);

create table "private"."shift_incharge_signoffs" (
  "report_type" text not null,
  "report_date" date not null,
  "shift_incharge_name" text not null,
  "updated_by" uuid not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "private"."viewer_app_permissions" (
  "user_id" uuid not null,
  "date_access" text default 'all_dates'::text not null,
  "allow_whatsapp" boolean default true not null,
  "allow_csv" boolean default true not null,
  "custom_from_date" date,
  "custom_to_date" date,
  "updated_at" timestamp with time zone default now() not null,
  "updated_by" uuid
);

create table "private"."viewer_device_sessions" (
  "user_id" uuid not null,
  "session_id" uuid not null,
  "registered_at" timestamp with time zone default now() not null,
  "last_seen_at" timestamp with time zone default now() not null
);

create table "private"."viewer_report_permissions" (
  "user_id" uuid not null,
  "report_key" text not null,
  "allowed" boolean default true not null,
  "updated_at" timestamp with time zone default now() not null,
  "updated_by" uuid
);

create table "private"."weighbridge_completed" (
  "line_key" text not null,
  "pass_no" text default ''::text not null,
  "rf_code" text default ''::text not null,
  "vehicle_no" text default ''::text not null,
  "dc_no" text default ''::text not null,
  "dc_date" date,
  "dc_qty" numeric,
  "material" text default ''::text not null,
  "from_place" text default ''::text not null,
  "to_place" text default ''::text not null,
  "transporter" text default ''::text not null,
  "supplier" text default ''::text not null,
  "weigh_type" text default ''::text not null,
  "shift" text default ''::text not null,
  "first_weight" numeric,
  "first_date" date,
  "first_time" time without time zone,
  "second_weight" numeric,
  "second_date" date not null,
  "second_time" time without time zone,
  "net_weight" numeric,
  "time_diff" text default ''::text not null,
  "source_file_name" text default ''::text not null,
  "uploaded_by" uuid,
  "uploaded_at" timestamp with time zone default now() not null
);

create table "private"."weighbridge_outside_gate" (
  "line_key" text not null,
  "entry_at" timestamp with time zone,
  "rf_code" text default ''::text not null,
  "vehicle_no" text default ''::text not null,
  "material" text default ''::text not null,
  "from_place" text default ''::text not null,
  "to_place" text default ''::text not null,
  "transporter" text default ''::text not null,
  "supplier" text default ''::text not null,
  "invoice_weight" numeric,
  "source_file_name" text default ''::text not null,
  "uploaded_by" uuid,
  "uploaded_at" timestamp with time zone default now() not null,
  "dc_qty" numeric default 0 not null,
  "dc_date" date
);

create table "private"."weighbridge_under_loading" (
  "line_key" text not null,
  "report_date" date,
  "pass_no" text default ''::text not null,
  "rf_code" text default ''::text not null,
  "vehicle_no" text default ''::text not null,
  "po_no" text default ''::text not null,
  "lr_no" text default ''::text not null,
  "lr_date" date,
  "dc_no" text default ''::text not null,
  "dc_date" date,
  "dc_qty" numeric,
  "material" text default ''::text not null,
  "from_place" text default ''::text not null,
  "to_place" text default ''::text not null,
  "transporter" text default ''::text not null,
  "supplier" text default ''::text not null,
  "weigh_type" text default ''::text not null,
  "shift" text default ''::text not null,
  "first_weight" numeric,
  "first_date" date,
  "first_time" time without time zone,
  "invoice_no" text default ''::text not null,
  "invoice_date" date,
  "invoice_qty" numeric,
  "source_file_name" text default ''::text not null,
  "uploaded_by" uuid,
  "uploaded_at" timestamp with time zone default now() not null
);

create table "private"."weighbridge_upload_log" (
  "id" bigint generated always as identity not null,
  "dataset" text not null,
  "source_file_name" text default ''::text not null,
  "source_row_count" integer default 0 not null,
  "inserted_row_count" integer default 0 not null,
  "duplicate_row_count" integer default 0 not null,
  "uploaded_by" uuid,
  "uploaded_at" timestamp with time zone default now() not null
);

create table "public"."app_login_security" (
  "user_id" uuid not null,
  "failed_attempts" smallint default 0 not null,
  "is_locked" boolean default false not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."app_report_activity" (
  "id" bigint default nextval('app_report_activity_id_seq'::regclass) not null,
  "user_id" uuid not null,
  "session_id" uuid,
  "report_key" text not null,
  "report_name" text not null,
  "selected_from_date" date,
  "selected_to_date" date,
  "opened_at" timestamp with time zone default now() not null
);

create table "public"."app_user_sessions" (
  "id" uuid not null,
  "user_id" uuid not null,
  "device_label" text default 'Android device'::text not null,
  "app_version" text default ''::text not null,
  "login_at" timestamp with time zone default now() not null,
  "last_seen_at" timestamp with time zone default now() not null,
  "logout_at" timestamp with time zone,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null
);

create table "public"."packing_bag_opening_balances" (
  "id" uuid default gen_random_uuid() not null,
  "bag_type_id" uuid not null,
  "financial_year_start" date not null,
  "quantity" numeric(18,3) not null,
  "created_by" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."packing_bag_receipts" (
  "id" uuid default gen_random_uuid() not null,
  "bag_type_id" uuid not null,
  "receipt_date" date not null,
  "quantity" numeric(18,3) not null,
  "source_ref" text,
  "remarks" text,
  "created_by" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null
);

create table "public"."packing_bag_types" (
  "id" uuid default gen_random_uuid() not null,
  "code" text not null,
  "name" text not null,
  "uom" text default 'NOS'::text not null,
  "product_codes" text[] default '{}'::text[] not null,
  "sales_channels" text[] default '{}'::text[] not null,
  "bags_per_mt" numeric(12,4) default 20 not null,
  "damage_rate" numeric(10,6) default 0.0004 not null,
  "sort_order" integer default 100 not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "item_code" text,
  "description" text
);

create table "public"."packing_bag_usage_uploads" (
  "id" uuid default gen_random_uuid() not null,
  "bag_type_id" uuid not null,
  "usage_date" date not null,
  "consumption_qty" numeric(14,2) default 0 not null,
  "damages_qty" numeric(14,2) default 0 not null,
  "remarks" text,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."packing_plant_grade_performance_daily" (
  "business_date" date not null,
  "asset_name" text not null,
  "grade" text not null,
  "production_mt" numeric default 0 not null,
  "running_hours" numeric default 0 not null,
  "source_file" text,
  "uploaded_by" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."packing_plant_historical_stoppage_reason_daily" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "asset_name" text not null,
  "stoppage_reason" text not null,
  "stoppage_hours" numeric default 0 not null,
  "source_file" text,
  "source_sheet" text,
  "uploaded_by" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "reason_description" text,
  "reason_description_source_file" text,
  "reason_description_uploaded_by" uuid,
  "reason_description_uploaded_at" timestamp with time zone
);

create table "public"."packing_plant_historical_stoppage_summary_daily" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "asset_name" text not null,
  "total_stoppage_hours" numeric default 0 not null,
  "running_hours" numeric default 0 not null,
  "available_hours" numeric default 24 not null,
  "utilisation_percent" numeric,
  "dispatch_mt" numeric,
  "avg_packer_tph" numeric,
  "source_file" text,
  "source_sheet" text,
  "uploaded_by" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_attendance" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "shift_code" text not null,
  "employee_id" uuid not null,
  "attendance_status" text default 'present'::text not null,
  "duty_classification" text default 'actual_duty'::text not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "overtime_hours" numeric(8,2) default 0 not null
);

create table "public"."pp_auto_packer_cleaning_adjustments" (
  "id" uuid default gen_random_uuid() not null,
  "auto_shift_date" date not null,
  "auto_shift_code" text not null,
  "packer_code" text not null,
  "original_row" jsonb not null,
  "created_at" timestamp with time zone default now() not null
);

create table "public"."pp_bag_counting_sessions" (
  "id" uuid default gen_random_uuid() not null,
  "import_key" text not null,
  "source_report_date" date not null,
  "business_date" date not null,
  "shift_code" text not null,
  "counter_no" smallint not null,
  "packer_code" text not null,
  "vehicle_number" text not null,
  "loading_start" timestamp with time zone not null,
  "loading_end" timestamp with time zone not null,
  "duration_seconds" integer not null,
  "source_file_name" text,
  "imported_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "grade" text,
  "bag_type" text,
  "target_bags" numeric
);

create table "public"."pp_daily_stoppage_reasons" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "asset_name" text not null,
  "category" text not null,
  "reason" text not null,
  "stoppage_hours" numeric(6,2) not null,
  "created_by" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "start_time" time without time zone,
  "end_time" time without time zone,
  "updated_by" uuid,
  "stoppage_classification" text default 'Unplanned'::text not null,
  "auto_generated" boolean default false not null,
  "auto_shift_date" date,
  "auto_shift_code" text
);

create table "public"."pp_employees" (
  "id" uuid default gen_random_uuid() not null,
  "employee_code" text,
  "full_name" text not null,
  "staff_category" text not null,
  "is_active" boolean default true not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "mobile_no" text
);

create table "public"."pp_holidays" (
  "id" uuid default gen_random_uuid() not null,
  "holiday_date" date not null,
  "description" text not null,
  "is_active" boolean default true not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_overtime_entries" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "employee_id" uuid not null,
  "from_time" time without time zone not null,
  "to_time" time without time zone not null,
  "overtime_minutes" integer not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_packslip_timestamps" (
  "id" uuid default gen_random_uuid() not null,
  "packslip_date" date not null,
  "packslip_no" text not null,
  "item_code" text not null,
  "customer_code" text,
  "customer_name" text,
  "quantity" numeric(14,3) default 0 not null,
  "created_date" timestamp without time zone,
  "packslip_shipped_date" timestamp without time zone,
  "time_difference" text,
  "carrier_code" text,
  "vehicle_no" text,
  "destination_name" text,
  "company_code" text default 'ACL'::text not null,
  "source_file_name" text,
  "source_row_number" integer,
  "imported_by" uuid,
  "imported_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_production" (
  "id" uuid default gen_random_uuid() not null,
  "shift_id" uuid not null,
  "packer_code" text not null,
  "product_code" text not null,
  "quantity_mt" numeric(14,2) default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "period_code" text default 'FULL'::text not null
);

create table "public"."pp_running_intervals" (
  "id" uuid default gen_random_uuid() not null,
  "shift_id" uuid not null,
  "packer_code" text not null,
  "product_code" text not null,
  "start_minute" smallint not null,
  "end_minute" smallint not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_shift_staff" (
  "id" uuid default gen_random_uuid() not null,
  "shift_id" uuid not null,
  "packing_plc_operator" text,
  "truck_loading_operator" text,
  "shift_incharge" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_shifts" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "shift_code" text not null,
  "status" text default 'draft'::text not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_stoppage_reasons" (
  "id" uuid default gen_random_uuid() not null,
  "category" text not null,
  "reason" text not null,
  "is_active" boolean default true not null,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."pp_stoppages" (
  "id" uuid default gen_random_uuid() not null,
  "shift_id" uuid not null,
  "packer_code" text not null,
  "start_minute" smallint not null,
  "end_minute" smallint not null,
  "category" text not null,
  "reason_id" uuid,
  "reason_snapshot" text not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "stoppage_classification" text default 'Unplanned'::text not null,
  "auto_generated" boolean default false not null,
  "auto_shift_date" date,
  "auto_shift_code" text
);

create table "public"."pp_truck_loading" (
  "id" uuid default gen_random_uuid() not null,
  "business_date" date not null,
  "shift_code" text not null,
  "vehicle_number" text not null,
  "product_code" text not null,
  "quantity_mt" numeric(14,2) not null,
  "remarks" text,
  "created_by" uuid not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table "public"."profiles" (
  "id" uuid not null,
  "email" text not null,
  "full_name" text,
  "role" text default 'viewer'::text not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "must_change_password" boolean default true not null
);

create table "public"."report_summaries" (
  "id" bigint generated always as identity not null,
  "upload_id" uuid not null,
  "product_code" text not null,
  "product_name" text,
  "on_date_qty" numeric(20,3) default 0 not null,
  "mtd_qty" numeric(20,3) default 0 not null,
  "ytd_qty" numeric(20,3) default 0 not null,
  "under_loading_qty" numeric(20,3) default 0 not null,
  "loading_truck_count" integer default 0 not null,
  "carrier_codes" text default ''::text not null
);

create table "public"."report_uploads" (
  "id" uuid default gen_random_uuid() not null,
  "report_date" date not null,
  "year_type" text not null,
  "source_file_name" text not null,
  "source_row_count" integer not null,
  "source_checksum" text,
  "uploaded_by" uuid default auth.uid() not null,
  "uploaded_at" timestamp with time zone default now() not null
);



alter table "private"."app_flash_messages" add constraint "app_flash_messages_check" CHECK (ends_at IS NULL OR ends_at > starts_at);

alter table "private"."app_flash_messages" add constraint "app_flash_messages_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "private"."app_flash_messages" add constraint "app_flash_messages_message_check" CHECK (length(TRIM(BOTH FROM message)) >= 1 AND length(TRIM(BOTH FROM message)) <= 500);

alter table "private"."app_flash_messages" add constraint "app_flash_messages_pkey" PRIMARY KEY (id);

alter table "private"."app_flash_messages" add constraint "app_flash_messages_priority_check" CHECK (priority >= 1 AND priority <= 100);

alter table "private"."app_flash_messages" add constraint "app_flash_messages_style_check" CHECK (style = ANY (ARRAY['info'::text, 'success'::text, 'warning'::text, 'urgent'::text]));

alter table "private"."app_flash_settings" add constraint "app_flash_settings_cement_daily_target_qty_check" CHECK (cement_daily_target_qty >= 0::numeric);

alter table "private"."app_flash_settings" add constraint "app_flash_settings_clinker_daily_target_qty_check" CHECK (clinker_daily_target_qty >= 0::numeric);

alter table "private"."app_flash_settings" add constraint "app_flash_settings_daily_target_qty_check" CHECK (daily_target_qty >= 0::numeric);

alter table "private"."app_flash_settings" add constraint "app_flash_settings_id_check" CHECK (id);

alter table "private"."app_flash_settings" add constraint "app_flash_settings_pkey" PRIMARY KEY (id);

alter table "private"."app_flash_settings" add constraint "app_flash_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);

alter table "private"."cancelled_dispatch_invoices" add constraint "cancelled_dispatch_invoices_pkey" PRIMARY KEY (invoice_no);

alter table "private"."cement_dispatch_details" add constraint "cement_dispatch_details_pkey" PRIMARY KEY (invoice_no);

alter table "private"."clinker_dispatch_invoices" add constraint "clinker_dispatch_invoices_pkey" PRIMARY KEY (invoice_no);

alter table "private"."clinker_dispatch_invoices" add constraint "clinker_dispatch_invoices_product_code_check" CHECK (product_code = 'CLN'::text);

alter table "private"."clinker_dispatch_invoices" add constraint "clinker_dispatch_invoices_qty_check" CHECK (qty > 0::numeric);

alter table "private"."clinker_dispatch_source_files" add constraint "clinker_dispatch_source_files_pkey" PRIMARY KEY (source_key);

alter table "private"."packing_bag_stock_baselines" add constraint "packing_bag_stock_baselines_asof_check" CHECK (as_of_date = '2026-11-18'::date);

alter table "private"."packing_bag_stock_baselines" add constraint "packing_bag_stock_baselines_bag_type_id_fkey" FOREIGN KEY (bag_type_id) REFERENCES packing_bag_types(id) ON DELETE RESTRICT;

alter table "private"."packing_bag_stock_baselines" add constraint "packing_bag_stock_baselines_closing_balance_check" CHECK (closing_balance >= 0::numeric);

alter table "private"."packing_bag_stock_baselines" add constraint "packing_bag_stock_baselines_opening_balance_check" CHECK (opening_balance >= 0::numeric);

alter table "private"."packing_bag_stock_baselines" add constraint "packing_bag_stock_baselines_pkey" PRIMARY KEY (bag_type_id);

alter table "private"."packing_plant_quantity_reconciliation_audit" add constraint "packing_plant_quantity_reconc_batch_id_business_date_asset__key" UNIQUE (batch_id, business_date, asset_name, grade);

alter table "private"."packing_plant_quantity_reconciliation_audit" add constraint "packing_plant_quantity_reconciliation_audit_asset_name_check" CHECK (asset_name = ANY (ARRAY['Packer 1'::text, 'Packer 2'::text, 'Packer 3'::text, 'Bulk Loading'::text]));

alter table "private"."packing_plant_quantity_reconciliation_audit" add constraint "packing_plant_quantity_reconciliation_audit_dispatch_mode_check" CHECK (dispatch_mode = ANY (ARRAY['Bag'::text, 'Bulk'::text]));

alter table "private"."packing_plant_quantity_reconciliation_audit" add constraint "packing_plant_quantity_reconciliation_audit_grade_check" CHECK (grade = ANY (ARRAY['OPC53'::text, 'PPC'::text]));

alter table "private"."packing_plant_quantity_reconciliation_audit" add constraint "packing_plant_quantity_reconciliation_audit_pkey" PRIMARY KEY (id);

alter table "private"."packing_plant_quantity_reconciliation_audit" add constraint "packing_plant_quantity_reconciliation_audit_status_check" CHECK (status = ANY (ARRAY['adjusted'::text, 'manual_review'::text]));

alter table "private"."report_import_lines" add constraint "report_import_lines_kind_check" CHECK (kind = ANY (ARRAY['invoiced'::text, 'allocated'::text]));

alter table "private"."report_import_lines" add constraint "report_import_lines_pkey" PRIMARY KEY (import_id, line_key);

alter table "private"."report_saved_lines" add constraint "report_saved_lines_kind_check" CHECK (kind = ANY (ARRAY['invoiced'::text, 'allocated'::text]));

alter table "private"."report_saved_lines" add constraint "report_saved_lines_pkey" PRIMARY KEY (line_key);

alter table "private"."scrap_sales" add constraint "scrap_sales_pkey" PRIMARY KEY (line_key);

alter table "private"."shift_incharge_signoffs" add constraint "shift_incharge_signoffs_pkey" PRIMARY KEY (report_type, report_date);

alter table "private"."shift_incharge_signoffs" add constraint "shift_incharge_signoffs_report_type_check" CHECK (report_type = ANY (ARRAY['dispatch'::text, 'weighbridge'::text]));

alter table "private"."shift_incharge_signoffs" add constraint "shift_incharge_signoffs_shift_incharge_name_check" CHECK (length(TRIM(BOTH FROM shift_incharge_name)) >= 1 AND length(TRIM(BOTH FROM shift_incharge_name)) <= 200);

alter table "private"."shift_incharge_signoffs" add constraint "shift_incharge_signoffs_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);

alter table "private"."viewer_app_permissions" add constraint "viewer_app_permissions_check" CHECK (custom_from_date IS NULL OR custom_to_date IS NULL OR custom_from_date <= custom_to_date);

alter table "private"."viewer_app_permissions" add constraint "viewer_app_permissions_date_access_check" CHECK (date_access = ANY (ARRAY['current_day'::text, 'last_2_days'::text, 'last_7_days'::text, 'last_30_days'::text, 'custom_range'::text, 'all_dates'::text]));

alter table "private"."viewer_app_permissions" add constraint "viewer_app_permissions_pkey" PRIMARY KEY (user_id);

alter table "private"."viewer_app_permissions" add constraint "viewer_app_permissions_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);

alter table "private"."viewer_app_permissions" add constraint "viewer_app_permissions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table "private"."viewer_device_sessions" add constraint "viewer_device_sessions_pkey" PRIMARY KEY (user_id);

alter table "private"."viewer_device_sessions" add constraint "viewer_device_sessions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table "private"."viewer_report_permissions" add constraint "viewer_report_permissions_pkey" PRIMARY KEY (user_id, report_key);

alter table "private"."viewer_report_permissions" add constraint "viewer_report_permissions_report_key_check" CHECK (report_key = ANY (ARRAY['product'::text, 'under_loading'::text, 'state'::text, 'trade'::text, 'invoice'::text, 'monthly_yearly'::text, 'weighbridge'::text, 'scrap'::text, 'scrap_invoice'::text, 'weighbridge_transaction'::text, 'clinker_customer'::text, 'transporter_dispatch'::text, 'transporter_day_wise'::text, 'weighbridge_raw_material'::text]));

alter table "private"."viewer_report_permissions" add constraint "viewer_report_permissions_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);

alter table "private"."viewer_report_permissions" add constraint "viewer_report_permissions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table "private"."weighbridge_completed" add constraint "weighbridge_completed_pkey" PRIMARY KEY (line_key);

alter table "private"."weighbridge_outside_gate" add constraint "weighbridge_outside_gate_pkey" PRIMARY KEY (line_key);

alter table "private"."weighbridge_under_loading" add constraint "weighbridge_under_loading_pkey" PRIMARY KEY (line_key);

alter table "private"."weighbridge_upload_log" add constraint "weighbridge_upload_log_dataset_check" CHECK (dataset = ANY (ARRAY['completed'::text, 'under_loading'::text, 'outside_gate'::text]));

alter table "private"."weighbridge_upload_log" add constraint "weighbridge_upload_log_pkey" PRIMARY KEY (id);

alter table "public"."app_login_security" add constraint "app_login_security_failed_attempts_check" CHECK (failed_attempts >= 0 AND failed_attempts <= 5);

alter table "public"."app_login_security" add constraint "app_login_security_pkey" PRIMARY KEY (user_id);

alter table "public"."app_login_security" add constraint "app_login_security_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table "public"."app_report_activity" add constraint "app_report_activity_pkey" PRIMARY KEY (id);

alter table "public"."app_report_activity" add constraint "app_report_activity_session_id_fkey" FOREIGN KEY (session_id) REFERENCES app_user_sessions(id) ON DELETE SET NULL;

alter table "public"."app_report_activity" add constraint "app_report_activity_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table "public"."app_user_sessions" add constraint "app_user_sessions_pkey" PRIMARY KEY (id);

alter table "public"."app_user_sessions" add constraint "app_user_sessions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table "public"."packing_bag_opening_balances" add constraint "packing_bag_opening_balances_bag_type_id_financial_year_sta_key" UNIQUE (bag_type_id, financial_year_start);

alter table "public"."packing_bag_opening_balances" add constraint "packing_bag_opening_balances_bag_type_id_fkey" FOREIGN KEY (bag_type_id) REFERENCES packing_bag_types(id);

alter table "public"."packing_bag_opening_balances" add constraint "packing_bag_opening_balances_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."packing_bag_opening_balances" add constraint "packing_bag_opening_balances_financial_year_start_check" CHECK (EXTRACT(month FROM financial_year_start) = 4::numeric AND EXTRACT(day FROM financial_year_start) = 1::numeric);

alter table "public"."packing_bag_opening_balances" add constraint "packing_bag_opening_balances_pkey" PRIMARY KEY (id);

alter table "public"."packing_bag_opening_balances" add constraint "packing_bag_opening_balances_quantity_check" CHECK (quantity >= 0::numeric);

alter table "public"."packing_bag_receipts" add constraint "packing_bag_receipts_bag_type_id_fkey" FOREIGN KEY (bag_type_id) REFERENCES packing_bag_types(id);

alter table "public"."packing_bag_receipts" add constraint "packing_bag_receipts_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."packing_bag_receipts" add constraint "packing_bag_receipts_pkey" PRIMARY KEY (id);

alter table "public"."packing_bag_receipts" add constraint "packing_bag_receipts_quantity_check" CHECK (quantity > 0::numeric);

alter table "public"."packing_bag_types" add constraint "packing_bag_types_bags_per_mt_check" CHECK (bags_per_mt > 0::numeric);

alter table "public"."packing_bag_types" add constraint "packing_bag_types_code_key" UNIQUE (code);

alter table "public"."packing_bag_types" add constraint "packing_bag_types_damage_rate_check" CHECK (damage_rate >= 0::numeric AND damage_rate <= 0.05);

alter table "public"."packing_bag_types" add constraint "packing_bag_types_pkey" PRIMARY KEY (id);

alter table "public"."packing_bag_usage_uploads" add constraint "packing_bag_usage_uploads_bag_type_id_fkey" FOREIGN KEY (bag_type_id) REFERENCES packing_bag_types(id);

alter table "public"."packing_bag_usage_uploads" add constraint "packing_bag_usage_uploads_bag_type_id_usage_date_key" UNIQUE (bag_type_id, usage_date);

alter table "public"."packing_bag_usage_uploads" add constraint "packing_bag_usage_uploads_consumption_qty_check" CHECK (consumption_qty >= 0::numeric);

alter table "public"."packing_bag_usage_uploads" add constraint "packing_bag_usage_uploads_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."packing_bag_usage_uploads" add constraint "packing_bag_usage_uploads_damages_qty_check" CHECK (damages_qty >= 0::numeric);

alter table "public"."packing_bag_usage_uploads" add constraint "packing_bag_usage_uploads_pkey" PRIMARY KEY (id);

alter table "public"."packing_plant_grade_performance_daily" add constraint "packing_plant_grade_performance_daily_asset_name_check" CHECK (asset_name = ANY (ARRAY['Packer 1'::text, 'Packer 2'::text, 'Packer 3'::text, 'Bulk Loading'::text]));

alter table "public"."packing_plant_grade_performance_daily" add constraint "packing_plant_grade_performance_daily_grade_check" CHECK (grade = ANY (ARRAY['OPC53'::text, 'PPC'::text]));

alter table "public"."packing_plant_grade_performance_daily" add constraint "packing_plant_grade_performance_daily_pkey" PRIMARY KEY (business_date, asset_name, grade);

alter table "public"."packing_plant_grade_performance_daily" add constraint "packing_plant_grade_performance_daily_production_mt_check" CHECK (production_mt >= 0::numeric);

alter table "public"."packing_plant_grade_performance_daily" add constraint "packing_plant_grade_performance_daily_running_hours_check" CHECK (running_hours >= 0::numeric AND running_hours <= 24::numeric);

alter table "public"."packing_plant_historical_stoppage_reason_daily" add constraint "packing_plant_hist_stop_reason_daily_unique" UNIQUE (business_date, asset_name, stoppage_reason);

alter table "public"."packing_plant_historical_stoppage_reason_daily" add constraint "packing_plant_historical_stop_reason_description_uploaded__fkey" FOREIGN KEY (reason_description_uploaded_by) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table "public"."packing_plant_historical_stoppage_reason_daily" add constraint "packing_plant_historical_stoppage_reason_d_stoppage_hours_check" CHECK (stoppage_hours >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_reason_daily" add constraint "packing_plant_historical_stoppage_reason_daily_asset_name_check" CHECK (asset_name = ANY (ARRAY['Packer 1'::text, 'Packer 2'::text, 'Packer 3'::text]));

alter table "public"."packing_plant_historical_stoppage_reason_daily" add constraint "packing_plant_historical_stoppage_reason_daily_pkey" PRIMARY KEY (id);

alter table "public"."packing_plant_historical_stoppage_reason_daily" add constraint "packing_plant_historical_stoppage_reason_daily_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_hist_stop_summary_daily_unique" UNIQUE (business_date, asset_name);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_su_total_stoppage_hours_check" CHECK (total_stoppage_hours >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_sum_utilisation_percent_check" CHECK (utilisation_percent >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary__avg_packer_tph_check" CHECK (avg_packer_tph >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary_available_hours_check" CHECK (available_hours >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary_d_running_hours_check" CHECK (running_hours >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary_dai_dispatch_mt_check" CHECK (dispatch_mt >= 0::numeric);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary_dail_asset_name_check" CHECK (asset_name = ANY (ARRAY['Packer 1'::text, 'Packer 2'::text, 'Packer 3'::text]));

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary_dail_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);

alter table "public"."packing_plant_historical_stoppage_summary_daily" add constraint "packing_plant_historical_stoppage_summary_daily_pkey" PRIMARY KEY (id);

alter table "public"."pp_attendance" add constraint "pp_attendance_attendance_status_check" CHECK (attendance_status = ANY (ARRAY['present'::text, 'absent'::text]));

alter table "public"."pp_attendance" add constraint "pp_attendance_business_date_shift_code_employee_id_key" UNIQUE (business_date, shift_code, employee_id);

alter table "public"."pp_attendance" add constraint "pp_attendance_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_attendance" add constraint "pp_attendance_duty_classification_check" CHECK (duty_classification = ANY (ARRAY['actual_duty'::text, 'extra_duty'::text]));

alter table "public"."pp_attendance" add constraint "pp_attendance_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES pp_employees(id);

alter table "public"."pp_attendance" add constraint "pp_attendance_overtime_hours_nonnegative" CHECK (overtime_hours >= 0::numeric);

alter table "public"."pp_attendance" add constraint "pp_attendance_pkey" PRIMARY KEY (id);

alter table "public"."pp_attendance" add constraint "pp_attendance_shift_code_check" CHECK (shift_code = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'G'::text]));

alter table "public"."pp_auto_packer_cleaning_adjustments" add constraint "pp_auto_packer_cleaning_adjustments_pkey" PRIMARY KEY (id);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_bag_type_check" CHECK (bag_type IS NULL OR (bag_type = ANY (ARRAY['YELLOW'::text, 'WHITE'::text, 'LAMINATED'::text])));

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_grade_check" CHECK (grade IS NULL OR (grade = ANY (ARRAY['OPC'::text, 'PPC'::text])));

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_check" CHECK (loading_end >= loading_start);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_counter_no_check" CHECK (counter_no >= 1 AND counter_no <= 4);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_duration_seconds_check" CHECK (duration_seconds >= 0);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_import_key_key" UNIQUE (import_key);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_imported_by_fkey" FOREIGN KEY (imported_by) REFERENCES auth.users(id);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_packer_code_check" CHECK (packer_code = ANY (ARRAY['P1'::text, 'P2'::text, 'P3'::text]));

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_pkey" PRIMARY KEY (id);

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_sessions_shift_code_check" CHECK (shift_code = ANY (ARRAY['A'::text, 'B'::text, 'C'::text]));

alter table "public"."pp_bag_counting_sessions" add constraint "pp_bag_counting_target_bags_check" CHECK (target_bags IS NULL OR target_bags > 0::numeric);

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_asset_name_check" CHECK (asset_name = ANY (ARRAY['Packer 1'::text, 'Packer 2'::text, 'Packer 3'::text, 'Bulk Loading'::text]));

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_category_check" CHECK (category = ANY (ARRAY['Mechanical'::text, 'Electrical'::text, 'Instrumentation'::text, 'Process'::text, 'Planned'::text]));

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_classification_check" CHECK (stoppage_classification = ANY (ARRAY['Planned'::text, 'Unplanned'::text]));

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_pkey" PRIMARY KEY (id);

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_reason_check" CHECK (length(btrim(reason)) > 0);

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_stoppage_hours_check" CHECK (stoppage_hours > 0::numeric AND stoppage_hours <= 24::numeric);

alter table "public"."pp_daily_stoppage_reasons" add constraint "pp_daily_stoppage_reasons_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id);

alter table "public"."pp_employees" add constraint "pp_employees_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_employees" add constraint "pp_employees_employee_code_key" UNIQUE (employee_code);

alter table "public"."pp_employees" add constraint "pp_employees_pkey" PRIMARY KEY (id);

alter table "public"."pp_employees" add constraint "pp_employees_staff_category_check" CHECK (staff_category = ANY (ARRAY['Packer Operator'::text, 'Loading Operator'::text, 'Bulk Loading Operator'::text, 'Belt Helper'::text, 'Packing PLC Operator'::text, 'Truck Loading Supervisor'::text, 'Shift Incharge'::text, 'Housekeeping Helper'::text]));

alter table "public"."pp_holidays" add constraint "pp_holidays_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_holidays" add constraint "pp_holidays_holiday_date_key" UNIQUE (holiday_date);

alter table "public"."pp_holidays" add constraint "pp_holidays_pkey" PRIMARY KEY (id);

alter table "public"."pp_overtime_entries" add constraint "pp_overtime_entries_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_overtime_entries" add constraint "pp_overtime_entries_employee_date_unique" UNIQUE (business_date, employee_id);

alter table "public"."pp_overtime_entries" add constraint "pp_overtime_entries_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES pp_employees(id) ON DELETE RESTRICT;

alter table "public"."pp_overtime_entries" add constraint "pp_overtime_entries_overtime_minutes_check" CHECK (overtime_minutes >= 5 AND overtime_minutes <= 1435 AND (overtime_minutes % 5) = 0);

alter table "public"."pp_overtime_entries" add constraint "pp_overtime_entries_pkey" PRIMARY KEY (id);

alter table "public"."pp_overtime_entries" add constraint "pp_overtime_entries_time_diff" CHECK (from_time <> to_time);

alter table "public"."pp_packslip_timestamps" add constraint "pp_packslip_timestamps_company_packslip_key" UNIQUE (company_code, packslip_no);

alter table "public"."pp_packslip_timestamps" add constraint "pp_packslip_timestamps_imported_by_fkey" FOREIGN KEY (imported_by) REFERENCES auth.users(id);

alter table "public"."pp_packslip_timestamps" add constraint "pp_packslip_timestamps_pkey" PRIMARY KEY (id);

alter table "public"."pp_production" add constraint "pp_production_packer_code_check" CHECK (packer_code = ANY (ARRAY['P1'::text, 'P2'::text, 'P3'::text, 'BULK'::text]));

alter table "public"."pp_production" add constraint "pp_production_pkey" PRIMARY KEY (id);

alter table "public"."pp_production" add constraint "pp_production_product_code_check" CHECK (product_code = ANY (ARRAY['PPC'::text, 'OPC'::text]));

alter table "public"."pp_production" add constraint "pp_production_quantity_mt_check" CHECK (quantity_mt >= 0::numeric);

alter table "public"."pp_production" add constraint "pp_production_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES pp_shifts(id) ON DELETE CASCADE;

alter table "public"."pp_running_intervals" add constraint "pp_running_intervals_check" CHECK (end_minute > 0 AND end_minute <= 1440 AND end_minute > start_minute);

alter table "public"."pp_running_intervals" add constraint "pp_running_intervals_packer_code_check" CHECK (packer_code = ANY (ARRAY['P1'::text, 'P2'::text, 'P3'::text, 'BULK'::text]));

alter table "public"."pp_running_intervals" add constraint "pp_running_intervals_pkey" PRIMARY KEY (id);

alter table "public"."pp_running_intervals" add constraint "pp_running_intervals_product_code_check" CHECK (product_code = ANY (ARRAY['PPC'::text, 'OPC'::text, 'BULK'::text]));

alter table "public"."pp_running_intervals" add constraint "pp_running_intervals_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES pp_shifts(id) ON DELETE CASCADE;

alter table "public"."pp_running_intervals" add constraint "pp_running_intervals_start_minute_check" CHECK (start_minute >= 0 AND start_minute < 1440);

alter table "public"."pp_shift_staff" add constraint "pp_shift_staff_pkey" PRIMARY KEY (id);

alter table "public"."pp_shift_staff" add constraint "pp_shift_staff_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES pp_shifts(id) ON DELETE CASCADE;

alter table "public"."pp_shift_staff" add constraint "pp_shift_staff_shift_id_key" UNIQUE (shift_id);

alter table "public"."pp_shifts" add constraint "pp_shifts_business_date_shift_code_key" UNIQUE (business_date, shift_code);

alter table "public"."pp_shifts" add constraint "pp_shifts_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_shifts" add constraint "pp_shifts_pkey" PRIMARY KEY (id);

alter table "public"."pp_shifts" add constraint "pp_shifts_shift_code_check" CHECK (shift_code = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'D'::text]));

alter table "public"."pp_shifts" add constraint "pp_shifts_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text]));

alter table "public"."pp_stoppage_reasons" add constraint "pp_stoppage_reasons_category_check" CHECK (category = ANY (ARRAY['Mechanical'::text, 'Electrical'::text, 'Instrumentation'::text, 'Process'::text, 'Planned'::text]));

alter table "public"."pp_stoppage_reasons" add constraint "pp_stoppage_reasons_category_reason_key" UNIQUE (category, reason);

alter table "public"."pp_stoppage_reasons" add constraint "pp_stoppage_reasons_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_stoppage_reasons" add constraint "pp_stoppage_reasons_pkey" PRIMARY KEY (id);

alter table "public"."pp_stoppages" add constraint "pp_stoppages_category_check" CHECK (category = ANY (ARRAY['Mechanical'::text, 'Electrical'::text, 'Instrumentation'::text, 'Process'::text, 'Planned'::text]));

alter table "public"."pp_stoppages" add constraint "pp_stoppages_check" CHECK (end_minute > 0 AND end_minute <= 1440 AND end_minute > start_minute);

alter table "public"."pp_stoppages" add constraint "pp_stoppages_classification_check" CHECK (stoppage_classification = ANY (ARRAY['Planned'::text, 'Unplanned'::text]));

alter table "public"."pp_stoppages" add constraint "pp_stoppages_packer_code_check" CHECK (packer_code = ANY (ARRAY['P1'::text, 'P2'::text, 'P3'::text, 'BULK'::text]));

alter table "public"."pp_stoppages" add constraint "pp_stoppages_pkey" PRIMARY KEY (id);

alter table "public"."pp_stoppages" add constraint "pp_stoppages_reason_id_fkey" FOREIGN KEY (reason_id) REFERENCES pp_stoppage_reasons(id) ON DELETE SET NULL;

alter table "public"."pp_stoppages" add constraint "pp_stoppages_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES pp_shifts(id) ON DELETE CASCADE;

alter table "public"."pp_stoppages" add constraint "pp_stoppages_start_minute_check" CHECK (start_minute >= 0 AND start_minute < 1440);

alter table "public"."pp_truck_loading" add constraint "pp_truck_loading_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table "public"."pp_truck_loading" add constraint "pp_truck_loading_pkey" PRIMARY KEY (id);

alter table "public"."pp_truck_loading" add constraint "pp_truck_loading_product_code_check" CHECK (product_code = ANY (ARRAY['PPC'::text, 'OPC'::text]));

alter table "public"."pp_truck_loading" add constraint "pp_truck_loading_quantity_mt_check" CHECK (quantity_mt > 0::numeric);

alter table "public"."pp_truck_loading" add constraint "pp_truck_loading_shift_code_check" CHECK (shift_code = ANY (ARRAY['A'::text, 'B'::text, 'C'::text]));

alter table "public"."profiles" add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table "public"."profiles" add constraint "profiles_pkey" PRIMARY KEY (id);

alter table "public"."profiles" add constraint "profiles_role_check" CHECK (role = ANY (ARRAY['admin'::text, 'dispatch_uploader'::text, 'weighbridge_uploader'::text, 'uploader'::text, 'viewer'::text]));

alter table "public"."report_summaries" add constraint "report_summaries_loading_truck_count_check" CHECK (loading_truck_count >= 0);

alter table "public"."report_summaries" add constraint "report_summaries_pkey" PRIMARY KEY (id);

alter table "public"."report_summaries" add constraint "report_summaries_upload_id_fkey" FOREIGN KEY (upload_id) REFERENCES report_uploads(id) ON DELETE CASCADE;

alter table "public"."report_summaries" add constraint "report_summaries_upload_id_product_code_key" UNIQUE (upload_id, product_code);

alter table "public"."report_uploads" add constraint "report_uploads_pkey" PRIMARY KEY (id);

alter table "public"."report_uploads" add constraint "report_uploads_source_row_count_check" CHECK (source_row_count >= 0);

alter table "public"."report_uploads" add constraint "report_uploads_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);

alter table "public"."report_uploads" add constraint "report_uploads_year_type_check" CHECK (year_type = ANY (ARRAY['financial'::text, 'calendar'::text]));



alter sequence "public"."report_summaries_id_seq" owned by "public"."report_summaries"."id";

alter sequence "private"."weighbridge_upload_log_id_seq" owned by "private"."weighbridge_upload_log"."id";

alter sequence "public"."app_report_activity_id_seq" owned by "public"."app_report_activity"."id";



CREATE INDEX app_flash_messages_active_idx ON private.app_flash_messages USING btree (is_active, starts_at, ends_at, priority DESC);

CREATE INDEX cement_dispatch_details_line_key_updated_cover_idx ON private.cement_dispatch_details USING btree (line_key, updated_at DESC NULLS LAST) INCLUDE (transporter_name) WHERE ((line_key IS NOT NULL) AND (line_key <> ''::text));

CREATE INDEX cement_dispatch_details_line_key_updated_idx ON private.cement_dispatch_details USING btree (line_key, updated_at DESC) WHERE ((line_key IS NOT NULL) AND (line_key <> ''::text));

CREATE INDEX cement_dispatch_details_packing_bag_channel_idx ON private.cement_dispatch_details USING btree (line_key, sales_channel) WHERE ((line_key IS NOT NULL) AND (line_key <> ''::text));

CREATE INDEX clinker_dispatch_invoice_vehicle_date_idx ON private.clinker_dispatch_invoices USING btree (regexp_replace(upper(COALESCE(vehicle_no, ''::text)), '[^A-Z0-9]'::text, ''::text, 'g'::text), dispatch_date);

CREATE INDEX packing_plant_qty_recon_audit_batch_date_idx ON private.packing_plant_quantity_reconciliation_audit USING btree (batch_id, business_date);

CREATE INDEX report_import_lines_created ON private.report_import_lines USING btree (created_at);

CREATE INDEX report_saved_lines_date_kind ON private.report_saved_lines USING btree (report_date, kind);

CREATE INDEX report_saved_lines_packing_bag_date_product_idx ON private.report_saved_lines USING btree (report_date, product_code) WHERE (kind = 'invoiced'::text);

CREATE UNIQUE INDEX report_saved_lines_source_ref_uidx ON private.report_saved_lines USING btree (kind, report_date, product_code, source_ref) WHERE ((source_ref IS NOT NULL) AND (source_ref <> ''::text));

CREATE INDEX report_saved_lines_vehicle_date_invoiced_idx ON private.report_saved_lines USING btree (regexp_replace(upper(COALESCE(truck, ''::text)), '[^A-Z0-9]'::text, ''::text, 'g'::text), report_date) WHERE (kind = 'invoiced'::text);

CREATE INDEX viewer_report_permissions_updated_by_idx ON private.viewer_report_permissions USING btree (updated_by);

CREATE INDEX weighbridge_completed_dc_date_idx ON private.weighbridge_completed USING btree (dc_date);

CREATE INDEX weighbridge_completed_material_date_idx ON private.weighbridge_completed USING btree (material, second_date);

CREATE INDEX weighbridge_completed_second_date_idx ON private.weighbridge_completed USING btree (second_date);

CREATE INDEX weighbridge_completed_vehicle_idx ON private.weighbridge_completed USING btree (vehicle_no);

CREATE INDEX weighbridge_outside_gate_dc_date_idx ON private.weighbridge_outside_gate USING btree (dc_date);

CREATE INDEX weighbridge_outside_gate_rf_idx ON private.weighbridge_outside_gate USING btree (rf_code);

CREATE INDEX weighbridge_outside_gate_vehicle_idx ON private.weighbridge_outside_gate USING btree (vehicle_no);

CREATE INDEX weighbridge_under_loading_dc_date_idx ON private.weighbridge_under_loading USING btree (dc_date);

CREATE INDEX weighbridge_under_loading_rf_idx ON private.weighbridge_under_loading USING btree (rf_code);

CREATE INDEX weighbridge_under_loading_vehicle_idx ON private.weighbridge_under_loading USING btree (vehicle_no);

CREATE INDEX app_report_activity_opened_idx ON public.app_report_activity USING btree (opened_at DESC);

CREATE INDEX app_report_activity_report_opened_idx ON public.app_report_activity USING btree (report_key, opened_at DESC);

CREATE INDEX app_report_activity_session_idx ON public.app_report_activity USING btree (session_id);

CREATE INDEX app_report_activity_user_opened_idx ON public.app_report_activity USING btree (user_id, opened_at DESC);

CREATE INDEX app_user_sessions_active_last_seen_idx ON public.app_user_sessions USING btree (is_active, last_seen_at DESC);

CREATE INDEX app_user_sessions_user_last_seen_idx ON public.app_user_sessions USING btree (user_id, last_seen_at DESC);

CREATE INDEX packing_bag_opening_balances_created_by_idx ON public.packing_bag_opening_balances USING btree (created_by);

CREATE INDEX packing_bag_receipts_created_by_idx ON public.packing_bag_receipts USING btree (created_by);

CREATE INDEX packing_bag_receipts_date_type_idx ON public.packing_bag_receipts USING btree (receipt_date, bag_type_id);

CREATE UNIQUE INDEX packing_bag_receipts_source_ref_uidx ON public.packing_bag_receipts USING btree (bag_type_id, receipt_date, source_ref) WHERE (source_ref IS NOT NULL);

CREATE UNIQUE INDEX packing_bag_types_item_code_uidx ON public.packing_bag_types USING btree (item_code) WHERE (item_code IS NOT NULL);

CREATE INDEX packing_plant_hist_stop_reason_date_asset_idx ON public.packing_plant_historical_stoppage_reason_daily USING btree (business_date, asset_name);

CREATE INDEX packing_plant_hist_stop_summary_date_asset_idx ON public.packing_plant_historical_stoppage_summary_daily USING btree (business_date, asset_name);

CREATE INDEX pp_attendance_date_idx ON public.pp_attendance USING btree (business_date DESC, shift_code, employee_id);

CREATE INDEX pp_auto_packer_cleaning_adjustments_shift_idx ON public.pp_auto_packer_cleaning_adjustments USING btree (auto_shift_date, auto_shift_code, packer_code);

CREATE INDEX pp_bag_counting_sessions_business_date_idx ON public.pp_bag_counting_sessions USING btree (business_date, shift_code, packer_code);

CREATE INDEX pp_bag_counting_sessions_vehicle_idx ON public.pp_bag_counting_sessions USING btree (vehicle_number, source_report_date);

CREATE UNIQUE INDEX pp_daily_stoppage_reasons_auto_shift_unique ON public.pp_daily_stoppage_reasons USING btree (auto_shift_date, auto_shift_code, asset_name) WHERE (auto_generated = true);

CREATE INDEX pp_daily_stoppage_reasons_date_asset_idx ON public.pp_daily_stoppage_reasons USING btree (business_date, asset_name);

CREATE INDEX pp_overtime_entries_date_employee_idx ON public.pp_overtime_entries USING btree (business_date, employee_id);

CREATE INDEX pp_packslip_timestamps_packslip_idx ON public.pp_packslip_timestamps USING btree (packslip_no);

CREATE INDEX pp_packslip_timestamps_vehicle_created_idx ON public.pp_packslip_timestamps USING btree (upper(regexp_replace(COALESCE(vehicle_no, ''::text), '[^A-Z0-9]'::text, ''::text, 'g'::text)), created_date);

CREATE INDEX pp_production_shift_idx ON public.pp_production USING btree (shift_id);

CREATE UNIQUE INDEX pp_production_shift_packer_product_period_key ON public.pp_production USING btree (shift_id, packer_code, product_code, period_code);

CREATE INDEX pp_intervals_shift_packer_idx ON public.pp_running_intervals USING btree (shift_id, packer_code, start_minute);

CREATE INDEX pp_shifts_business_date_idx ON public.pp_shifts USING btree (business_date DESC);

CREATE INDEX pp_stoppages_shift_packer_idx ON public.pp_stoppages USING btree (shift_id, packer_code, start_minute);

CREATE INDEX pp_truck_loading_date_idx ON public.pp_truck_loading USING btree (business_date DESC, shift_code);

CREATE INDEX report_summaries_upload_idx ON public.report_summaries USING btree (upload_id, product_code);

CREATE INDEX report_uploads_date_idx ON public.report_uploads USING btree (report_date DESC, uploaded_at DESC);

CREATE UNIQUE INDEX report_uploads_date_year_unique ON public.report_uploads USING btree (report_date, year_type);



alter table "private"."clinker_dispatch_invoices" enable row level security;

alter table "private"."clinker_dispatch_source_files" enable row level security;

alter table "private"."packing_plant_quantity_reconciliation_audit" enable row level security;

alter table "private"."viewer_app_permissions" enable row level security;

alter table "private"."viewer_device_sessions" enable row level security;

alter table "private"."viewer_report_permissions" enable row level security;

alter table "private"."weighbridge_completed" enable row level security;

alter table "private"."weighbridge_outside_gate" enable row level security;

alter table "private"."weighbridge_under_loading" enable row level security;

alter table "private"."weighbridge_upload_log" enable row level security;

alter table "public"."app_login_security" enable row level security;

alter table "public"."app_report_activity" enable row level security;

alter table "public"."app_user_sessions" enable row level security;

alter table "public"."packing_bag_opening_balances" enable row level security;

alter table "public"."packing_bag_receipts" enable row level security;

alter table "public"."packing_bag_types" enable row level security;

alter table "public"."packing_bag_usage_uploads" enable row level security;

alter table "public"."packing_plant_grade_performance_daily" enable row level security;

alter table "public"."packing_plant_historical_stoppage_reason_daily" enable row level security;

alter table "public"."packing_plant_historical_stoppage_summary_daily" enable row level security;

alter table "public"."pp_attendance" enable row level security;

alter table "public"."pp_auto_packer_cleaning_adjustments" enable row level security;

alter table "public"."pp_bag_counting_sessions" enable row level security;

alter table "public"."pp_daily_stoppage_reasons" enable row level security;

alter table "public"."pp_employees" enable row level security;

alter table "public"."pp_holidays" enable row level security;

alter table "public"."pp_overtime_entries" enable row level security;

alter table "public"."pp_packslip_timestamps" enable row level security;

alter table "public"."pp_production" enable row level security;

alter table "public"."pp_running_intervals" enable row level security;

alter table "public"."pp_shift_staff" enable row level security;

alter table "public"."pp_shifts" enable row level security;

alter table "public"."pp_stoppage_reasons" enable row level security;

alter table "public"."pp_stoppages" enable row level security;

alter table "public"."pp_truck_loading" enable row level security;

alter table "public"."profiles" enable row level security;

alter table "public"."report_summaries" enable row level security;

alter table "public"."report_uploads" enable row level security;



create policy "Active users read packing bag opening balances" on "public"."packing_bag_opening_balances" as permissive for select to "authenticated" using (( SELECT private.is_active_user() AS is_active_user));

create policy "Active users read packing bag receipts" on "public"."packing_bag_receipts" as permissive for select to "authenticated" using (( SELECT private.is_active_user() AS is_active_user));

create policy "Active users read packing bag types" on "public"."packing_bag_types" as permissive for select to "authenticated" using (( SELECT private.is_active_user() AS is_active_user));

create policy "Admins manage packing bag usage uploads" on "public"."packing_bag_usage_uploads" as permissive for all to "authenticated" using (private.is_admin()) with check (private.is_admin());

create policy "Admins manage historical packing performance" on "public"."packing_plant_grade_performance_daily" as permissive for all to "authenticated" using (private.is_admin()) with check (private.is_admin());

create policy "Active users read historical stoppage reasons" on "public"."packing_plant_historical_stoppage_reason_daily" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Admins manage historical stoppage reasons" on "public"."packing_plant_historical_stoppage_reason_daily" as permissive for all to "authenticated" using (private.is_admin()) with check (private.is_admin());

create policy "Admins manage historical stoppage summaries" on "public"."packing_plant_historical_stoppage_summary_daily" as permissive for all to "authenticated" using (private.is_admin()) with check (private.is_admin());

create policy "Active users read pp attendance" on "public"."pp_attendance" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Admins and uploaders submit attendance" on "public"."pp_attendance" as permissive for insert to "authenticated" with check ((private.is_active_user() AND (created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Only admins delete attendance" on "public"."pp_attendance" as permissive for delete to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'admin'::text))))));

create policy "Only admins update attendance" on "public"."pp_attendance" as permissive for update to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'admin'::text)))))) with check ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'admin'::text))))));

create policy "Active users read pp bag counting sessions" on "public"."pp_bag_counting_sessions" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Operators manage pp bag counting sessions" on "public"."pp_bag_counting_sessions" as permissive for all to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))))) with check ((private.is_active_user() AND (imported_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read daily stoppage reasons" on "public"."pp_daily_stoppage_reasons" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Administrators delete daily stoppage reasons" on "public"."pp_daily_stoppage_reasons" as permissive for delete to "authenticated" using (( SELECT private.is_admin() AS is_admin));

create policy "Administrators update daily stoppage reasons" on "public"."pp_daily_stoppage_reasons" as permissive for update to "authenticated" using (( SELECT private.is_admin() AS is_admin)) with check (( SELECT private.is_admin() AS is_admin));

create policy "Operators add daily stoppage reasons" on "public"."pp_daily_stoppage_reasons" as permissive for insert to "authenticated" with check ((private.is_active_user() AND (created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read pp employees" on "public"."pp_employees" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Admins manage pp employees" on "public"."pp_employees" as permissive for all to "authenticated" using ((private.is_active_user() AND private.is_admin())) with check ((private.is_active_user() AND private.is_admin() AND (created_by = auth.uid())));

create policy "Active users read pp holidays" on "public"."pp_holidays" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Admins manage pp holidays" on "public"."pp_holidays" as permissive for all to "authenticated" using ((private.is_active_user() AND private.is_admin())) with check ((private.is_active_user() AND private.is_admin() AND (created_by = auth.uid())));

create policy "Active users read pp overtime entries" on "public"."pp_overtime_entries" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Admins and uploaders insert pp overtime entries" on "public"."pp_overtime_entries" as permissive for insert to "authenticated" with check ((private.is_active_user() AND (created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Only admins delete pp overtime entries" on "public"."pp_overtime_entries" as permissive for delete to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'admin'::text))))));

create policy "Only admins update pp overtime entries" on "public"."pp_overtime_entries" as permissive for update to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'admin'::text)))))) with check ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'admin'::text))))));

create policy "pp_packslip_timestamps_read" on "public"."pp_packslip_timestamps" as permissive for select to "authenticated" using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_active = true) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text, 'viewer'::text]))))));

create policy "pp_packslip_timestamps_update" on "public"."pp_packslip_timestamps" as permissive for update to "authenticated" using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_active = true) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))) with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_active = true) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))));

create policy "pp_packslip_timestamps_write" on "public"."pp_packslip_timestamps" as permissive for insert to "authenticated" with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_active = true) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))));

create policy "Active users read pp production" on "public"."pp_production" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Operators manage pp production" on "public"."pp_production" as permissive for all to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))))) with check ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read pp intervals" on "public"."pp_running_intervals" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Operators manage pp intervals" on "public"."pp_running_intervals" as permissive for all to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))))) with check ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read pp shift staff" on "public"."pp_shift_staff" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Operators manage pp shift staff" on "public"."pp_shift_staff" as permissive for all to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))))) with check ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read pp shifts" on "public"."pp_shifts" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Operators manage pp shifts" on "public"."pp_shifts" as permissive for all to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))))) with check ((private.is_active_user() AND (created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read pp reasons" on "public"."pp_stoppage_reasons" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Admins manage pp reasons" on "public"."pp_stoppage_reasons" as permissive for all to "authenticated" using ((private.is_active_user() AND private.is_admin())) with check ((private.is_active_user() AND private.is_admin() AND (created_by = auth.uid())));

create policy "Active users read pp stoppages" on "public"."pp_stoppages" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Administrators delete pp stoppages" on "public"."pp_stoppages" as permissive for delete to "authenticated" using (private.is_admin());

create policy "Administrators update pp stoppages" on "public"."pp_stoppages" as permissive for update to "authenticated" using (private.is_admin()) with check (private.is_admin());

create policy "Operators insert pp stoppages" on "public"."pp_stoppages" as permissive for insert to "authenticated" with check ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Active users read pp truck loading" on "public"."pp_truck_loading" as permissive for select to "authenticated" using (private.is_active_user());

create policy "Operators manage pp truck loading" on "public"."pp_truck_loading" as permissive for all to "authenticated" using ((private.is_active_user() AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text]))))))) with check ((private.is_active_user() AND (created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = ANY (ARRAY['admin'::text, 'uploader'::text])))))));

create policy "Admins manage profiles" on "public"."profiles" as permissive for update to "authenticated" using (( SELECT private.is_admin() AS is_admin)) with check (( SELECT private.is_admin() AS is_admin));

create policy "Profiles visible to self or admin" on "public"."profiles" as permissive for select to "authenticated" using (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin)));

create policy "Active users read summaries within assigned date range" on "public"."report_summaries" as permissive for select to public using ((private.is_active_user() AND (private.is_admin() OR (EXISTS ( SELECT 1
   FROM (report_uploads u
     CROSS JOIN LATERAL private.viewer_date_bounds() b(min_date, max_date))
  WHERE ((u.id = report_summaries.upload_id) AND ((b.min_date IS NULL) OR (u.report_date >= b.min_date)) AND ((b.max_date IS NULL) OR (u.report_date <= b.max_date))))))));

create policy "Admins insert summaries" on "public"."report_summaries" as permissive for insert to "authenticated" with check ((( SELECT private.is_admin() AS is_admin) AND (EXISTS ( SELECT 1
   FROM report_uploads u
  WHERE ((u.id = report_summaries.upload_id) AND (u.uploaded_by = ( SELECT auth.uid() AS uid)))))));

create policy "Active users read uploads within assigned date range" on "public"."report_uploads" as permissive for select to public using ((private.is_active_user() AND (private.is_admin() OR (EXISTS ( SELECT 1
   FROM private.viewer_date_bounds() b(min_date, max_date)
  WHERE (((b.min_date IS NULL) OR (report_uploads.report_date >= b.min_date)) AND ((b.max_date IS NULL) OR (report_uploads.report_date <= b.max_date))))))));

create policy "Admins delete uploads" on "public"."report_uploads" as permissive for delete to "authenticated" using (( SELECT private.is_admin() AS is_admin));

create policy "Admins insert uploads" on "public"."report_uploads" as permissive for insert to "authenticated" with check ((( SELECT private.is_admin() AS is_admin) AND (uploaded_by = ( SELECT auth.uid() AS uid))));



CREATE OR REPLACE FUNCTION private.is_active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active
  );
$function$;

CREATE OR REPLACE FUNCTION private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active and role = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_report_upload(p_report_date date, p_year_type text, p_source_file_name text, p_source_row_count integer, p_source_checksum text, p_summaries jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare upload_id uuid;
begin
  perform public.save_report_history(
    p_year_type,p_source_file_name,p_source_row_count,p_source_checksum,
    jsonb_build_array(jsonb_build_object('report_date',p_report_date,'summaries',p_summaries))
  );
  select id into upload_id from public.report_uploads
  where report_date=p_report_date and year_type=p_year_type;
  return upload_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_report_history(p_year_type text, p_source_file_name text, p_source_row_count integer, p_source_checksum text, p_reports jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare item jsonb; report_day date; report_summaries jsonb; upload_id uuid;
  saved_count integer:=0; used_dates date[]:=array[]::date[];
begin
  if not private.can_upload() then raise exception 'Administrator access required'; end if;
  if p_year_type not in ('financial','calendar') then raise exception 'Invalid year type'; end if;
  if p_source_file_name is null or trim(p_source_file_name)='' or p_source_row_count<0 then raise exception 'Invalid source metadata'; end if;
  if jsonb_typeof(p_reports)<>'array' or jsonb_array_length(p_reports)=0 or jsonb_array_length(p_reports)>366 then
    raise exception 'Reports must contain between 1 and 366 dates'; end if;
  for item in select value from jsonb_array_elements(p_reports) loop
    report_day:=(item->>'report_date')::date; report_summaries:=item->'summaries';
    if not private.is_admin() and (report_day<(now() at time zone 'Asia/Kolkata')::date-3
      or report_day>(now() at time zone 'Asia/Kolkata')::date) then
      raise exception 'Uploader report dates must be between % and % (India time)',
        (now() at time zone 'Asia/Kolkata')::date-3,(now() at time zone 'Asia/Kolkata')::date; end if;
    if report_day is null or report_day=any(used_dates) or jsonb_typeof(report_summaries)<>'array'
      or jsonb_array_length(report_summaries)=0 then raise exception 'Invalid or repeated report date'; end if;
    used_dates:=array_append(used_dates,report_day);
    perform pg_advisory_xact_lock(hashtext('sales_dispatch_reports'),hashtext(report_day::text||p_year_type));
    delete from public.report_uploads where report_date=report_day and year_type=p_year_type;
    insert into public.report_uploads(report_date,year_type,source_file_name,source_row_count,source_checksum)
    values(report_day,p_year_type,p_source_file_name,p_source_row_count,p_source_checksum) returning id into upload_id;
    insert into public.report_summaries
      (upload_id,product_code,product_name,on_date_qty,mtd_qty,ytd_qty,under_loading_qty,loading_truck_count,carrier_codes)
    select upload_id,trim(s.product_code),nullif(trim(s.product_name),''),
      coalesce(s.on_date_qty,0),coalesce(s.mtd_qty,0),coalesce(s.ytd_qty,0),
      coalesce(s.under_loading_qty,0),coalesce(s.loading_truck_count,0),coalesce(s.carrier_codes,'')
    from jsonb_to_recordset(report_summaries) as s(
      product_code text,product_name text,on_date_qty numeric,mtd_qty numeric,ytd_qty numeric,
      under_loading_qty numeric,loading_truck_count integer,carrier_codes text)
    where nullif(trim(s.product_code),'') is not null;
    saved_count:=saved_count+1;
  end loop;
  return saved_count;
end
$function$;

CREATE OR REPLACE FUNCTION public.stage_report_lines(p_import_id uuid, p_lines jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare n integer;
begin
 if not private.can_upload() then raise exception 'Administrator access required'; end if;
 if p_import_id is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 500 then raise exception 'Upload a batch of 1 to 500 lines'; end if;
 if not private.is_admin() and exists(select 1 from jsonb_to_recordset(p_lines) as x(report_date date) where x.report_date<(now() at time zone 'Asia/Kolkata')::date-3 or x.report_date>(now() at time zone 'Asia/Kolkata')::date) then
  raise exception 'Uploader dates must be between % and % (India time)',(now() at time zone 'Asia/Kolkata')::date-3,(now() at time zone 'Asia/Kolkata')::date;
 end if;
 if exists(select 1 from private.report_import_lines where import_id=p_import_id and owner_id<>auth.uid()) then raise exception 'Import belongs to another account'; end if;
 if exists(select 1 from jsonb_to_recordset(p_lines) as x(line_key text,report_date date,product_code text,kind text,qty numeric,truck_count integer)
   where length(coalesce(x.line_key,'')) not between 1 and 300 or x.report_date is null or length(coalesce(x.product_code,'')) not between 1 and 100 or x.kind not in ('invoiced','allocated') or x.kind is null or x.qty is null or x.truck_count is null)
 then raise exception 'Invalid report line'; end if;
 insert into private.report_import_lines(import_id,owner_id,line_key,source_ref,report_date,product_code,product_name,kind,qty,truck,truck_count,carrier_code,state_name,district_name,order_no,customer_name)
 select p_import_id,auth.uid(),x.line_key,nullif(trim(coalesce(x.source_ref,'')),''),x.report_date,trim(x.product_code),left(coalesce(x.product_name,x.product_code),200),x.kind,x.qty,left(coalesce(x.truck,''),100),x.truck_count,left(trim(coalesce(x.carrier_code,'')),100),left(trim(coalesce(x.state_name,'')),200),left(trim(coalesce(x.district_name,'')),200),left(trim(coalesce(x.order_no,'')),200),left(trim(coalesce(x.customer_name,'')),300)
 from jsonb_to_recordset(p_lines) as x(line_key text,source_ref text,report_date date,product_code text,product_name text,kind text,qty numeric,truck text,truck_count integer,carrier_code text,state_name text,district_name text,order_no text,customer_name text)
 on conflict(import_id,line_key) do nothing;
 get diagnostics n=row_count;return n;
end $function$;

CREATE OR REPLACE FUNCTION public.commit_report_lines(p_import_id uuid, p_expected_count integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare staged integer; affected integer:=0; part_count integer; replaced integer:=0;
begin
 if not private.can_upload() then raise exception 'Administrator or dispatch uploader access required'; end if;
 perform pg_advisory_xact_lock(hashtext('sales_dispatch_line_import'));
 select count(*) into staged from private.report_import_lines where import_id=p_import_id and owner_id=auth.uid();
 if staged=0 or staged<>p_expected_count then raise exception 'Incomplete import: % of % lines staged',staged,p_expected_count; end if;
 if not private.is_admin() and exists(
   select 1 from private.report_import_lines
   where import_id=p_import_id and owner_id=auth.uid()
   and (report_date<(now() at time zone 'Asia/Kolkata')::date-3 or report_date>(now() at time zone 'Asia/Kolkata')::date)
 ) then
   raise exception 'Uploader dates must be between % and % (India time)',
     (now() at time zone 'Asia/Kolkata')::date-3,(now() at time zone 'Asia/Kolkata')::date;
 end if;
 if exists(select 1 from private.report_import_lines where import_id=p_import_id and owner_id=auth.uid() and kind='allocated') then
   delete from private.report_saved_lines s
   where s.kind='allocated'
     and s.report_date in (
       select distinct i.report_date from private.report_import_lines i
       where i.import_id=p_import_id and i.owner_id=auth.uid() and i.kind='allocated'
     );
   get diagnostics replaced=row_count;
 end if;
 update private.report_saved_lines s set
   source_ref=coalesce(s.source_ref,i.source_ref), product_name=i.product_name, qty=i.qty,
   truck=i.truck, truck_count=i.truck_count, carrier_code=i.carrier_code,
   state_name=i.state_name, district_name=i.district_name, order_no=i.order_no, customer_name=i.customer_name
 from private.report_import_lines i
 where i.import_id=p_import_id and i.owner_id=auth.uid() and i.source_ref is not null
   and s.line_key=i.line_key
   and (s.source_ref is not null or not exists(
     select 1 from private.report_saved_lines other
     where other.line_key<>s.line_key and other.kind=i.kind and other.report_date=i.report_date
       and other.product_code=i.product_code and other.source_ref=i.source_ref
   ));
 get diagnostics part_count=row_count; affected:=affected+part_count;
 insert into private.report_saved_lines(
   line_key,source_ref,report_date,product_code,product_name,kind,qty,truck,truck_count,
   carrier_code,state_name,district_name,order_no,customer_name
 )
 select i.line_key,i.source_ref,i.report_date,i.product_code,i.product_name,i.kind,i.qty,
   i.truck,i.truck_count,i.carrier_code,i.state_name,i.district_name,i.order_no,i.customer_name
 from private.report_import_lines i
 where i.import_id=p_import_id and i.owner_id=auth.uid() and i.source_ref is not null
   and not exists(select 1 from private.report_saved_lines s where s.line_key=i.line_key)
 on conflict(kind,report_date,product_code,source_ref) where source_ref is not null and source_ref<>''
 do update set product_name=excluded.product_name,qty=excluded.qty,truck=excluded.truck,
   truck_count=excluded.truck_count,carrier_code=excluded.carrier_code,state_name=excluded.state_name,
   district_name=excluded.district_name,order_no=excluded.order_no,customer_name=excluded.customer_name;
 get diagnostics part_count=row_count; affected:=affected+part_count;
 insert into private.report_saved_lines(
   line_key,source_ref,report_date,product_code,product_name,kind,qty,truck,truck_count,
   carrier_code,state_name,district_name,order_no,customer_name
 )
 select i.line_key,i.source_ref,i.report_date,i.product_code,i.product_name,i.kind,i.qty,
   i.truck,i.truck_count,i.carrier_code,i.state_name,i.district_name,i.order_no,i.customer_name
 from private.report_import_lines i
 where i.import_id=p_import_id and i.owner_id=auth.uid() and i.source_ref is null
 on conflict(line_key) do nothing;
 get diagnostics part_count=row_count; affected:=affected+part_count;
 delete from private.report_import_lines where import_id=p_import_id and owner_id=auth.uid();
 delete from private.report_import_lines where created_at<now()-interval '7 days';
 return jsonb_build_object('staged',staged,'added',affected,'duplicates',greatest(staged-affected,0),'allocated_replaced',replaced);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_report_daily_totals()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb;
begin
  if not private.can_upload() then raise exception 'Administrator access required'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.report_date,x.product_code),'[]'::jsonb) into result
  from (
    select s.report_date,s.product_code,max(s.product_name) product_name,
      sum(s.qty) filter(where s.kind='invoiced') dispatch_qty,
      sum(s.qty) filter(where s.kind='allocated') loading_qty,
      count(distinct nullif(s.truck,'')) filter(where s.kind='allocated')::integer
        + coalesce(sum(s.truck_count) filter(where s.kind='allocated'),0)::integer loading_truck_count,
      coalesce(string_agg(distinct nullif(trim(s.carrier_code),''),', ' order by nullif(trim(s.carrier_code),''))
        filter(where s.kind='allocated'),'') carrier_codes
    from private.report_saved_lines s
    left join private.cement_dispatch_details d on d.line_key=s.line_key
    where s.kind='allocated' or not exists(
      select 1 from private.cancelled_dispatch_invoices c
      where c.invoice_no=upper(coalesce(nullif(trim(s.source_ref),''),d.invoice_no))
    )
    group by s.report_date,s.product_code
  ) x;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION private.can_upload()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and is_active
      and role in ('admin','dispatch_uploader','uploader')
  );
$function$;

CREATE OR REPLACE FUNCTION public.save_cement_dispatch_details(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare saved integer;
begin
  if not exists (
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active and role in ('admin','dispatch_uploader','uploader')
  ) then raise exception 'Uploader or administrator access required'; end if;

  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload a batch of 1 to 500 cement invoice details';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(invoice_no text,qty numeric)
    where length(coalesce(trim(r.invoice_no),'')) not between 1 and 100 or r.qty is null or r.qty<0
  ) then raise exception 'Invalid cement invoice details'; end if;

  insert into private.cement_dispatch_details
    (invoice_no,dispatch_date,customer_name,warehouse,product_code,sales_channel,oa_no,packslip_no,
     vehicle_no,state_name,district_name,transporter_code,transporter_name,qty,invoice_amount,
     taxable_value,igst,cgst,sgst,total_tax,total_value,line_key,updated_by)
  select upper(trim(r.invoice_no)),r.dispatch_date,
    left(coalesce(nullif(trim(r.customer_name),''),nullif(trim(r.warehouse),''),''),250),
    left(coalesce(r.warehouse,''),100),left(coalesce(r.product_code,''),100),
    left(coalesce(r.sales_channel,''),100),left(coalesce(r.oa_no,''),100),
    left(coalesce(r.packslip_no,''),100),left(coalesce(r.vehicle_no,''),100),
    left(coalesce(r.state_name,''),100),left(coalesce(r.district_name,''),100),
    left(coalesce(r.transporter_code,''),100),left(coalesce(r.transporter_name,''),200),
    r.qty,coalesce(r.total_value,r.invoice_amount),r.taxable_value,r.igst,r.cgst,r.sgst,r.total_tax,
    coalesce(r.total_value,r.invoice_amount),left(coalesce(r.line_key,''),300),auth.uid()
  from jsonb_to_recordset(p_rows) as r(
    invoice_no text,dispatch_date date,customer_name text,warehouse text,product_code text,
    sales_channel text,oa_no text,packslip_no text,vehicle_no text,state_name text,district_name text,
    transporter_code text,transporter_name text,qty numeric,invoice_amount numeric,taxable_value numeric,
    igst numeric,cgst numeric,sgst numeric,total_tax numeric,total_value numeric,line_key text
  )
  on conflict(invoice_no) do update set
    dispatch_date=excluded.dispatch_date,
    customer_name=coalesce(nullif(excluded.customer_name,''),nullif(excluded.warehouse,''),private.cement_dispatch_details.customer_name),
    warehouse=case when excluded.warehouse<>'' then excluded.warehouse else private.cement_dispatch_details.warehouse end,
    product_code=case when excluded.product_code<>'' then excluded.product_code else private.cement_dispatch_details.product_code end,
    sales_channel=case when excluded.sales_channel<>'' then excluded.sales_channel else private.cement_dispatch_details.sales_channel end,
    oa_no=case when excluded.oa_no<>'' then excluded.oa_no else private.cement_dispatch_details.oa_no end,
    packslip_no=case when excluded.packslip_no<>'' then excluded.packslip_no else private.cement_dispatch_details.packslip_no end,
    vehicle_no=case when excluded.vehicle_no<>'' then excluded.vehicle_no else private.cement_dispatch_details.vehicle_no end,
    state_name=case when excluded.state_name<>'' then excluded.state_name else private.cement_dispatch_details.state_name end,
    district_name=case when excluded.district_name<>'' then excluded.district_name else private.cement_dispatch_details.district_name end,
    transporter_code=case when excluded.transporter_code<>'' then excluded.transporter_code else private.cement_dispatch_details.transporter_code end,
    transporter_name=case when excluded.transporter_name<>'' then excluded.transporter_name else private.cement_dispatch_details.transporter_name end,
    qty=excluded.qty,invoice_amount=excluded.invoice_amount,
    taxable_value=coalesce(excluded.taxable_value,private.cement_dispatch_details.taxable_value),
    igst=coalesce(excluded.igst,private.cement_dispatch_details.igst),
    cgst=coalesce(excluded.cgst,private.cement_dispatch_details.cgst),
    sgst=coalesce(excluded.sgst,private.cement_dispatch_details.sgst),
    total_tax=coalesce(excluded.total_tax,private.cement_dispatch_details.total_tax),
    total_value=coalesce(excluded.total_value,private.cement_dispatch_details.total_value),
    line_key=case when excluded.line_key<>'' then excluded.line_key else private.cement_dispatch_details.line_key end,
    updated_at=now(),updated_by=auth.uid();

  get diagnostics saved=row_count;
  return saved;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_state_district_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare fy_start date; month_start date; result jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
  if p_date is null then raise exception 'Select a report date'; end if;
  if not exists (
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active and role in ('viewer','admin')
  ) then raise exception 'Viewer or administrator access required'; end if;

  fy_start=make_date(extract(year from p_date)::integer-case when extract(month from p_date)<4 then 1 else 0 end,4,1);
  month_start=date_trunc('month',p_date)::date;

  select jsonb_build_object(
    'report_date',p_date,
    'regions',coalesce((
      select jsonb_agg(to_jsonb(x) order by x.state_name,x.district_name)
      from (
        select
          coalesce(nullif(upper(btrim(dl.state_name)),''),nullif(upper(btrim(di.state_name)),''),nullif(upper(btrim(s.state_name)),''),'UNMAPPED STATE') state_name,
          coalesce(nullif(upper(btrim(dl.district_name)),''),nullif(upper(btrim(di.district_name)),''),nullif(upper(btrim(s.district_name)),''),'UNMAPPED DISTRICT') district_name,
          coalesce(sum(s.qty) filter(where s.report_date=p_date),0) on_date_qty,
          coalesce(sum(s.qty) filter(where s.report_date>=month_start),0) mtd_qty,
          coalesce(sum(s.qty),0) ytd_qty
        from private.report_saved_lines s
        left join private.cement_dispatch_details dl on dl.line_key=s.line_key
        left join private.cement_dispatch_details di on di.invoice_no=s.source_ref and dl.invoice_no is null
        where s.kind='invoiced' and s.report_date between fy_start and p_date
          and upper(btrim(s.product_code)) not in ('CLN','CLINKER')
          and not exists (
            select 1 from private.cancelled_dispatch_invoices c
            where c.invoice_no=coalesce(nullif(upper(btrim(s.source_ref)),''),dl.invoice_no,di.invoice_no)
          )
        group by 1,2
      ) x
    ),'[]'::jsonb),
    'products',coalesce((
      select jsonb_agg(to_jsonb(x) order by x.product_code)
      from (
        select upper(btrim(s.product_code)) product_code,
          coalesce(sum(s.qty) filter(where s.report_date=p_date),0) on_date_qty,
          coalesce(sum(s.qty) filter(where s.report_date>=month_start),0) mtd_qty,
          coalesce(sum(s.qty),0) ytd_qty
        from private.report_saved_lines s
        where s.kind='invoiced' and s.report_date between fy_start and p_date
          and upper(btrim(s.product_code)) not in ('CLN','CLINKER')
          and not exists (
            select 1 from private.cancelled_dispatch_invoices c
            where c.invoice_no=upper(coalesce(btrim(s.source_ref),''))
          )
        group by upper(btrim(s.product_code))
      ) x
    ),'[]'::jsonb),
    'clinker',coalesce((
      select to_jsonb(x) from (
        select coalesce(sum(s.qty) filter(where s.report_date=p_date),0) on_date_qty,
          coalesce(sum(s.qty) filter(where s.report_date>=month_start),0) mtd_qty,
          coalesce(sum(s.qty),0) ytd_qty
        from private.report_saved_lines s
        where s.kind='invoiced' and s.report_date between fy_start and p_date
          and (upper(btrim(s.product_code))='CLN' or upper(btrim(s.product_code)) like 'CLINKER%')
          and not exists (
            select 1 from private.cancelled_dispatch_invoices c
            where c.invoice_no=upper(coalesce(btrim(s.source_ref),''))
          )
      ) x
    ),'{}'::jsonb)
  ) into result;
  return result;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_trade_non_dispatches(p_month date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_month date; v_end date; v_rows jsonb;
begin
 perform private.assert_viewer_month_access(p_month);
  if p_month is null then raise exception 'Select a month'; end if;
  if not exists (
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active and role in ('viewer','admin')
  ) then raise exception 'Viewer or administrator access required'; end if;

  v_month=date_trunc('month',p_month)::date;
  v_end=(v_month+interval '1 month')::date;

  with base as (
    select s.*
    from private.report_saved_lines s
    where s.kind='invoiced'
      and s.report_date>=v_month and s.report_date<v_end
      and upper(btrim(s.product_code)) not in ('CLN','CLINKER')
      and not exists (
        select 1 from private.cancelled_dispatch_invoices c
        where c.invoice_no=upper(coalesce(btrim(s.source_ref),''))
      )
  ),
  resolved as (
    select s.qty,
      coalesce(nullif(upper(btrim(dl.state_name)),''),nullif(upper(btrim(di.state_name)),''),nullif(upper(btrim(s.state_name)),''),'UNMAPPED STATE') state_name,
      coalesce(nullif(upper(btrim(dl.district_name)),''),nullif(upper(btrim(di.district_name)),''),nullif(upper(btrim(s.district_name)),''),'UNMAPPED DISTRICT') district_name,
      coalesce(nullif(upper(btrim(dl.sales_channel)),''),nullif(upper(btrim(di.sales_channel)),''),'UNMAPPED CHANNEL') sales_channel
    from base s
    left join private.cement_dispatch_details dl on dl.line_key=s.line_key
    left join private.cement_dispatch_details di
      on di.invoice_no=s.source_ref and dl.invoice_no is null
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.state_name,r.district_name),'[]'::jsonb)
  into v_rows
  from (
    select state_name,district_name,
      coalesce(sum(qty) filter(where sales_channel='DLR'),0) dlr,
      coalesce(sum(qty) filter(where sales_channel='DTR'),0) dtr,
      coalesce(sum(qty) filter(where sales_channel='GODOWN'),0) godown,
      coalesce(sum(qty) filter(where sales_channel='INS'),0) ins,
      coalesce(sum(qty) filter(where sales_channel='MSP'),0) msp,
      coalesce(sum(qty),0) grand_total
    from resolved
    group by state_name,district_name
  ) r;

  return jsonb_build_object('month',v_month,'regions',v_rows);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_invoice_wise_report(p_month date, p_invno text DEFAULT ''::text, p_dispatchdate text DEFAULT ''::text, p_customer text DEFAULT ''::text, p_warehouse text DEFAULT ''::text, p_itemcode text DEFAULT ''::text, p_saleschannel text DEFAULT ''::text, p_oano text DEFAULT ''::text, p_packslipno text DEFAULT ''::text, p_vehicleno text DEFAULT ''::text, p_shippingstate text DEFAULT ''::text, p_district text DEFAULT ''::text, p_transporter text DEFAULT ''::text, p_limit integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_start date;v_end date;v_limit integer;v_rows jsonb;v_count integer;
begin
 perform private.assert_viewer_month_access(p_month);
  if p_month is null then raise exception 'Select a month'; end if;
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('viewer','admin'))
    then raise exception 'Viewer or administrator access required'; end if;
  v_start=date_trunc('month',p_month)::date;v_end=(v_start+interval '1 month')::date;
  v_limit=least(greatest(coalesce(p_limit,500),1),1000);
  select count(*) into v_count from private.cement_dispatch_details d
  where d.dispatch_date>=v_start and d.dispatch_date<v_end
    and (coalesce(p_invno,'')='' or d.invoice_no ilike '%'||p_invno||'%')
    and (coalesce(p_dispatchdate,'')='' or to_char(d.dispatch_date,'DD-MM-YYYY') ilike '%'||p_dispatchdate||'%')
    and (coalesce(p_customer,'')='' or d.customer_name ilike '%'||p_customer||'%')
    and (coalesce(p_warehouse,'')='' or d.warehouse ilike '%'||p_warehouse||'%')
    and (coalesce(p_itemcode,'')='' or d.product_code ilike '%'||p_itemcode||'%')
    and (coalesce(p_saleschannel,'')='' or d.sales_channel ilike '%'||p_saleschannel||'%')
    and (coalesce(p_oano,'')='' or d.oa_no ilike '%'||p_oano||'%')
    and (coalesce(p_packslipno,'')='' or d.packslip_no ilike '%'||p_packslipno||'%')
    and (coalesce(p_vehicleno,'')='' or d.vehicle_no ilike '%'||p_vehicleno||'%')
    and (coalesce(p_shippingstate,'')='' or d.state_name ilike '%'||p_shippingstate||'%')
    and (coalesce(p_district,'')='' or d.district_name ilike '%'||p_district||'%')
    and (coalesce(p_transporter,'')='' or d.transporter_name ilike '%'||p_transporter||'%');
  select coalesce(jsonb_agg(to_jsonb(x) order by x.dispatch_date,x.invoice_no),'[]'::jsonb) into v_rows
  from (select d.invoice_no,to_char(d.dispatch_date,'DD-MM-YYYY') dispatch_date,d.customer_name,d.warehouse,
    d.product_code,d.sales_channel,d.oa_no,d.packslip_no,d.vehicle_no,d.state_name shipping_state,
    d.district_name,d.transporter_name,d.qty,d.taxable_value,d.igst,d.cgst,d.sgst,d.total_tax,
    coalesce(d.total_value,d.invoice_amount) total_value
    from private.cement_dispatch_details d
    where d.dispatch_date>=v_start and d.dispatch_date<v_end
      and (coalesce(p_invno,'')='' or d.invoice_no ilike '%'||p_invno||'%')
      and (coalesce(p_dispatchdate,'')='' or to_char(d.dispatch_date,'DD-MM-YYYY') ilike '%'||p_dispatchdate||'%')
      and (coalesce(p_customer,'')='' or d.customer_name ilike '%'||p_customer||'%')
      and (coalesce(p_warehouse,'')='' or d.warehouse ilike '%'||p_warehouse||'%')
      and (coalesce(p_itemcode,'')='' or d.product_code ilike '%'||p_itemcode||'%')
      and (coalesce(p_saleschannel,'')='' or d.sales_channel ilike '%'||p_saleschannel||'%')
      and (coalesce(p_oano,'')='' or d.oa_no ilike '%'||p_oano||'%')
      and (coalesce(p_packslipno,'')='' or d.packslip_no ilike '%'||p_packslipno||'%')
      and (coalesce(p_vehicleno,'')='' or d.vehicle_no ilike '%'||p_vehicleno||'%')
      and (coalesce(p_shippingstate,'')='' or d.state_name ilike '%'||p_shippingstate||'%')
      and (coalesce(p_district,'')='' or d.district_name ilike '%'||p_district||'%')
      and (coalesce(p_transporter,'')='' or d.transporter_name ilike '%'||p_transporter||'%')
    order by d.dispatch_date,d.invoice_no limit v_limit) x;
  return jsonb_build_object('month',v_start,'total_count',v_count,'limit',v_limit,'rows',v_rows);
end $function$;

CREATE OR REPLACE FUNCTION public.get_invoice_wise_report_v2(p_months jsonb DEFAULT '[]'::jsonb, p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date, p_invno text DEFAULT ''::text, p_dispatchdate text DEFAULT ''::text, p_customer text DEFAULT ''::text, p_warehouse text DEFAULT ''::text, p_itemcode text DEFAULT ''::text, p_saleschannel text DEFAULT ''::text, p_oano text DEFAULT ''::text, p_packslipno text DEFAULT ''::text, p_vehicleno text DEFAULT ''::text, p_shippingstate text DEFAULT ''::text, p_district text DEFAULT ''::text, p_transporter text DEFAULT ''::text, p_limit integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_limit integer;v_rows jsonb;v_count integer;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('viewer','admin'))
    then raise exception 'Viewer or administrator access required'; end if;
  if p_date_from is not null and p_date_to is not null and p_date_from>p_date_to then raise exception 'From date must be before To date'; end if;
  v_limit=least(greatest(coalesce(p_limit,500),1),1000);
  select count(*) into v_count from private.cement_dispatch_details d
  where (jsonb_array_length(coalesce(p_months,'[]'::jsonb))=0 or to_char(d.dispatch_date,'YYYY-MM') in(select jsonb_array_elements_text(p_months)))
    and (p_date_from is null or d.dispatch_date>=p_date_from) and (p_date_to is null or d.dispatch_date<=p_date_to)
    and (coalesce(p_invno,'')='' or d.invoice_no ilike '%'||p_invno||'%')
    and (coalesce(p_dispatchdate,'')='' or to_char(d.dispatch_date,'DD-MM-YYYY') ilike '%'||p_dispatchdate||'%')
    and (coalesce(p_customer,'')='' or d.customer_name ilike '%'||p_customer||'%')
    and (coalesce(p_warehouse,'')='' or d.warehouse ilike '%'||p_warehouse||'%')
    and (coalesce(p_itemcode,'')='' or d.product_code ilike '%'||p_itemcode||'%')
    and (coalesce(p_saleschannel,'')='' or d.sales_channel ilike '%'||p_saleschannel||'%')
    and (coalesce(p_oano,'')='' or d.oa_no ilike '%'||p_oano||'%')
    and (coalesce(p_packslipno,'')='' or d.packslip_no ilike '%'||p_packslipno||'%')
    and (coalesce(p_vehicleno,'')='' or d.vehicle_no ilike '%'||p_vehicleno||'%')
    and (coalesce(p_shippingstate,'')='' or d.state_name ilike '%'||p_shippingstate||'%')
    and (coalesce(p_district,'')='' or d.district_name ilike '%'||p_district||'%')
    and (coalesce(p_transporter,'')='' or d.transporter_name ilike '%'||p_transporter||'%');
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_date,x.invoice_no),'[]'::jsonb) into v_rows
  from(select d.dispatch_date sort_date,d.invoice_no,to_char(d.dispatch_date,'DD-MM-YYYY') dispatch_date,d.customer_name,d.warehouse,
    d.product_code,d.sales_channel,d.oa_no,d.packslip_no,d.vehicle_no,d.state_name shipping_state,
    d.district_name,d.transporter_name,d.qty,d.taxable_value,d.igst,d.cgst,d.sgst,d.total_tax,
    coalesce(d.total_value,d.invoice_amount) total_value
    from private.cement_dispatch_details d
    where (jsonb_array_length(coalesce(p_months,'[]'::jsonb))=0 or to_char(d.dispatch_date,'YYYY-MM') in(select jsonb_array_elements_text(p_months)))
      and (p_date_from is null or d.dispatch_date>=p_date_from) and (p_date_to is null or d.dispatch_date<=p_date_to)
      and (coalesce(p_invno,'')='' or d.invoice_no ilike '%'||p_invno||'%')
      and (coalesce(p_dispatchdate,'')='' or to_char(d.dispatch_date,'DD-MM-YYYY') ilike '%'||p_dispatchdate||'%')
      and (coalesce(p_customer,'')='' or d.customer_name ilike '%'||p_customer||'%')
      and (coalesce(p_warehouse,'')='' or d.warehouse ilike '%'||p_warehouse||'%')
      and (coalesce(p_itemcode,'')='' or d.product_code ilike '%'||p_itemcode||'%')
      and (coalesce(p_saleschannel,'')='' or d.sales_channel ilike '%'||p_saleschannel||'%')
      and (coalesce(p_oano,'')='' or d.oa_no ilike '%'||p_oano||'%')
      and (coalesce(p_packslipno,'')='' or d.packslip_no ilike '%'||p_packslipno||'%')
      and (coalesce(p_vehicleno,'')='' or d.vehicle_no ilike '%'||p_vehicleno||'%')
      and (coalesce(p_shippingstate,'')='' or d.state_name ilike '%'||p_shippingstate||'%')
      and (coalesce(p_district,'')='' or d.district_name ilike '%'||p_district||'%')
      and (coalesce(p_transporter,'')='' or d.transporter_name ilike '%'||p_transporter||'%')
    order by d.dispatch_date,d.invoice_no limit v_limit)x;
  return jsonb_build_object('total_count',v_count,'limit',v_limit,'rows',v_rows);
end $function$;

CREATE OR REPLACE FUNCTION public.get_invoice_filter_suggestions(p_field text, p_query text DEFAULT ''::text, p_months jsonb DEFAULT '[]'::jsonb, p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('viewer','admin'))
    then raise exception 'Viewer or administrator access required'; end if;
  if p_field not in ('p_invno','p_dispatchdate','p_customer','p_warehouse','p_itemcode','p_saleschannel','p_oano','p_packslipno','p_vehicleno','p_shippingstate','p_district','p_transporter')
    then raise exception 'Unsupported search field'; end if;
  select coalesce(jsonb_agg(value order by value),'[]'::jsonb) into result from(
    select distinct case p_field
      when 'p_invno' then d.invoice_no when 'p_dispatchdate' then to_char(d.dispatch_date,'DD-MM-YYYY')
      when 'p_customer' then d.customer_name when 'p_warehouse' then d.warehouse
      when 'p_itemcode' then d.product_code when 'p_saleschannel' then d.sales_channel
      when 'p_oano' then d.oa_no when 'p_packslipno' then d.packslip_no when 'p_vehicleno' then d.vehicle_no
      when 'p_shippingstate' then d.state_name when 'p_district' then d.district_name
      when 'p_transporter' then d.transporter_name end value
    from private.cement_dispatch_details d
    where (jsonb_array_length(coalesce(p_months,'[]'::jsonb))=0 or to_char(d.dispatch_date,'YYYY-MM') in(select jsonb_array_elements_text(p_months)))
      and (p_date_from is null or d.dispatch_date>=p_date_from) and (p_date_to is null or d.dispatch_date<=p_date_to)
  )s where coalesce(value,'')<>'' and value ilike '%'||coalesce(p_query,'')||'%' limit 20;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.save_weighbridge_completed(p_rows jsonb, p_source_file text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_input integer;v_inserted integer;
begin
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('admin','uploader','weighbridge_uploader'))
    then raise exception 'Administrator or uploader access required'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500
    then raise exception 'Upload a batch of 1 to 500 completed weighments'; end if;
  v_input=jsonb_array_length(p_rows);
  if exists(select 1 from jsonb_to_recordset(p_rows) r(line_key text,first_weight numeric,second_weight numeric,second_date date,net_weight numeric)
    where length(coalesce(trim(r.line_key),'')) not between 8 and 200 or r.second_date is null or coalesce(r.first_weight,0)<=0 or coalesce(r.second_weight,0)<=0 or coalesce(r.net_weight,0)<=0)
    then raise exception 'Invalid completed weighment row'; end if;
  insert into private.weighbridge_completed(
    line_key,pass_no,rf_code,vehicle_no,dc_no,dc_date,dc_qty,material,from_place,to_place,
    transporter,supplier,weigh_type,shift,first_weight,first_date,first_time,second_weight,
    second_date,second_time,net_weight,time_diff,source_file_name,uploaded_by)
  select left(trim(r.line_key),200),left(coalesce(r.pass_no,''),100),left(coalesce(r.rf_code,''),100),
    left(coalesce(r.vehicle_no,''),100),left(coalesce(r.dc_no,''),100),r.dc_date,r.dc_qty,
    left(coalesce(r.material,''),200),left(coalesce(r.from_place,''),200),left(coalesce(r.to_place,''),200),
    left(coalesce(r.transporter,''),250),left(coalesce(r.supplier,''),250),left(coalesce(r.weigh_type,''),50),
    left(coalesce(r.shift,''),20),r.first_weight,r.first_date,r.first_time,r.second_weight,r.second_date,
    r.second_time,r.net_weight,left(coalesce(r.time_diff,''),50),left(coalesce(p_source_file,''),250),(select auth.uid())
  from jsonb_to_recordset(p_rows) r(
    line_key text,pass_no text,rf_code text,vehicle_no text,dc_no text,dc_date date,dc_qty numeric,
    material text,from_place text,to_place text,transporter text,supplier text,weigh_type text,shift text,
    first_weight numeric,first_date date,first_time time,second_weight numeric,second_date date,
    second_time time,net_weight numeric,time_diff text)
  on conflict(line_key) do update set
      pass_no=excluded.pass_no,rf_code=excluded.rf_code,vehicle_no=excluded.vehicle_no,
      dc_no=excluded.dc_no,dc_date=excluded.dc_date,dc_qty=excluded.dc_qty,
      material=excluded.material,from_place=excluded.from_place,to_place=excluded.to_place,
      transporter=excluded.transporter,supplier=excluded.supplier,weigh_type=excluded.weigh_type,
      shift=excluded.shift,first_weight=excluded.first_weight,first_date=excluded.first_date,
      first_time=excluded.first_time,second_weight=excluded.second_weight,
      second_date=excluded.second_date,second_time=excluded.second_time,
      net_weight=excluded.net_weight,time_diff=excluded.time_diff,
      source_file_name=excluded.source_file_name,uploaded_by=excluded.uploaded_by,uploaded_at=now();
  get diagnostics v_inserted=row_count;
  insert into private.weighbridge_upload_log(dataset,source_file_name,source_row_count,inserted_row_count,duplicate_row_count,uploaded_by)
  values('completed',left(coalesce(p_source_file,''),250),v_input,v_inserted,v_input-v_inserted,(select auth.uid()));
  return jsonb_build_object('received',v_input,'inserted',v_inserted,'duplicates_skipped',v_input-v_inserted);
end $function$;

CREATE OR REPLACE FUNCTION public.replace_weighbridge_snapshot(p_kind text, p_rows jsonb, p_source_file text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_input integer;v_saved integer;v_removed integer:=0;
begin
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('admin','uploader','weighbridge_uploader'))
    then raise exception 'Administrator or uploader access required'; end if;
  if p_kind not in ('under_loading','outside_gate') then raise exception 'Invalid weighbridge snapshot type'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>1000
    then raise exception 'Snapshot must contain at most 1000 rows'; end if;
  v_input=jsonb_array_length(p_rows);
  if p_kind='under_loading' then
    delete from private.weighbridge_under_loading where true;
    insert into private.weighbridge_under_loading(
      line_key,report_date,pass_no,rf_code,vehicle_no,po_no,lr_no,lr_date,dc_no,dc_date,dc_qty,
      material,from_place,to_place,transporter,supplier,weigh_type,shift,first_weight,first_date,
      first_time,invoice_no,invoice_date,invoice_qty,source_file_name,uploaded_by)
    select left(trim(r.line_key),200),r.report_date,left(coalesce(r.pass_no,''),100),left(coalesce(r.rf_code,''),100),
      left(coalesce(r.vehicle_no,''),100),left(coalesce(r.po_no,''),100),left(coalesce(r.lr_no,''),100),r.lr_date,
      left(coalesce(r.dc_no,''),100),r.dc_date,r.dc_qty,left(coalesce(r.material,''),200),
      left(coalesce(r.from_place,''),200),left(coalesce(r.to_place,''),200),left(coalesce(r.transporter,''),250),
      left(coalesce(r.supplier,''),250),left(coalesce(r.weigh_type,''),50),left(coalesce(r.shift,''),20),
      r.first_weight,r.first_date,r.first_time,left(coalesce(r.invoice_no,''),100),r.invoice_date,r.invoice_qty,
      left(coalesce(p_source_file,''),250),(select auth.uid())
    from jsonb_to_recordset(p_rows) r(line_key text,report_date date,pass_no text,rf_code text,vehicle_no text,
      po_no text,lr_no text,lr_date date,dc_no text,dc_date date,dc_qty numeric,material text,from_place text,
      to_place text,transporter text,supplier text,weigh_type text,shift text,first_weight numeric,first_date date,
      first_time time,invoice_no text,invoice_date date,invoice_qty numeric)
    where length(coalesce(trim(r.line_key),'')) between 8 and 200
      and r.dc_date is not null and r.first_date is not null and coalesce(r.first_weight,0)>0
      and coalesce(r.dc_qty,0)>0 and r.dc_date is not null and length(coalesce(trim(r.vehicle_no),''))>0
    on conflict(line_key) do update set uploaded_at=now(),source_file_name=excluded.source_file_name,dc_qty=excluded.dc_qty;
    get diagnostics v_saved=row_count;
    delete from private.weighbridge_outside_gate o
    where exists(select 1 from private.weighbridge_under_loading u
      where u.vehicle_no<>'' and u.vehicle_no=o.vehicle_no);
    get diagnostics v_removed=row_count;
  else
    delete from private.weighbridge_outside_gate where true;
    insert into private.weighbridge_outside_gate(
      line_key,entry_at,dc_date,rf_code,vehicle_no,material,from_place,to_place,transporter,supplier,
      invoice_weight,dc_qty,source_file_name,uploaded_by)
    select left(trim(r.line_key),200),r.entry_at,r.dc_date,left(coalesce(r.rf_code,''),100),left(coalesce(r.vehicle_no,''),100),
      left(coalesce(r.material,''),200),left(coalesce(r.from_place,''),200),left(coalesce(r.to_place,''),200),
      left(coalesce(r.transporter,''),250),left(coalesce(r.supplier,''),250),r.invoice_weight,coalesce(r.dc_qty,0),
      left(coalesce(p_source_file,''),250),(select auth.uid())
    from jsonb_to_recordset(p_rows) r(line_key text,entry_at timestamptz,dc_date date,rf_code text,vehicle_no text,
      material text,from_place text,to_place text,transporter text,supplier text,invoice_weight numeric,dc_qty numeric)
    where length(coalesce(trim(r.line_key),'')) between 8 and 200
      and r.dc_date is not null and length(coalesce(trim(r.vehicle_no),''))>0
      and not exists(select 1 from private.weighbridge_under_loading u
        where u.vehicle_no<>'' and u.vehicle_no=coalesce(r.vehicle_no,''))
    on conflict(line_key) do update set uploaded_at=now(),source_file_name=excluded.source_file_name,dc_qty=excluded.dc_qty;
    get diagnostics v_saved=row_count;
    v_removed=v_input-v_saved;
  end if;
  insert into private.weighbridge_upload_log(dataset,source_file_name,source_row_count,inserted_row_count,duplicate_row_count,uploaded_by)
  values(p_kind,left(coalesce(p_source_file,''),250),v_input,v_saved,v_removed,(select auth.uid()));
  return jsonb_build_object('received',v_input,'saved',v_saved,'overlaps_removed',v_removed);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_product_summary(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_fy date;v_products jsonb;v_under jsonb;v_outside jsonb;v_latest timestamptz;
begin
 perform private.assert_viewer_date_access(p_date);
  if p_date is null then raise exception 'Select a report date'; end if;
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('viewer','admin','uploader'))
    then raise exception 'Active account required'; end if;
  v_fy=make_date(case when extract(month from p_date)>=4 then extract(year from p_date)::int else extract(year from p_date)::int-1 end,4,1);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.material),'[]'::jsonb) into v_products from (
    select material,
      coalesce(sum(net_weight) filter(where dc_date=p_date),0) on_date_qty,
      count(*) filter(where dc_date=p_date) on_date_trucks,
      coalesce(sum(net_weight) filter(where dc_date between date_trunc('month',p_date)::date and p_date),0) mtd_qty,
      count(*) filter(where dc_date between date_trunc('month',p_date)::date and p_date) mtd_trucks,
      coalesce(sum(net_weight) filter(where dc_date between v_fy and p_date),0) ytd_qty,
      count(*) filter(where dc_date between v_fy and p_date) ytd_trucks
    from private.weighbridge_completed where dc_date between v_fy and p_date group by material
  ) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.material),'[]'::jsonb) into v_under from (
    select material,count(*) truck_count,coalesce(sum(dc_qty),0) document_qty from private.weighbridge_under_loading where dc_date=p_date group by material
  ) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.material),'[]'::jsonb) into v_outside from (
    select material,count(*) truck_count from private.weighbridge_outside_gate where dc_date=p_date group by material
  ) x;
  select max(uploaded_at) into v_latest from private.weighbridge_upload_log;
  return jsonb_build_object('report_date',p_date,'financial_year_start',v_fy,'completed_products',v_products,
    'trucks_under_loading',v_under,'outside_main_gate',v_outside,'last_uploaded_at',v_latest);
end $function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_report_base(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_fy_start date;v_rows jsonb;v_last timestamptz;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role='uploader') then perform private.assert_viewer_date_access(p_date); end if;
 if p_date is null then raise exception 'Report date is required'; end if;
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in('admin','uploader','viewer')) then raise exception 'Active report access required'; end if;
 v_fy_start=make_date(case when extract(month from p_date)>=4 then extract(year from p_date)::int else extract(year from p_date)::int-1 end,4,1);
 with source as(
  select case
    when lower(trim(weigh_type))='external' then 'raw'
    when lower(trim(weigh_type))='cement' and regexp_replace(upper(trim(coalesce(material,''))),'[^A-Z0-9]','','g') in('CLN','CLINKER') then 'clinker'
    when lower(trim(weigh_type))='cement' then 'cement'
    when lower(trim(weigh_type))='outgoing' then 'scrap' end category,
   coalesce(nullif(trim(material),''),'UNSPECIFIED') material,
   regexp_replace(upper(coalesce(nullif(trim(material),''),'UNSPECIFIED')),'[^A-Z0-9]','','g') raw_key,
   dc_date,coalesce(net_weight,0) qty
  from private.weighbridge_completed
  where dc_date between v_fy_start and p_date and lower(trim(weigh_type)) in('external','cement','outgoing')
 ), labeled as(
  select category,
   case when category='raw' then case
    when raw_key in('12MM','12MMSTONECHIPS','12MMM','20MM','20MMSTONECHIPS','20MMSTONESCHIPS','CHIPS20MM') then 'Stone Chips'
    when raw_key in('53GRADELEMOMYELLOWBAGS','53GRADELEMONYELLOWONESIDEWHITECOLOUR','53WOVENBAGS','53GRADELEMONYELLOWBAGS','BAGPPLAMINATEDPSCSUPER','BAGS','EMPTYBAGS','LAMINATEDBAGSFORPPCGRADE','LLPBAGS','OPC','OPC53WHITEOPC53YELLOWPPCWHITE','OPC53GRADEWHITE','PPBAGSFOROPC53GRADE','PPBAGSFOROPC53GRADEWHITE','PPBAGSFOROPC53GRADEYELLOW','PPBAGSFORPPCGRADEYELLOW','PPWOVENSACKS','PPWOVENSACKSOPC53YELLOWWHITE','PPC','PPCBAGS','PPCLEMONYELLOW','PPCWOVENBAGS','PPCYELLOWBAGSOPC53GRADEYELLOWBAGS','PPCYELLOWOPC53WHITE','PPCOPCOPCWHITE','PPCHOPC53HBAGS','PPCYELLOWBAGS','PPWOVENSACKSPPCYELLOWBAGS100500') then 'PP Woven Sacks'
    when raw_key in('CHROMESLUDGE','SIUDGE','SIYDGE','SLUDGE') then 'Chrome Sludge'
    when raw_key in('DIESEII','DIESEL','ELEVATOR','EXPLOSIVE','FELDSPAR','MSSHEET','PETROPOLYMERFUEL','SOLARPRIME83MMCEMENT','STORE','STOREMATERIAL','STOREMATERIALAIRCONDITIONERS','STOREMATERIALMSBEAM','STOREMET','STROREPURPOSE','THRUSTROLLER','VERTICALROLLERMILL') then 'Store Materials'
    when raw_key in('C0AL','COAI','COAL','COALINDIAN','SCOAL','STEAMCOAL','STEAMCOALSAORGINRB3','STEAZMCOAL','STREMCOAL') then 'Coal'
    when raw_key in('FIYASH','FLYASH','FLYSH') then 'Fly Ash'
    when raw_key in('GYPSUM','GYPSUMACL') then 'Gypsum'
    when raw_key in('LAT','LATERITE','LATERITEIRON') then 'Laterite'
    else upper(material) end
   else upper(material) end material,
   case when category='raw' then case
    when raw_key in('12MM','12MMSTONECHIPS','12MMM','20MM','20MMSTONECHIPS','20MMSTONESCHIPS','CHIPS20MM') then 'STONECHIPS'
    when raw_key in('53GRADELEMOMYELLOWBAGS','53GRADELEMONYELLOWONESIDEWHITECOLOUR','53WOVENBAGS','53GRADELEMONYELLOWBAGS','BAGPPLAMINATEDPSCSUPER','BAGS','EMPTYBAGS','LAMINATEDBAGSFORPPCGRADE','LLPBAGS','OPC','OPC53WHITEOPC53YELLOWPPCWHITE','OPC53GRADEWHITE','PPBAGSFOROPC53GRADE','PPBAGSFOROPC53GRADEWHITE','PPBAGSFOROPC53GRADEYELLOW','PPBAGSFORPPCGRADEYELLOW','PPWOVENSACKS','PPWOVENSACKSOPC53YELLOWWHITE','PPC','PPCBAGS','PPCLEMONYELLOW','PPCWOVENBAGS','PPCYELLOWBAGSOPC53GRADEYELLOWBAGS','PPCYELLOWOPC53WHITE','PPCOPCOPCWHITE','PPCHOPC53HBAGS','PPCYELLOWBAGS','PPWOVENSACKSPPCYELLOWBAGS100500') then 'PPWOVENSACKS'
    when raw_key in('CHROMESLUDGE','SIUDGE','SIYDGE','SLUDGE') then 'CHROMESLUDGE'
    when raw_key in('DIESEII','DIESEL','ELEVATOR','EXPLOSIVE','FELDSPAR','MSSHEET','PETROPOLYMERFUEL','SOLARPRIME83MMCEMENT','STORE','STOREMATERIAL','STOREMATERIALAIRCONDITIONERS','STOREMATERIALMSBEAM','STOREMET','STROREPURPOSE','THRUSTROLLER','VERTICALROLLERMILL') then 'STOREMATERIALS'
    when raw_key in('C0AL','COAI','COAL','COALINDIAN','SCOAL','STEAMCOAL','STEAMCOALSAORGINRB3','STEAZMCOAL','STREMCOAL') then 'COAL'
    when raw_key in('FIYASH','FLYASH','FLYSH') then 'FLYASH'
    when raw_key in('GYPSUM','GYPSUMACL') then 'GYPSUM'
    when raw_key in('LAT','LATERITE','LATERITEIRON') then 'LATERITE'
    else raw_key end else raw_key end material_key,
   dc_date,qty,raw_key
  from source where category is not null and not(category='raw' and raw_key in('31300','38820','PST','TS29TA4449'))
 ), grouped as(
  select category,min(material) material,
   coalesce(sum(qty) filter(where dc_date=p_date),0) on_date_qty,count(*) filter(where dc_date=p_date) on_date_trucks,
   coalesce(sum(qty) filter(where dc_date>=date_trunc('month',p_date)::date),0) mtd_qty,count(*) filter(where dc_date>=date_trunc('month',p_date)::date) mtd_trucks,
   coalesce(sum(qty),0) ytd_qty,count(*) ytd_trucks
  from labeled group by category,material_key
 )
 select coalesce(jsonb_agg(jsonb_build_object('category',category,'material',material,'uom','MT','on_date_qty',on_date_qty,'on_date_trucks',on_date_trucks,'mtd_qty',mtd_qty,'mtd_trucks',mtd_trucks,'ytd_qty',ytd_qty,'ytd_trucks',ytd_trucks) order by case category when 'raw' then 1 when 'cement' then 2 when 'clinker' then 3 else 4 end,material),'[]'::jsonb) into v_rows from grouped;
 select max(uploaded_at) into v_last from private.weighbridge_upload_log;
 return jsonb_build_object('report_date',p_date,'financial_year_start',v_fy_start,'rows',v_rows,'last_upload_at',v_last);
end $function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_base jsonb;v_rows jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role='uploader') then perform private.assert_viewer_date_access(p_date); end if;
 v_base=public.get_weighbridge_report_base(p_date);
 with mapped as(
  select
   r->>'category' category,
   case
    when r->>'category'='raw' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') in(
      'AMMONIUMNITRATE','APMOX','BOARDS','BRICKS','CHROMESLUDGE','CLINKERPURCHASED',
      'CLINKERREC','CONVEYORBELT','GCPDUST','LIMEKANKAR','MSAND','ROBOSAND',
      'RICEHUSK','REDSOIL','SAND','STONECHIPS','STOREMATERIALS') then 'Store Materials'
    when r->>'category'='clinker' then 'Clinker'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') in('OPC','OPCHDP','CEMENT','OPC53H') then 'OPC53 Bag'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g')='OPC53B' then 'OPC53 Bulk'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') in('PPC','PPCHDP','PPCH','PPCL') then 'PPC Bag'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g')='PPCB' then 'PPC Bulk'
    else r->>'material' end material,
   case
    when r->>'category'='raw' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') in(
      'AMMONIUMNITRATE','APMOX','BOARDS','BRICKS','CHROMESLUDGE','CLINKERPURCHASED',
      'CLINKERREC','CONVEYORBELT','GCPDUST','LIMEKANKAR','MSAND','ROBOSAND',
      'RICEHUSK','REDSOIL','SAND','STONECHIPS','STOREMATERIALS') then 'STOREMATERIALS'
    when r->>'category'='clinker' then 'CLINKER'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') in('OPC','OPCHDP','CEMENT','OPC53H') then 'OPC53BAG'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g')='OPC53B' then 'OPC53BULK'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') in('PPC','PPCHDP','PPCH','PPCL') then 'PPCBAG'
    when r->>'category'='cement' and regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g')='PPCB' then 'PPCBULK'
    else regexp_replace(upper(r->>'material'),'[^A-Z0-9]','','g') end material_key,
   coalesce((r->>'on_date_qty')::numeric,0) on_date_qty,coalesce((r->>'on_date_trucks')::integer,0) on_date_trucks,
   coalesce((r->>'mtd_qty')::numeric,0) mtd_qty,coalesce((r->>'mtd_trucks')::integer,0) mtd_trucks,
   coalesce((r->>'ytd_qty')::numeric,0) ytd_qty,coalesce((r->>'ytd_trucks')::integer,0) ytd_trucks
  from jsonb_array_elements(coalesce(v_base->'rows','[]'::jsonb)) r
  where r->>'category' in('raw','cement','clinker')
 ), grouped as(
  select category,min(material) material,sum(on_date_qty) on_date_qty,sum(on_date_trucks) on_date_trucks,
   sum(mtd_qty) mtd_qty,sum(mtd_trucks) mtd_trucks,sum(ytd_qty) ytd_qty,sum(ytd_trucks) ytd_trucks
  from mapped group by category,material_key
 )
 select coalesce(jsonb_agg(jsonb_build_object('category',category,'material',material,'uom','MT',
  'on_date_qty',on_date_qty,'on_date_trucks',on_date_trucks,'mtd_qty',mtd_qty,'mtd_trucks',mtd_trucks,
  'ytd_qty',ytd_qty,'ytd_trucks',ytd_trucks)
  order by case category when 'raw' then 1 when 'cement' then 2 else 3 end,material),'[]'::jsonb)
 into v_rows from grouped;
 return jsonb_set(v_base,'{rows}',v_rows,true);
end $function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_pending_report(p_date date)
 RETURNS TABLE(category text, material text, qty numeric, trucks bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_role text; v_fy_start date;
begin
 select p.role into v_role from public.profiles p
 where p.id=(select auth.uid()) and p.is_active and p.role in('admin','uploader','viewer');
 if v_role is null then raise exception 'Active uploader, viewer or administrator access required'; end if;
 if p_date is null then raise exception 'Select a valid report date'; end if;
 if v_role='viewer' then perform private.assert_viewer_date_access(p_date); end if;
 v_fy_start:=make_date(case when extract(month from p_date)>=4 then extract(year from p_date)::int else extract(year from p_date)::int-1 end,4,1);
 return query
 with ci as (
  select distinct
   (case when lower(trim(w.weigh_type))='external' then 'raw' else 'cement' end)::text cat,
   (case
    when lower(trim(w.weigh_type))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('C0AL','COAI','COAL','COALINDIAN','SCOAL','STEAMCOAL','STEAMCOALSAORGINRB3','STEAZMCOAL','STREMCOAL') then 'Coal'
    when lower(trim(w.weigh_type))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('FIYASH','FLYASH','FLYSH') then 'Fly Ash'
    when lower(trim(w.weigh_type))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('GYPSUM','GYPSUMACL') then 'Gypsum'
    when lower(trim(w.weigh_type))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('LAT','LATERITE','LATERITEIRON') then 'Laterite'
    when lower(trim(w.weigh_type))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('12MM','12MMSTONECHIPS','12MMM','20MM','20MMSTONECHIPS','20MMSTONESCHIPS','CHIPS20MM') then 'Stone Chips'
    when lower(trim(w.weigh_type))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('CHROMESLUDGE','SIUDGE','SIYDGE','SLUDGE') then 'Chrome Sludge'
    when lower(trim(w.weigh_type))='external' then 'Store Materials'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('CLN','CLINKER') then 'Clinker'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('OPC','OPCHDP','CEMENT','OPC53H') then 'OPC53 Bag'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g')='OPC53B' then 'OPC53 Bulk'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('PPC','PPCHDP','PPCH','PPCL') then 'PPC Bag'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g')='PPCB' then 'PPC Bulk'
    else upper(w.material) end)::text mat
  from private.weighbridge_completed w
  where w.dc_date between v_fy_start and p_date and lower(trim(w.weigh_type)) in('external','cement') and trim(coalesce(w.material,''))<>''
 ),
 sn as (
  select
   (case when lower(trim(coalesce(w.weigh_type,'')))='external' then 'raw' else 'cement' end)::text cat,
   (case
    when lower(trim(coalesce(w.weigh_type,'')))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('C0AL','COAI','COAL','COALINDIAN','SCOAL','STEAMCOAL','STEAMCOALSAORGINRB3','STEAZMCOAL','STREMCOAL') then 'Coal'
    when lower(trim(coalesce(w.weigh_type,'')))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('FIYASH','FLYASH','FLYSH') then 'Fly Ash'
    when lower(trim(coalesce(w.weigh_type,'')))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('GYPSUM','GYPSUMACL') then 'Gypsum'
    when lower(trim(coalesce(w.weigh_type,'')))='external' and regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('LAT','LATERITE','LATERITEIRON') then 'Laterite'
    when lower(trim(coalesce(w.weigh_type,'')))='external' then 'Store Materials'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('CLN','CLINKER') then 'Clinker'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('OPC','OPCHDP','CEMENT','OPC53H') then 'OPC53 Bag'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g')='OPC53B' then 'OPC53 Bulk'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in ('PPC','PPCHDP','PPCH','PPCL') then 'PPC Bag'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g')='PPCB' then 'PPC Bulk'
    else trim(coalesce(w.material,'')) end)::text mat,
   coalesce(w.dc_qty,0)::numeric q
  from private.weighbridge_under_loading w
  where w.dc_date=p_date and trim(coalesce(w.material,''))<>''
 ),
 ik as (
  select ci.cat,ci.mat from ci
  union select sn.cat,sn.mat from sn
 ),
 ag as (
  select sn.cat,sn.mat,round(sum(sn.q),2) q,count(*)::bigint t from sn group by sn.cat,sn.mat
 )
 select ik.cat,ik.mat,coalesce(ag.q,0)::numeric,coalesce(ag.t,0)::bigint
 from ik left join ag on ag.cat=ik.cat and ag.mat=ik.mat
 order by case ik.cat when 'raw' then 1 else 2 end,ik.mat;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_outside_report(p_date date)
 RETURNS TABLE(category text, material text, qty numeric, trucks bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with allowed as(
  select 1 ok from public.profiles where id=(select auth.uid()) and is_active and role in('admin','uploader','viewer')
 ), completed as(
  select public.get_weighbridge_report(p_date) data from allowed
 ), inventory as(
  select case when r->>'category'='raw' then 'raw' else 'cement' end category,r->>'material' material
  from completed cross join lateral jsonb_array_elements(coalesce(data->'rows','[]'::jsonb)) r
 ), snapshot as(
  select case when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('CLN','CLINKER','OPC','OPCHDP','CEMENT','OPC53H','OPC53B','PPC','PPCHDP','PPCH','PPCL','PPCB') then 'cement' else 'raw' end category,
   case
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('C0AL','COAI','COAL','COALINDIAN','SCOAL','STEAMCOAL','STEAMCOALSAORGINRB3','STEAZMCOAL','STREMCOAL') then 'Coal'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('FIYASH','FLYASH','FLYSH') then 'Fly Ash'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('GYPSUM','GYPSUMACL') then 'Gypsum'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('LAT','LATERITE','LATERITEIRON') then 'Laterite'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('CLN','CLINKER') then 'Clinker'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('OPC','OPCHDP','CEMENT','OPC53H') then 'OPC53 Bag'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g')='OPC53B' then 'OPC53 Bulk'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g') in('PPC','PPCHDP','PPCH','PPCL') then 'PPC Bag'
    when regexp_replace(upper(trim(coalesce(w.material,''))),'[^A-Z0-9]','','g')='PPCB' then 'PPC Bulk'
    else 'Store Materials' end material,
   coalesce(w.dc_qty,0)::numeric qty
  from private.weighbridge_outside_gate w cross join allowed
  where w.dc_date=p_date and trim(coalesce(w.material,''))<>''
 ), item_keys as(
  select i.category,i.material from inventory i
  union select s.category,s.material from snapshot s
 ), agg as(
  select s.category,s.material,round(sum(s.qty),2) qty,count(*)::bigint trucks
  from snapshot s group by s.category,s.material
 )
 select k.category,k.material,coalesce(a.qty,0),coalesce(a.trucks,0)
 from item_keys k left join agg a on a.category=k.category and a.material=k.material
 order by case k.category when 'raw' then 1 else 2 end,k.material
$function$;

CREATE OR REPLACE FUNCTION public.get_my_app_access()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  p public.profiles%rowtype;
  keys jsonb;
  app_perm record;
begin
  select * into p from public.profiles where id = (select auth.uid());
  if p.id is null or not p.is_active or p.role not in ('admin','viewer') then
    raise exception 'Active APK viewer or administrator access required';
  end if;

  if p.role = 'admin' then
    keys='["product","under_loading","state","trade","invoice","monthly_yearly","weighbridge","scrap","scrap_invoice","weighbridge_transaction","clinker_customer","transporter_dispatch","transporter_day_wise","weighbridge_raw_material","attendance_register"]'::jsonb;
    return jsonb_build_object('user_id',p.id,'name',coalesce(nullif(p.full_name,''),'Official User'),'role',p.role,'is_active',p.is_active,'must_change_password',p.must_change_password,'allowed_reports',keys,'date_access','all_dates','allow_whatsapp',true,'allow_csv',true);
  end if;

  select coalesce(jsonb_agg(report_key order by report_key),'[]'::jsonb)
  into keys
  from private.viewer_report_permissions
  where user_id = p.id and allowed;

  select date_access,allow_whatsapp,allow_csv,custom_from_date,custom_to_date
  into app_perm
  from private.viewer_app_permissions
  where user_id = p.id;

  return jsonb_build_object(
    'user_id',p.id,'name',coalesce(nullif(p.full_name,''),'Official User'),
    'role',p.role,'is_active',p.is_active,'must_change_password',p.must_change_password,
    'allowed_reports',keys,'date_access',coalesce(app_perm.date_access,'all_dates'),
    'allow_whatsapp',coalesce(app_perm.allow_whatsapp,true),'allow_csv',coalesce(app_perm.allow_csv,true),
    'custom_from_date',app_perm.custom_from_date,'custom_to_date',app_perm.custom_to_date
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_app_users()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb;
begin
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then
   raise exception 'Administrator access required';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'user_id',p.id,
   'name',coalesce(nullif(p.full_name,''),'Official User'),
   'email',p.email,
   'role',p.role,
   'is_active',p.is_active,
   'must_change_password',p.must_change_password,
   'failed_attempts',coalesce(ls.failed_attempts,0),
   'is_locked',coalesce(ls.is_locked,false),
   'allowed_reports',case when p.role='admin' then
     '["product","under_loading","state","trade","invoice","monthly_yearly","weighbridge","scrap","scrap_invoice","weighbridge_transaction","clinker_customer","transporter_dispatch","transporter_day_wise","weighbridge_raw_material"]'::jsonb
     else coalesce((select jsonb_agg(v.report_key order by v.report_key) from private.viewer_report_permissions v where v.user_id=p.id and v.allowed),'[]'::jsonb) end,
   'date_access',coalesce(ap.date_access,'all_dates'),
   'allow_whatsapp',coalesce(ap.allow_whatsapp,true),
   'allow_csv',coalesce(ap.allow_csv,true),
   'custom_from_date',ap.custom_from_date,
   'custom_to_date',ap.custom_to_date
 ) order by p.role,p.full_name,p.email),'[]'::jsonb)
 into result
 from public.profiles p
 left join private.viewer_app_permissions ap on ap.user_id=p.id
 left join public.app_login_security ls on ls.user_id=p.id
 where p.role in ('admin','viewer');
 return result;
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_viewer(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare key text;
begin
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then raise exception 'Administrator access required';end if;
 if not exists(select 1 from public.profiles where id=p_user_id and role='viewer') then raise exception 'Only viewer accounts can be changed here';end if;
 if nullif(btrim(coalesce(p_full_name,'')),'') is null then raise exception 'Viewer name is required';end if;
 update public.profiles set full_name=btrim(p_full_name),is_active=coalesce(p_is_active,false) where id=p_user_id;
 delete from private.viewer_report_permissions where user_id=p_user_id;
 for key in select jsonb_array_elements_text(coalesce(p_report_keys,'[]'::jsonb)) loop
  if key not in('product','under_loading','state','trade','invoice','monthly_yearly','weighbridge','scrap','scrap_invoice') then raise exception 'Unsupported report permission';end if;
  insert into private.viewer_report_permissions(user_id,report_key,allowed,updated_by) values(p_user_id,key,true,(select auth.uid()))
  on conflict(user_id,report_key) do update set allowed=true,updated_at=now(),updated_by=(select auth.uid());
 end loop;
 return jsonb_build_object('success',true);
end $function$;

CREATE OR REPLACE FUNCTION public.complete_initial_password_change()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  update public.profiles set must_change_password=false
  where id=(select auth.uid()) and is_active;
  if not found then raise exception 'Active user profile not found'; end if;
  return jsonb_build_object('success',true);
end $function$;

CREATE OR REPLACE FUNCTION public.save_shift_incharge(p_report_type text, p_shift_incharge_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  report_day date := (now() at time zone 'Asia/Kolkata')::date;
  clean_name text := trim(coalesce(p_shift_incharge_name, ''));
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and is_active
      and role in ('admin','uploader','dispatch_uploader','weighbridge_uploader')
  ) then
    raise exception 'Uploader access required';
  end if;

  if p_report_type not in ('dispatch','weighbridge') then
    raise exception 'Invalid report type';
  end if;
  if length(clean_name) not between 1 and 200 then
    raise exception 'Shift Incharge Name is required';
  end if;

  insert into private.shift_incharge_signoffs(
    report_type, report_date, shift_incharge_name, updated_by, updated_at
  ) values (
    p_report_type, report_day, clean_name, (select auth.uid()), now()
  )
  on conflict (report_type, report_date) do update set
    shift_incharge_name = excluded.shift_incharge_name,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;

  return jsonb_build_object(
    'report_type', p_report_type,
    'report_date', report_day,
    'shift_incharge_name', clean_name
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.get_shift_incharge(p_report_type text, p_report_date date)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  current_day date := (now() at time zone 'Asia/Kolkata')::date;
  result text;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active
  ) then
    raise exception 'Active account required';
  end if;
  if p_report_type not in ('dispatch','weighbridge') or p_report_date <> current_day then
    return null;
  end if;
  select shift_incharge_name into result
  from private.shift_incharge_signoffs
  where report_type = p_report_type and report_date = p_report_date;
  return result;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_latest_data_upload()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_latest timestamptz;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active
  ) then
    raise exception 'Active report access required';
  end if;

  select greatest(
    coalesce((select max(uploaded_at) from public.report_uploads), '-infinity'::timestamptz),
    coalesce((select max(uploaded_at) from private.weighbridge_upload_log), '-infinity'::timestamptz)
  ) into v_latest;

  return nullif(v_latest, '-infinity'::timestamptz);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_latest_dates(p_date date)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with date_guard as (select private.assert_viewer_date_access(p_date)),
 allowed as(
  select 1 from public.profiles p cross join date_guard
  where p.id=(select auth.uid()) and p.is_active and p.role in('admin','uploader','viewer')
 )
 select jsonb_build_object(
  'completed_date',(select max(w.dc_date) from private.weighbridge_completed w where w.dc_date<=p_date),
  'pending_date',(select max(w.dc_date) from private.weighbridge_under_loading w where w.dc_date<=p_date),
  'outside_date',(select max(w.dc_date) from private.weighbridge_outside_gate w where w.dc_date<=p_date)
 ) from allowed
$function$;

CREATE OR REPLACE FUNCTION public.get_latest_data_upload_details()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_dispatch timestamptz;
  v_weighbridge timestamptz;
  v_latest timestamptz;
  v_report_type text;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active
  ) then
    raise exception 'Active report access required';
  end if;

  select max(uploaded_at) into v_dispatch from public.report_uploads;
  select max(uploaded_at) into v_weighbridge from private.weighbridge_upload_log;

  if v_dispatch is null and v_weighbridge is null then
    v_latest := null;
    v_report_type := '';
  elsif v_weighbridge is not null and (v_dispatch is null or v_weighbridge > v_dispatch) then
    v_latest := v_weighbridge;
    v_report_type := 'Weighbridge Report';
  else
    v_latest := v_dispatch;
    v_report_type := 'Dispatch Report';
  end if;

  return jsonb_build_object(
    'uploaded_at', v_latest,
    'report_type', v_report_type,
    'dispatch_uploaded_at', v_dispatch,
    'weighbridge_uploaded_at', v_weighbridge
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.get_month_wise_yearly_report(p_fy_start integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_start date; v_end date; v_rows jsonb; v_totals jsonb;
begin
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('viewer','admin')) then
  raise exception 'Viewer or administrator access required';
 end if;
 if p_fy_start not between 2000 and 2100 then raise exception 'Invalid financial year'; end if;
 if exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='viewer')
    and coalesce((select date_access from private.viewer_app_permissions where user_id=(select auth.uid())),'all_dates') <> 'all_dates' then
  raise exception 'Financial-year summary requires All dates permission';
 end if;
 v_start:=make_date(p_fy_start,4,1);v_end:=make_date(p_fy_start+1,4,1);
 with months as(select (v_start+make_interval(months=>n))::date month_start from generate_series(0,11) g(n)),
 active_lines as(select l.* from private.report_saved_lines l where l.kind='invoiced' and l.report_date>=v_start and l.report_date<v_end
 and not exists(select 1 from private.cancelled_dispatch_invoices c where upper(trim(c.invoice_no))=upper(trim(coalesce(l.source_ref,''))))),
 monthly as(select date_trunc('month',report_date)::date month_start,
 coalesce(sum(qty) filter(where upper(trim(product_code))='OPC53B'),0) opc_bulk,
 coalesce(sum(qty) filter(where upper(trim(product_code)) in('OPC','OPC HDP','CEMENT','OPC53H')),0) opc_packed,
 coalesce(sum(qty) filter(where upper(trim(product_code))='PPCB'),0) ppc_bulk,
 coalesce(sum(qty) filter(where upper(trim(product_code)) in('PPC','PPC HDP','PPCH')),0) ppc_packed,
 coalesce(sum(qty) filter(where upper(trim(product_code))='PPCL'),0) ppc_laminate,
 coalesce(sum(qty) filter(where upper(trim(product_code)) not in('CLN','CLINKER')),0) total_cement,
 coalesce(sum(qty) filter(where upper(trim(product_code)) in('CLN','CLINKER')),0) clinker from active_lines group by 1),
 report as(select m.month_start,to_char(m.month_start,'Mon-YY') month_label,
 coalesce(x.opc_bulk,0) opc_bulk,coalesce(x.opc_packed,0) opc_packed,coalesce(x.opc_bulk,0)+coalesce(x.opc_packed,0) opc_total,
 coalesce(x.ppc_bulk,0) ppc_bulk,coalesce(x.ppc_packed,0) ppc_packed,coalesce(x.ppc_laminate,0) ppc_laminate,
 coalesce(x.ppc_bulk,0)+coalesce(x.ppc_packed,0)+coalesce(x.ppc_laminate,0) ppc_total,
 coalesce(x.total_cement,0) total_cement,coalesce(x.clinker,0) clinker from months m left join monthly x using(month_start) order by m.month_start)
 select coalesce(jsonb_agg(to_jsonb(report) order by month_start),'[]'::jsonb) into v_rows from report;
 with active_lines as(select l.* from private.report_saved_lines l where l.kind='invoiced' and l.report_date>=v_start and l.report_date<v_end
 and not exists(select 1 from private.cancelled_dispatch_invoices c where upper(trim(c.invoice_no))=upper(trim(coalesce(l.source_ref,''))))),
 total as(select coalesce(sum(qty) filter(where upper(trim(product_code))='OPC53B'),0) opc_bulk,
 coalesce(sum(qty) filter(where upper(trim(product_code)) in('OPC','OPC HDP','CEMENT','OPC53H')),0) opc_packed,
 coalesce(sum(qty) filter(where upper(trim(product_code))='PPCB'),0) ppc_bulk,
 coalesce(sum(qty) filter(where upper(trim(product_code)) in('PPC','PPC HDP','PPCH')),0) ppc_packed,
 coalesce(sum(qty) filter(where upper(trim(product_code))='PPCL'),0) ppc_laminate,
 coalesce(sum(qty) filter(where upper(trim(product_code)) not in('CLN','CLINKER')),0) total_cement,
 coalesce(sum(qty) filter(where upper(trim(product_code)) in('CLN','CLINKER')),0) clinker from active_lines)
 select jsonb_build_object('opc_bulk',opc_bulk,'opc_packed',opc_packed,'opc_total',opc_bulk+opc_packed,
 'ppc_bulk',ppc_bulk,'ppc_packed',ppc_packed,'ppc_laminate',ppc_laminate,'ppc_total',ppc_bulk+ppc_packed+ppc_laminate,
 'total_cement',total_cement,'clinker',clinker) into v_totals from total;
 return jsonb_build_object('fy_start',p_fy_start,'fy_end',p_fy_start+1,
 'title','DISPATCH SUMMARY FY '||right(p_fy_start::text,2)||'-'||right((p_fy_start+1)::text,2),'rows',v_rows,'totals',v_totals);
end
$function$;

CREATE OR REPLACE FUNCTION public.save_cancelled_dispatch_invoices(p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare saved integer; matched integer; result jsonb;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 1000 then
    raise exception 'Upload 1 to 1000 cancelled invoices'; end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) x(invoice_no text,invoice_date date)
    where nullif(trim(x.invoice_no),'') is null or x.invoice_date is null) then
    raise exception 'Each cancellation requires Invoiceno and Invoicedate'; end if;

  insert into private.cancelled_dispatch_invoices(invoice_no,invoice_date,invoice_type,uploaded_at,uploaded_by)
  select upper(trim(x.invoice_no)),x.invoice_date,trim(coalesce(x.invoice_type,'')),now(),auth.uid()
  from jsonb_to_recordset(p_rows) x(invoice_no text,invoice_date date,invoice_type text)
  on conflict(invoice_no) do update set invoice_date=excluded.invoice_date,invoice_type=excluded.invoice_type,
    uploaded_at=now(),uploaded_by=auth.uid();
  get diagnostics saved=row_count;

  select count(*) into matched from private.cancelled_dispatch_invoices c
  where c.invoice_no in (select upper(coalesce(nullif(trim(s.source_ref),''),d.invoice_no))
    from private.report_saved_lines s
    left join private.cement_dispatch_details d on d.line_key=s.line_key
    where s.kind='invoiced');
  result:=jsonb_build_object('saved',saved,'matched',matched,
    'unmatched',(select count(*) from private.cancelled_dispatch_invoices)-matched);
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.save_scrap_sales(p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare saved integer;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload 1 to 500 scrap lines per batch'; end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) x(line_key text,invoice_no text,invoice_date date,item_code text,quantity numeric)
    where nullif(trim(x.line_key),'') is null or nullif(trim(x.invoice_no),'') is null
      or x.invoice_date is null or nullif(trim(x.item_code),'') is null or x.quantity is null) then
    raise exception 'Each scrap row requires invoice number, date, item code and quantity'; end if;
  insert into private.scrap_sales(line_key,invoice_no,invoice_date,item_code,customer_code,customer_name,
    vehicle_no,destination_name,mandal_name,district_name,state_name,sales_channel,warehouse,quantity,
    basic_value,cgst,sgst,igst,tax,total_value,uploaded_at,uploaded_by)
  select x.line_key,upper(trim(x.invoice_no)),x.invoice_date,upper(trim(x.item_code)),
    coalesce(x.customer_code,''),coalesce(x.customer_name,''),coalesce(x.vehicle_no,''),
    coalesce(x.destination_name,''),coalesce(x.mandal_name,''),coalesce(x.district_name,''),
    coalesce(x.state_name,''),coalesce(x.sales_channel,''),coalesce(x.warehouse,''),x.quantity,
    coalesce(x.basic_value,0),coalesce(x.cgst,0),coalesce(x.sgst,0),coalesce(x.igst,0),
    coalesce(x.tax,0),coalesce(x.total_value,0),now(),auth.uid()
  from jsonb_to_recordset(p_rows) x(line_key text,invoice_no text,invoice_date date,item_code text,
    customer_code text,customer_name text,vehicle_no text,destination_name text,mandal_name text,
    district_name text,state_name text,sales_channel text,warehouse text,quantity numeric,
    basic_value numeric,cgst numeric,sgst numeric,igst numeric,tax numeric,total_value numeric)
  on conflict(line_key) do update set invoice_no=excluded.invoice_no,invoice_date=excluded.invoice_date,
    item_code=excluded.item_code,customer_code=excluded.customer_code,customer_name=excluded.customer_name,
    vehicle_no=excluded.vehicle_no,destination_name=excluded.destination_name,mandal_name=excluded.mandal_name,
    district_name=excluded.district_name,state_name=excluded.state_name,sales_channel=excluded.sales_channel,
    warehouse=excluded.warehouse,quantity=excluded.quantity,basic_value=excluded.basic_value,cgst=excluded.cgst,
    sgst=excluded.sgst,igst=excluded.igst,tax=excluded.tax,total_value=excluded.total_value,
    uploaded_at=now(),uploaded_by=auth.uid();
  get diagnostics saved=row_count;
  return jsonb_build_object('saved',saved);
end $function$;

CREATE OR REPLACE FUNCTION public.get_scrap_sales_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare fy_start date; result jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
  if not exists(select 1 from public.profiles where id=auth.uid() and is_active) then
    raise exception 'Active viewer access required'; end if;
  if p_date is null then raise exception 'Report date is required'; end if;
  fy_start:=make_date(case when extract(month from p_date)<4 then extract(year from p_date)::int-1 else extract(year from p_date)::int end,4,1);
  select jsonb_build_object('report_date',p_date,'fy_start',fy_start,'rows',
    coalesce(jsonb_agg(to_jsonb(x) order by x.item_code),'[]'::jsonb)) into result
  from (
    select item_code,
      coalesce(sum(quantity) filter(where invoice_date=p_date),0) on_date_qty,
      coalesce(sum(quantity) filter(where invoice_date between date_trunc('month',p_date)::date and p_date),0) mtd_qty,
      coalesce(sum(quantity) filter(where invoice_date between fy_start and p_date),0) ytd_qty
    from private.scrap_sales where invoice_date between fy_start and p_date
    group by item_code
  ) x;
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.get_scrap_invoice_wise_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
 if p_date is null then raise exception 'Select a report date'; end if;
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in('viewer','admin')) then raise exception 'Viewer or administrator access required'; end if;
 with rows_data as(
  select s.invoice_no,s.invoice_date,s.item_code,s.customer_code,s.customer_name,s.vehicle_no,s.destination_name,s.state_name,s.quantity,s.basic_value,s.cgst,s.sgst,s.igst,s.tax total_tax,s.total_value
  from private.scrap_sales s where s.invoice_date=p_date
 ), invoice_totals as(
  select invoice_no,max(total_value) total_value from rows_data group by invoice_no
 )
 select jsonb_build_object(
  'report_date',p_date,
  'rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.invoice_date,r.invoice_no,r.item_code) from rows_data r),'[]'::jsonb),
  'totals',jsonb_build_object(
   'quantity',coalesce((select sum(quantity) from rows_data),0),
   'basic_value',coalesce((select sum(basic_value) from rows_data),0),
   'cgst',coalesce((select sum(cgst) from rows_data),0),
   'sgst',coalesce((select sum(sgst) from rows_data),0),
   'igst',coalesce((select sum(igst) from rows_data),0),
   'tax',coalesce((select sum(total_tax) from rows_data),0),
   'total_value',coalesce((select sum(total_value) from invoice_totals),0)
  )
 ) into result;
 return result;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_scrap_invoice_wise_report_v2(p_months jsonb DEFAULT '[]'::jsonb, p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date, p_invno text DEFAULT ''::text, p_invoicedate text DEFAULT ''::text, p_itemcode text DEFAULT ''::text, p_customercode text DEFAULT ''::text, p_customer text DEFAULT ''::text, p_vehicleno text DEFAULT ''::text, p_destination text DEFAULT ''::text, p_state text DEFAULT ''::text, p_limit integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
 if auth.uid() is null or not exists(
   select 1 from public.profiles p
   where p.id=(select auth.uid()) and p.is_active and p.role in ('viewer','admin')
 ) then raise exception 'Not authorized'; end if;

 with filtered as (
  select s.* from private.scrap_sales s where
  (
    p_date_from is not null or p_date_to is not null
    or jsonb_array_length(coalesce(p_months,'[]'::jsonb))=0
    or to_char(s.invoice_date,'YYYY-MM') in(select jsonb_array_elements_text(p_months))
  )
  and(p_date_from is null or s.invoice_date>=p_date_from)
  and(p_date_to is null or s.invoice_date<=p_date_to)
  and(coalesce(p_invno,'')='' or s.invoice_no ilike '%'||p_invno||'%')
  and(coalesce(p_invoicedate,'')='' or to_char(s.invoice_date,'DD-MM-YYYY') ilike '%'||p_invoicedate||'%')
  and(coalesce(p_itemcode,'')='' or s.item_code ilike '%'||p_itemcode||'%')
  and(coalesce(p_customercode,'')='' or s.customer_code ilike '%'||p_customercode||'%')
  and(coalesce(p_customer,'')='' or s.customer_name ilike '%'||p_customer||'%')
  and(coalesce(p_vehicleno,'')='' or s.vehicle_no ilike '%'||p_vehicleno||'%')
  and(coalesce(p_destination,'')='' or s.destination_name ilike '%'||p_destination||'%')
  and(coalesce(p_state,'')='' or s.state_name ilike '%'||p_state||'%')
 ), limited as(
  select * from filtered order by invoice_date desc,invoice_no,item_code
  limit greatest(1,least(coalesce(p_limit,500),2000))
 ), invoice_values as(
  select invoice_no,max(coalesce(total_value,0)) total_value from filtered group by invoice_no
 )
 select jsonb_build_object(
  'period_label',case when p_date_from is not null or p_date_to is not null
    then coalesce(to_char(p_date_from,'DD-MM-YYYY'),'Any')||' to '||coalesce(to_char(p_date_to,'DD-MM-YYYY'),'Any')
    else 'Selected months' end,
  'total_count',(select count(*) from filtered),
  'rows',coalesce((select jsonb_agg(jsonb_build_object(
    'invoice_no',invoice_no,'invoice_date',invoice_date,'item_code',item_code,
    'customer_code',customer_code,'customer_name',customer_name,'vehicle_no',vehicle_no,
    'destination_name',destination_name,'state_name',state_name,'quantity',quantity,
    'basic_value',basic_value,'cgst',cgst,'sgst',sgst,'igst',igst,
    'total_tax',tax,'total_value',total_value
  ) order by invoice_date desc,invoice_no,item_code) from limited),'[]'::jsonb),
  'totals',jsonb_build_object(
    'quantity',coalesce((select sum(quantity) from filtered),0),
    'basic_value',coalesce((select sum(basic_value) from filtered),0),
    'cgst',coalesce((select sum(cgst) from filtered),0),
    'sgst',coalesce((select sum(sgst) from filtered),0),
    'igst',coalesce((select sum(igst) from filtered),0),
    'tax',coalesce((select sum(tax) from filtered),0),
    'total_value',coalesce((select sum(total_value) from invoice_values),0)
  )
 ) into result;
 return result;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_scrap_invoice_filter_suggestions(p_field text, p_query text DEFAULT ''::text, p_months jsonb DEFAULT '[]'::jsonb, p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS TABLE(value text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
 if auth.uid() is null or not exists(
  select 1 from public.profiles p
  where p.id=(select auth.uid()) and p.is_active and p.role in ('viewer','admin')
 ) then raise exception 'Not authorized'; end if;
 if p_field not in('p_invno','p_invoicedate','p_itemcode','p_customercode','p_customer','p_vehicleno','p_destination','p_state')
 then raise exception 'Invalid field'; end if;
 return query execute format(
  'select distinct %1$s::text from private.scrap_sales
   where %1$s is not null and %1$s::text ilike $1
   and($3 is not null or $4 is not null or jsonb_array_length(coalesce($2,''[]''::jsonb))=0
       or to_char(invoice_date,''YYYY-MM'') in(select jsonb_array_elements_text($2)))
   and($3 is null or invoice_date >= $3) and($4 is null or invoice_date <= $4)
   order by 1 limit 20',
  case p_field when 'p_invno' then 'invoice_no'
   when 'p_invoicedate' then 'to_char(invoice_date,''DD-MM-YYYY'')'
   when 'p_itemcode' then 'item_code' when 'p_customercode' then 'customer_code'
   when 'p_customer' then 'customer_name' when 'p_vehicleno' then 'vehicle_no'
   when 'p_destination' then 'destination_name' when 'p_state' then 'state_name' end
 ) using '%'||coalesce(p_query,'')||'%',p_months,p_date_from,p_date_to;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_app_flash_messages()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  d date := (now() at time zone 'Asia/Kolkata')::date;
  month_start date := date_trunc('month',(now() at time zone 'Asia/Kolkata'))::date;
  fy_start date;
  fy_end date;
  automatic jsonb := '[]'::jsonb;
  manual jsonb := '[]'::jsonb;
  enabled boolean;
  cement_target numeric;
  clinker_target numeric;
  rec record;
  total numeric;
  target numeric;
  high_date date;
  high_qty numeric;
  low_date date;
  low_qty numeric;
  high_month date;
  high_month_qty numeric;
  low_month date;
  low_month_qty numeric;
  label text;
  class_filter text;
begin
  if not exists (
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active
  ) then
    raise exception 'Active account required';
  end if;

  if extract(month from d) >= 4 then
    fy_start := make_date(extract(year from d)::int,4,1);
  else
    fy_start := make_date(extract(year from d)::int-1,4,1);
  end if;
  fy_end := (fy_start + interval '1 year - 1 day')::date;

  select automatic_enabled, cement_daily_target_qty, clinker_daily_target_qty
  into enabled, cement_target, clinker_target
  from private.app_flash_settings where id;

  if coalesce(enabled,false) then
    for rec in
      select * from (values
        ('Cement'::text,'cement'::text,coalesce(cement_target,0)::numeric,98::int),
        ('Clinker'::text,'clinker'::text,coalesce(clinker_target,0)::numeric,97::int)
      ) v(label,class_filter,target,base_priority)
    loop
      label := rec.label;
      class_filter := rec.class_filter;
      target := rec.target;

      select coalesce(sum(qty),0) into total
      from private.report_saved_lines
      where kind='invoiced' and report_date=d
        and case when upper(coalesce(product_code,product_name,'')) in ('CLN','CLINKER')
                 then 'clinker' else 'cement' end = class_filter;

      automatic := automatic || jsonb_build_array(jsonb_build_object(
        'id','auto-'||class_filter||'-today',
        'message', label||' dispatch today: '||to_char(total,'FM999G999G990D00')||' MT'||
          case when target>0 then ' — Target: '||to_char(target,'FM999G999G990D00')||
            ' MT — '||to_char(total*100/target,'FM990D0')||'% achieved' else '' end,
        'priority',rec.base_priority,
        'style',case when target>0 and total>=target then 'success'
                     when target>0 then 'warning' else 'info' end,
        'source','automatic'
      ));

      with daily as (
        select report_date, sum(qty) qty
        from private.report_saved_lines
        where kind='invoiced' and report_date between month_start and d
          and case when upper(coalesce(product_code,product_name,'')) in ('CLN','CLINKER')
                   then 'clinker' else 'cement' end = class_filter
        group by report_date
        having sum(qty)>0
      )
      select
        (select report_date from daily order by qty desc,report_date desc limit 1),
        (select qty from daily order by qty desc,report_date desc limit 1),
        (select report_date from daily order by qty asc,report_date asc limit 1),
        (select qty from daily order by qty asc,report_date asc limit 1)
      into high_date,high_qty,low_date,low_qty;

      if high_date is not null then
        automatic := automatic || jsonb_build_array(jsonb_build_object(
          'id','auto-'||class_filter||'-month-days',
          'message',label||' this month — Highest day: '||
            to_char(high_qty,'FM999G999G990D00')||' MT on '||to_char(high_date,'DD-MM-YYYY')||
            ' — Lowest day: '||to_char(low_qty,'FM999G999G990D00')||' MT on '||to_char(low_date,'DD-MM-YYYY'),
          'priority',rec.base_priority-10,'style','info','source','automatic'
        ));
      end if;

      with monthly as (
        select date_trunc('month',report_date)::date report_month, sum(qty) qty
        from private.report_saved_lines
        where kind='invoiced' and report_date between fy_start and least(d,fy_end)
          and case when upper(coalesce(product_code,product_name,'')) in ('CLN','CLINKER')
                   then 'clinker' else 'cement' end = class_filter
        group by date_trunc('month',report_date)::date
        having sum(qty)>0
      )
      select
        (select report_month from monthly order by qty desc,report_month desc limit 1),
        (select qty from monthly order by qty desc,report_month desc limit 1),
        (select report_month from monthly order by qty asc,report_month asc limit 1),
        (select qty from monthly order by qty asc,report_month asc limit 1)
      into high_month,high_month_qty,low_month,low_month_qty;

      if high_month is not null then
        automatic := automatic || jsonb_build_array(jsonb_build_object(
          'id','auto-'||class_filter||'-fy-months',
          'message',label||' FY '||to_char(fy_start,'YYYY')||'-'||to_char(fy_end,'YY')||
            ' — Highest month: '||to_char(high_month,'Mon-YYYY')||' ('||
            to_char(high_month_qty,'FM999G999G990D00')||' MT)'||
            ' — Lowest month: '||to_char(low_month,'Mon-YYYY')||' ('||
            to_char(low_month_qty,'FM999G999G990D00')||' MT)',
          'priority',rec.base_priority-20,'style','info','source','automatic'
        ));
      end if;
    end loop;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object('id',id,'message',message,'priority',priority,'style',style,'source','manual')
    order by priority desc,created_at desc
  ),'[]'::jsonb)
  into manual
  from private.app_flash_messages
  where is_active and starts_at<=now() and (ends_at is null or ends_at>=now());

  return automatic || manual;
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_flash_messages()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$begin if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then raise exception 'Administrator access required';end if;return jsonb_build_object('settings',(select to_jsonb(s)-'id'-'updated_by' from private.app_flash_settings s where id),'messages',coalesce((select jsonb_agg(to_jsonb(x)-'created_by' order by priority desc,created_at desc) from private.app_flash_messages x),'[]'));end$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_flash_message(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$begin if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then raise exception 'Administrator access required';end if;delete from private.app_flash_messages where id=p_id;end$function$;

CREATE OR REPLACE FUNCTION public.admin_save_flash_message(p_id uuid, p_message text, p_priority integer DEFAULT 50, p_style text DEFAULT 'info'::text, p_starts_at timestamp with time zone DEFAULT now(), p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_is_active boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$declare x uuid;begin if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then raise exception 'Administrator access required';end if;if length(trim(coalesce(p_message,''))) not between 1 and 500 then raise exception 'Message must contain 1 to 500 characters';end if;if p_priority not between 1 and 100 or p_style not in('info','success','warning','urgent') then raise exception 'Invalid priority or style';end if;if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'Expiry must be after start';end if;if p_id is null then insert into private.app_flash_messages(message,priority,style,starts_at,ends_at,is_active,created_by) values(trim(p_message),p_priority,p_style,coalesce(p_starts_at,now()),p_ends_at,coalesce(p_is_active,true),(select auth.uid())) returning id into x;else update private.app_flash_messages set message=trim(p_message),priority=p_priority,style=p_style,starts_at=coalesce(p_starts_at,starts_at),ends_at=p_ends_at,is_active=coalesce(p_is_active,true),updated_at=now() where id=p_id returning id into x;if x is null then raise exception 'Message not found';end if;end if;return x;end$function$;

CREATE OR REPLACE FUNCTION public.admin_save_flash_settings(p_cement_daily_target_qty numeric, p_clinker_daily_target_qty numeric, p_automatic_enabled boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active and role = 'admin'
  ) then
    raise exception 'Administrator access required';
  end if;
  if coalesce(p_cement_daily_target_qty,0) < 0 or coalesce(p_clinker_daily_target_qty,0) < 0 then
    raise exception 'Targets cannot be negative';
  end if;
  update private.app_flash_settings
  set cement_daily_target_qty = coalesce(p_cement_daily_target_qty,0),
      clinker_daily_target_qty = coalesce(p_clinker_daily_target_qty,0),
      daily_target_qty = coalesce(p_cement_daily_target_qty,0) + coalesce(p_clinker_daily_target_qty,0),
      automatic_enabled = coalesce(p_automatic_enabled,true),
      updated_by = (select auth.uid()),
      updated_at = now()
  where id;
end
$function$;

CREATE OR REPLACE FUNCTION public.get_under_loading_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  result jsonb;
BEGIN
  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Select a report date';
  END IF;

  PERFORM private.assert_viewer_date_access(p_date);

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_active
      AND role IN ('viewer', 'admin')
  ) THEN
    RAISE EXCEPTION 'Viewer or administrator access required';
  END IF;

  -- Under Loading is a current snapshot, not a historical cumulative ledger.
  -- The newest report_date in allocated lines represents the latest uploaded
  -- Under Loading file. All older allocated snapshots are treated as loaded/
  -- invoiced and are deliberately excluded.
  WITH latest_file AS (
    SELECT max(report_date) AS report_date
    FROM private.report_saved_lines
    WHERE kind = 'allocated'
  ),
  latest_allocations AS (
    SELECT
      COALESCE(NULLIF(upper(btrim(state_name)), ''), 'STATE NOT AVAILABLE') AS state_name,
      COALESCE(NULLIF(upper(btrim(district_name)), ''), 'DISTRICT NOT AVAILABLE') AS district_name,
      COALESCE(NULLIF(btrim(order_no), ''), NULLIF(btrim(source_ref), ''), 'ORDER NOT AVAILABLE') AS order_no,
      COALESCE(NULLIF(upper(btrim(customer_name)), ''), 'CUSTOMER NOT AVAILABLE') AS customer_name,
      COALESCE(NULLIF(upper(btrim(truck)), ''), NULLIF(btrim(source_ref), ''), 'TRUCK NOT AVAILABLE') AS truck_no,
      upper(btrim(product_code)) AS product_code,
      qty
    FROM private.report_saved_lines
    WHERE kind = 'allocated'
      AND report_date = (SELECT report_date FROM latest_file)
  )
  SELECT jsonb_build_object(
    'report_date', p_date,
    'rows', COALESCE(
      jsonb_agg(to_jsonb(x) ORDER BY x.state_name, x.district_name, x.order_no, x.customer_name, x.truck_no),
      '[]'::jsonb
    )
  )
  INTO result
  FROM (
    SELECT
      state_name,
      district_name,
      order_no,
      customer_name,
      truck_no,
      COALESCE(sum(qty) FILTER (WHERE product_code IN ('CLN', 'CLINKER')), 0) AS clinker,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'OPC53B'), 0) AS opc53b,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'OPC53H'), 0) AS opc53h,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'PPCB'), 0) AS ppcb,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'PPCH'), 0) AS ppch,
      COALESCE(sum(qty), 0) AS total
    FROM latest_allocations
    GROUP BY state_name, district_name, order_no, customer_name, truck_no
  ) x;

  RETURN result;
END
$function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_transaction_report(p_date_from date, p_date_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  w record;
  v_phase integer;
  i record;
  v_rows jsonb := '[]'::jsonb;
  v_invoices jsonb;
  v_candidate_keys text[];
  v_invoice_nos text[];
  v_invoice_qtys numeric[];
  v_invoice_dates date[];
  v_item_codes text[];
  v_total numeric;
  v_diff numeric;
  v_tolerance numeric;
  v_count integer;
  v_matched boolean;
  v_status text;
  v_reason text;
  v_duplicate_count integer;
  v_qty_matched_count integer:=0;
  v_invoice_missing boolean;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid transaction date range';
  end if;
  if p_date_to - p_date_from > 92 then
    raise exception 'Select a date range of 93 days or less';
  end if;
  if not exists(
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active and role in ('viewer','admin')
  ) then
    raise exception 'Viewer or administrator access required';
  end if;

  create temporary table wb_txn_used(
    line_key text primary key
  ) on commit drop;

  create temporary table wb_txn_result(
    seq bigint generated always as identity primary key,
    wb_line_key text unique not null,
    match_level integer not null,
    payload jsonb not null
  ) on commit drop;


  -- Keep uploaded records intact. Select the newest copy only when the full
  -- operational identity agrees and copies are at most one day apart.
  create temporary table wb_txn_canonical on commit drop as
  with raw as (
    select *, lag(second_date) over(
      partition by pass_no,vehicle_no,rf_code,material,dc_no,dc_qty,first_weight,first_time,second_weight,second_time,net_weight,(second_date-first_date)
      order by second_date,uploaded_at,line_key
    ) as previous_date
    from private.weighbridge_completed
    where second_date between p_date_from-1 and p_date_to+1
      and upper(btrim(weigh_type)) in ('CEMENT','CLN','CLINKER')
  ), clustered as (
    select *,sum(case when previous_date is null or second_date-previous_date>1
      or coalesce(pass_no,'')='' or first_time is null or second_time is null
      then 1 else 0 end) over(
      partition by pass_no,vehicle_no,rf_code,material,dc_no,dc_qty,first_weight,first_time,second_weight,second_time,net_weight,(second_date-first_date)
      order by second_date,uploaded_at,line_key rows unbounded preceding
    ) as copy_group from raw
  ), ranked as (
    select *,row_number() over(
      partition by pass_no,vehicle_no,rf_code,material,dc_no,dc_qty,first_weight,first_time,second_weight,second_time,net_weight,(second_date-first_date),copy_group
      order by uploaded_at desc,line_key desc
    ) as copy_rank from clustered
  )
  select * from ranked where copy_rank=1
    and second_date between p_date_from and p_date_to;
  analyze wb_txn_canonical;

  select greatest(0,count(*)-(select count(*) from pg_temp.wb_txn_canonical))
    into v_duplicate_count from private.weighbridge_completed
    where second_date between p_date_from and p_date_to
      and upper(btrim(weigh_type)) in ('CEMENT','CLN','CLINKER');

  create temporary table wb_txn_candidates on commit drop as
  select s.line_key,
    coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),''),'') as source_ref,
    case when coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),'')) is null
      then s.line_key else 'invoice:'||upper(coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),''))) end as invoice_key,
    s.qty,s.report_date,s.product_code,
    regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g') as vehicle_key,
    case when upper(btrim(s.product_code)) in ('CLN','CLINKER') then 'CLN'
      when upper(btrim(s.product_code)) like 'OPC%' or upper(btrim(s.product_code)) like 'PPC%'
        or upper(btrim(s.product_code)) in ('PPCH','PPCL','CEMENT') then 'CEMENT'
      else upper(btrim(s.product_code)) end as product_group
  from private.report_saved_lines s
  left join private.cement_dispatch_details d on d.line_key=s.line_key
  where s.kind='invoiced' and s.qty>0
    and not (upper(btrim(s.product_code)) in ('CLN','CLINKER')
      and exists(select 1 from private.clinker_dispatch_source_files f
        where s.report_date between f.period_from and f.period_to))
    and s.report_date between p_date_from-1 and p_date_to+1
    and not exists(select 1 from private.cancelled_dispatch_invoices c
      where c.invoice_no=upper(coalesce(nullif(btrim(s.source_ref),''),nullif(btrim(d.invoice_no),''),''))
    );

  insert into pg_temp.wb_txn_candidates(line_key,source_ref,invoice_key,qty,report_date,product_code,vehicle_key,product_group)
  select 'clinker-invoice:'||d.invoice_no,d.invoice_no,'invoice:'||upper(d.invoice_no),
    d.qty,d.dispatch_date,d.product_code,
    regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g'),'CLN'
  from private.clinker_dispatch_invoices d
  join private.clinker_dispatch_source_files f on f.source_key=d.source_key
  where d.dispatch_date between p_date_from-1 and p_date_to+1
    and not exists(select 1 from private.cancelled_dispatch_invoices c
      where c.invoice_no=upper(btrim(d.invoice_no)));

  create index wb_txn_candidates_vehicle_date_idx
    on wb_txn_candidates(vehicle_key,product_group,report_date);
  analyze wb_txn_candidates;

  -- Complete each stronger pass for all rows before starting a weaker pass.
  for v_phase in 1..4 loop
  for w in
    select *
    from pg_temp.wb_txn_canonical c
    where v_phase=1 or exists(select 1 from pg_temp.wb_txn_result r
      where r.wb_line_key=c.line_key and r.payload->>'remarks'='NO MATCH')
    order by second_date,second_time nulls last,pass_no,line_key
  loop
    v_candidate_keys:=array[]::text[];
    v_invoice_nos:=array[]::text[];
    v_invoice_qtys:=array[]::numeric[];
    v_invoice_dates:=array[]::date[];
    v_item_codes:=array[]::text[];
    v_total:=0;
    v_count:=0;
    v_matched:=false;

    v_reason:='';
    v_invoice_missing:=false;
    -- Search combinations rather than stopping at the first oversized invoice.
    -- Array ordering preserves the first matching candidate order.
    if v_phase<4 then
    with recursive candidates as materialized (
      select s.*,row_number() over(order by abs(s.report_date-w.second_date),
        s.report_date,s.source_ref,s.line_key)::integer as candidate_rank,
        abs(s.report_date-w.second_date) as date_distance
      from pg_temp.wb_txn_candidates s
      where (v_phase=3 or s.report_date between w.second_date-1 and w.second_date+1)
        and (v_phase=1 or s.source_ref<>'')
        and s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
        and s.vehicle_key<>''
        and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER') or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
        and s.qty<coalesce(w.net_weight,0)/0.99
        and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)
    ), combinations as (
      select array[c.candidate_rank] as ranks,array[c.invoice_key] as keys,
        array[c.source_ref] as numbers,array[c.qty] as quantities,
        array[c.report_date] as dates,array[c.product_code] as codes,
        c.qty as total,c.candidate_rank as last_rank,c.date_distance as distance
      from candidates c
      union all
      select a.ranks||c.candidate_rank,a.keys||c.invoice_key,
        a.numbers||c.source_ref,a.quantities||c.qty,a.dates||c.report_date,
        a.codes||c.product_code,a.total+c.qty,c.candidate_rank,
        a.distance+c.date_distance
      from combinations a join candidates c on c.candidate_rank>a.last_rank
      where cardinality(a.ranks)<5
        and not(c.invoice_key=any(a.keys))
        and a.total+c.qty<coalesce(w.net_weight,0)/0.99
        and abs((coalesce(w.net_weight,0)-a.total)/a.total*100)>=1
    )
    select keys,numbers,quantities,dates,codes,total
      into v_candidate_keys,v_invoice_nos,v_invoice_qtys,v_invoice_dates,v_item_codes,v_total
    from combinations
    where abs((coalesce(w.net_weight,0)-total)/total*100)<1
    order by distance,ranks
    limit 1;
    v_matched:=found;
    else
      -- Truck-only fallback is an association for review, not a quantity match.
      select array[s.invoice_key],array[s.source_ref],array[s.qty],
        array[s.report_date],array[s.product_code],s.qty
        into v_candidate_keys,v_invoice_nos,v_invoice_qtys,v_invoice_dates,v_item_codes,v_total
      from pg_temp.wb_txn_candidates s
      where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
        and s.vehicle_key<>'' and s.source_ref<>''
        and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER')
          or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
        and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)
      order by abs(s.report_date-w.second_date),s.report_date,s.source_ref,s.line_key
      limit 1;
      v_matched:=found;
    end if;
    if v_matched then
      v_diff:=coalesce(w.net_weight,0)-v_total;
      v_tolerance:=v_diff/v_total*100;
      v_invoice_missing:=exists(select 1 from unnest(v_invoice_nos) n where coalesce(n,'')='');
      if v_phase<4 then v_qty_matched_count:=v_qty_matched_count+1; end if;
    else
      if not exists(select 1 from pg_temp.wb_txn_candidates s
          where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
            and s.report_date between w.second_date-1 and w.second_date+1) then
        v_reason:='No dispatch record for this truck within +/-1 day';
      elsif not exists(select 1 from pg_temp.wb_txn_candidates s
          where s.vehicle_key=regexp_replace(upper(coalesce(w.vehicle_no,'')),'[^A-Z0-9]','','g')
            and s.report_date between w.second_date-1 and w.second_date+1
            and s.product_group=(case when upper(btrim(w.material)) in ('CLN','CLINKER') or upper(btrim(w.weigh_type)) in ('CLN','CLINKER') then 'CLN' else 'CEMENT' end)
            and not exists(select 1 from pg_temp.wb_txn_used u where u.line_key=s.invoice_key)) then
        v_reason:='Matching product invoices already assigned or unavailable';
      else
        v_reason:='Available invoice quantities do not reconcile below 1%';
      end if;
    end if;

    if v_matched then
      insert into pg_temp.wb_txn_used(line_key)
      select unnest(v_candidate_keys)
      on conflict do nothing;
      select coalesce(jsonb_agg(jsonb_build_object(
        'invoice_no',v_invoice_nos[x],
        'invoice_date',v_invoice_dates[x],
        'quantity',v_invoice_qtys[x],
        'item_code',v_item_codes[x]
      ) order by x),'[]'::jsonb)
      into v_invoices
      from generate_subscripts(v_invoice_nos,1) x;
      v_status:=case when v_phase=4 then 'TRUCK ONLY - REVIEW'
        when v_phase=3 then 'TRUCK+QTY'
        when v_invoice_missing then 'INVOICE NO MISSING'
        when abs(v_diff)<0.005 then 'MATCHED' else 'WITHIN 1%' end;
      if v_phase=3 then v_reason:='Fallback: truck and quantity below 1%; date window relaxed';
      elsif v_phase=4 then v_reason:='Fallback: truck only; invoice date and quantity require review'; end if;
      if v_invoice_missing then v_reason:='Dispatch quantity matches, but invoice number is missing from saved source data'; end if;
    else
      v_total:=0;
      v_diff:=coalesce(w.net_weight,0);
      v_tolerance:=null;
      v_invoices:='[]'::jsonb;
      v_status:='NO MATCH';
    end if;

    insert into pg_temp.wb_txn_result(wb_line_key,match_level,payload)
    values(w.line_key,v_phase,jsonb_build_object(
      'month',case when v_matched then to_char(v_invoice_dates[1],'Mon-YYYY') else '' end,
      'pass_no',w.pass_no,'rf_code',w.rf_code,'vehicle_no',w.vehicle_no,
      'dc_no',w.dc_no,'dc_date',w.dc_date,'dc_qty',w.dc_qty,
      'material',w.material,'to_place',w.to_place,'transporter',w.transporter,
      'weigh_type',w.weigh_type,'shift',w.shift,
      'first_weight',w.first_weight,'first_date',w.first_date,'first_time',w.first_time,
      'second_weight',w.second_weight,'second_date',w.second_date,'second_time',w.second_time,
      'net_weight',w.net_weight,'time_diff',w.time_diff,
      'invoice_date',case when v_matched then v_invoice_dates[1] else null end,
      'invoices',v_invoices,'total_invoice_qty',v_total,'difference_qty',v_diff,
      'tolerance_percent',v_tolerance,'remarks',v_status,'unmatched_reason',v_reason,
      'item_code',case when v_matched then v_item_codes[1] else coalesce(w.material,'') end,
      'match_method',case when not v_matched then 'UNMATCHED' when v_phase<3 then 'TRUCK_DATE_QUANTITY' when v_phase=3 then 'TRUCK_QUANTITY' else 'TRUCK_ONLY' end
    )) on conflict(wb_line_key) do update set payload=excluded.payload,match_level=excluded.match_level;
  end loop;
  end loop;

  select coalesce(jsonb_agg(payload order by seq),'[]'::jsonb)
  into v_rows
  from pg_temp.wb_txn_result;

  return jsonb_build_object(
    'date_from',p_date_from,'date_to',p_date_to,
    'tolerance_percent',1,'rows',v_rows,
    'total_count',jsonb_array_length(v_rows),
    'duplicate_rows_excluded',v_duplicate_count,'quantity_matched_count',v_qty_matched_count
  );
end
$function$;

CREATE OR REPLACE FUNCTION private.clinker_customer_report_data(p_date date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
with bounds as (
 select p_date as report_date,date_trunc('month',p_date)::date as month_start,
 make_date(extract(year from p_date)::integer-case when extract(month from p_date)<4 then 1 else 0 end,4,1) as fy_start
), lines as (
 select s.report_date as sale_date,s.qty,
 coalesce(nullif(btrim(s.customer_name),''),nullif(btrim(d.customer_name),''),exact_match.customer_name,split_match.customer_name,'Customer unspecified') as customer_name
 from private.report_saved_lines s cross join bounds b
 left join private.clinker_dispatch_invoices d on d.invoice_no=nullif(btrim(s.source_ref),'')
 left join lateral (
  select case when count(distinct upper(btrim(x.customer_name)))=1 then min(btrim(x.customer_name)) else null end as customer_name
  from private.clinker_dispatch_invoices x
  where x.dispatch_date=s.report_date and x.qty=s.qty
    and regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')=regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
    and nullif(btrim(x.customer_name),'') is not null
 ) exact_match on true
 left join lateral (
  select case when count(*)=1 then min(customer_name) else null end as customer_name
  from (
   select min(btrim(x.customer_name)) as customer_name
   from private.clinker_dispatch_invoices x
   where x.dispatch_date=s.report_date
     and regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')=regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
     and nullif(btrim(x.customer_name),'') is not null
   group by upper(btrim(x.customer_name))
   having abs(sum(x.qty)-s.qty)<0.01
  ) matched_customers
 ) split_match on true
 where s.kind='invoiced' and upper(btrim(s.product_code)) in ('CLN','CLINKER')
 and s.report_date between b.fy_start and b.report_date
 and not exists(select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=upper(btrim(coalesce(s.source_ref,''))))
), grouped as (
 select min(l.customer_name) as customer_name,
 coalesce(sum(l.qty) filter(where l.sale_date=b.report_date),0) as on_date_qty,
 coalesce(sum(l.qty) filter(where l.sale_date>=b.month_start),0) as mtd_qty,
 coalesce(sum(l.qty),0) as ytd_qty
 from lines l cross join bounds b
 group by upper(btrim(l.customer_name))
)
select jsonb_build_object('report_date',p_date,'fy_start',(select fy_start from bounds),'uom','MT',
 'rows',coalesce((select jsonb_agg(to_jsonb(g) order by customer_name) from grouped g),'[]'::jsonb),
 'totals',jsonb_build_object('on_date_qty',coalesce((select sum(on_date_qty) from grouped),0),
 'mtd_qty',coalesce((select sum(mtd_qty) from grouped),0),'ytd_qty',coalesce((select sum(ytd_qty) from grouped),0)))
$function$;

CREATE OR REPLACE FUNCTION public.get_clinker_customer_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
 perform private.assert_viewer_date_access(p_date);
 if p_date is null then raise exception 'Select a valid report date'; end if;
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
   and (p.role='admin' or (p.role='viewer' and exists(select 1 from private.viewer_report_permissions v
     where v.user_id=p.id and v.report_key='clinker_customer' and v.allowed))))
 then raise exception 'Clinker customer report permission required'; end if;
 return private.clinker_customer_report_data(p_date);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_update_viewer_v2(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb; legacy_keys jsonb;
begin
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then raise exception 'Administrator access required'; end if;
 if exists(select 1 from jsonb_array_elements_text(coalesce(p_report_keys,'[]'::jsonb)) x(key)
 where key not in ('product','under_loading','state','trade','invoice','monthly_yearly','weighbridge','scrap','scrap_invoice','weighbridge_transaction','clinker_customer','transporter_dispatch','transporter_day_wise','weighbridge_raw_material','attendance_register'))
 then raise exception 'Unsupported report permission'; end if;
 select coalesce(jsonb_agg(key),'[]'::jsonb) into legacy_keys from jsonb_array_elements_text(coalesce(p_report_keys,'[]'::jsonb)) x(key)
 where key not in ('clinker_customer','weighbridge_transaction','transporter_dispatch','transporter_day_wise','weighbridge_raw_material','attendance_register');
 result:=public.admin_update_viewer(p_user_id,p_full_name,p_is_active,legacy_keys);
 insert into private.viewer_report_permissions(user_id,report_key,allowed,updated_by)
 select p_user_id,key,true,(select auth.uid()) from jsonb_array_elements_text(coalesce(p_report_keys,'[]'::jsonb)) x(key)
 where key in ('clinker_customer','weighbridge_transaction','transporter_dispatch','transporter_day_wise','weighbridge_raw_material','attendance_register')
 on conflict(user_id,report_key) do update set allowed=true,updated_at=now(),updated_by=(select auth.uid());
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.get_transporter_dispatch_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_fy_start date; v_cement jsonb; v_clinker jsonb; v_cement_total jsonb; v_clinker_total jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
  if p_date is null then raise exception 'Select a valid report date'; end if;
  if not exists (
    select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
    and (p.role='admin' or (p.role='viewer' and exists (
      select 1 from private.viewer_report_permissions v
      where v.user_id=p.id and v.report_key='transporter_dispatch' and v.allowed
    )))
  ) then raise exception 'Transporter-wise dispatch report permission required'; end if;
  v_fy_start := make_date(case when extract(month from p_date)>=4 then extract(year from p_date)::int else extract(year from p_date)::int-1 end,4,1);
  with transporter_lookup as materialized (
    select distinct on (d.line_key) d.line_key,d.transporter_name
    from private.cement_dispatch_details d
    where d.line_key is not null and d.line_key <> ''
    order by d.line_key,d.updated_at desc nulls last
  ), source_rows as (
    select s.report_date,s.qty,coalesce(nullif(trim(c.transporter_name),''),nullif(trim(s.carrier_code),''),'Not Available') raw_transporter
    from private.report_saved_lines s left join transporter_lookup c on c.line_key=s.line_key
    where s.kind='invoiced' and upper(coalesce(s.product_code,'')) not like 'CLN%'
      and s.report_date between v_fy_start and p_date
  ), normalized as (
    select report_date,qty,case
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') then 'OWN'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') then 'PST'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') then 'PSTPL'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') then 'RVT'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') then 'SBT-K'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') then 'SBTP'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SRILALITHATRANSPORT','SLT') then 'SLT'
      else raw_transporter end transporter
    from source_rows
  ), grouped as (
    select transporter,coalesce(sum(qty) filter(where report_date=p_date),0) on_date_qty,
      coalesce(sum(qty) filter(where report_date>=date_trunc('month',p_date)::date),0) mtd_qty,
      coalesce(sum(qty),0) ytd_qty
    from normalized group by transporter
  )
  select coalesce(jsonb_agg(jsonb_build_object('transporter',transporter,'on_date_qty',on_date_qty,'mtd_qty',mtd_qty,'ytd_qty',ytd_qty) order by transporter)
       filter (where upper(btrim(transporter)) <> 'NOT AVAILABLE'),'[]'::jsonb),
    jsonb_build_object('on_date_qty',coalesce(sum(on_date_qty),0),'mtd_qty',coalesce(sum(mtd_qty),0),'ytd_qty',coalesce(sum(ytd_qty),0))
  into v_cement,v_cement_total from grouped;
  with base as (
    select s.report_date,s.qty,coalesce(nullif(trim(s.carrier_code),''),'Not Available') transporter_code
    from private.report_saved_lines s
    where s.kind='invoiced' and upper(coalesce(s.product_code,'')) like 'CLN%'
      and s.report_date between v_fy_start and p_date
  ), grouped as (
    select transporter_code,coalesce(sum(qty) filter(where report_date=p_date),0) on_date_qty,
      coalesce(sum(qty) filter(where report_date>=date_trunc('month',p_date)::date),0) mtd_qty,
      coalesce(sum(qty),0) ytd_qty from base group by transporter_code
  )
  select coalesce(jsonb_agg(jsonb_build_object('transporter_code',transporter_code,'on_date_qty',on_date_qty,'mtd_qty',mtd_qty,'ytd_qty',ytd_qty) order by transporter_code)
       filter (where upper(btrim(transporter_code)) <> 'NOT AVAILABLE'),'[]'::jsonb),
    jsonb_build_object('on_date_qty',coalesce(sum(on_date_qty),0),'mtd_qty',coalesce(sum(mtd_qty),0),'ytd_qty',coalesce(sum(ytd_qty),0))
  into v_clinker,v_clinker_total from grouped;
  return jsonb_build_object('report_date',p_date,'fy_start',v_fy_start,'cement_rows',v_cement,'cement_totals',v_cement_total,'clinker_rows',v_clinker,'clinker_totals',v_clinker_total);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_weighbridge_raw_material_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date, p_pass_no text DEFAULT ''::text, p_rf_code text DEFAULT ''::text, p_vehicle_no text DEFAULT ''::text, p_dc_no text DEFAULT ''::text, p_material text DEFAULT ''::text, p_supplier text DEFAULT ''::text, p_transporter text DEFAULT ''::text, p_shift text DEFAULT ''::text, p_limit integer DEFAULT 1000)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_limit integer; v_count integer; v_rows jsonb;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then select date_from,date_to into p_date_from,p_date_to from private.apply_viewer_date_range(p_date_from,p_date_to); end if;
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('viewer','admin'))
 then raise exception 'Viewer or administrator access required'; end if;
 if p_date_from is null and p_date_to is null then raise exception 'Select a from date or to date'; end if;
 if p_date_from is not null and p_date_to is not null and p_date_from>p_date_to then raise exception 'From date must be before To date'; end if;
 if p_date_from is not null and p_date_to is not null and p_date_to-p_date_from>365 then raise exception 'Select a date range of 366 days or less'; end if;
 v_limit:=least(greatest(coalesce(p_limit,1000),1),2000);
 select count(*) into v_count from private.weighbridge_completed w
 where upper(btrim(coalesce(w.weigh_type,'')))='EXTERNAL'
 and w.first_weight is not null and w.first_date is not null and w.first_time is not null
 and w.second_weight is not null and w.second_date is not null and w.second_time is not null
 and w.net_weight is not null
 and (p_date_from is null or w.second_date>=p_date_from) and (p_date_to is null or w.second_date<=p_date_to)
 and (coalesce(p_pass_no,'')='' or w.pass_no ilike '%'||p_pass_no||'%')
 and (coalesce(p_rf_code,'')='' or w.rf_code ilike '%'||p_rf_code||'%')
 and (coalesce(p_vehicle_no,'')='' or w.vehicle_no ilike '%'||p_vehicle_no||'%')
 and (coalesce(p_dc_no,'')='' or w.dc_no ilike '%'||p_dc_no||'%')
 and (coalesce(p_material,'')='' or w.material ilike '%'||p_material||'%')
 and (coalesce(p_supplier,'')='' or w.supplier ilike '%'||p_supplier||'%')
 and (coalesce(p_transporter,'')='' or w.transporter ilike '%'||p_transporter||'%')
 and (coalesce(p_shift,'')='' or w.shift ilike '%'||p_shift||'%');
 select coalesce(jsonb_agg(to_jsonb(x) order by x.second_date,x.second_time,x.pass_no),'[]'::jsonb)
 into v_rows from (
 select w.pass_no,w.rf_code,w.vehicle_no,w.dc_no,to_char(w.dc_date,'DD-MM-YYYY') dc_date,
 w.dc_qty,w.material,w.supplier,w.from_place,w.to_place,w.transporter,w.shift,
 w.first_weight,to_char(w.first_date,'DD-MM-YYYY') first_date,to_char(w.first_time,'HH24:MI:SS') first_time,
 w.second_weight,to_char(w.second_date,'DD-MM-YYYY') second_date,to_char(w.second_time,'HH24:MI:SS') second_time,
 w.net_weight,w.time_diff,w.weigh_type,w.second_date sort_date,w.second_time sort_time
 from private.weighbridge_completed w
 where upper(btrim(coalesce(w.weigh_type,'')))='EXTERNAL'
 and w.first_weight is not null and w.first_date is not null and w.first_time is not null
 and w.second_weight is not null and w.second_date is not null and w.second_time is not null and w.net_weight is not null
 and (p_date_from is null or w.second_date>=p_date_from) and (p_date_to is null or w.second_date<=p_date_to)
 and (coalesce(p_pass_no,'')='' or w.pass_no ilike '%'||p_pass_no||'%')
 and (coalesce(p_rf_code,'')='' or w.rf_code ilike '%'||p_rf_code||'%')
 and (coalesce(p_vehicle_no,'')='' or w.vehicle_no ilike '%'||p_vehicle_no||'%')
 and (coalesce(p_dc_no,'')='' or w.dc_no ilike '%'||p_dc_no||'%')
 and (coalesce(p_material,'')='' or w.material ilike '%'||p_material||'%')
 and (coalesce(p_supplier,'')='' or w.supplier ilike '%'||p_supplier||'%')
 and (coalesce(p_transporter,'')='' or w.transporter ilike '%'||p_transporter||'%')
 and (coalesce(p_shift,'')='' or w.shift ilike '%'||p_shift||'%')
 order by w.second_date,w.second_time,w.pass_no limit v_limit
 ) x;
 return jsonb_build_object('total_count',v_count,'limit',v_limit,'rows',v_rows);
end $function$;

CREATE OR REPLACE FUNCTION public.get_transporter_day_wise_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_products jsonb; v_rows jsonb; v_totals jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
 if p_date is null then raise exception 'Select a valid report date'; end if;
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
   and (p.role='admin' or exists(select 1 from private.viewer_report_permissions v where v.user_id=p.id and v.report_key='transporter_day_wise' and v.allowed)))
 then raise exception 'Transporter day-wise report permission required'; end if;
 with source_rows as (
   select s.product_code,
     coalesce(nullif(trim(s.product_name),''),nullif(trim(s.product_code),''),'Unknown Product') product_name,
     coalesce(nullif(trim(s.state_name),''),nullif(trim(dl.state_name),''),nullif(trim(di.state_name),''),'Not Available') state_name,
     coalesce(nullif(trim(s.district_name),''),nullif(trim(dl.district_name),''),nullif(trim(di.district_name),''),'Not Available') district_name,
     case when upper(coalesce(s.product_code,'')) like 'CLN%'
       then coalesce(nullif(trim(s.carrier_code),''),'Not Available')
       else coalesce(nullif(trim(dl.transporter_name),''),nullif(trim(di.transporter_name),''),nullif(trim(s.carrier_code),''),'Not Available') end raw_transporter,
     s.qty, case when upper(coalesce(s.product_code,'')) like 'CLN%' then 'CLINKER' else 'CEMENT' end category
   from private.report_saved_lines s
   left join lateral (
     select d.invoice_no,d.transporter_name,d.state_name,d.district_name
     from private.cement_dispatch_details d
     where d.line_key=s.line_key and d.line_key <> ''
     order by d.updated_at desc nulls last limit 1
   ) dl on true
   left join lateral (
     select d.transporter_name,d.state_name,d.district_name
     from private.cement_dispatch_details d
     where dl.invoice_no is null and d.invoice_no=s.source_ref
     limit 1
   ) di on true
   where s.kind='invoiced' and s.report_date=p_date
 ), normalized as (
   select product_code,product_name,state_name,district_name,qty,category,
     case
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') then 'OWN'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') then 'PST'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') then 'PSTPL'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') then 'RVT'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') then 'SBT-K'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') then 'SBTP'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SRILALITHATRANSPORT','SLT') then 'SLT'
       else raw_transporter end transporter
   from source_rows
 ), product_list as (
   select distinct product_code,product_name from normalized where category='CEMENT'
 ), row_matrix as (
   select state_name,district_name,transporter,
     coalesce(jsonb_object_agg(product_code,qty_sum) filter(where category='CEMENT'),'{}'::jsonb) cement_quantities,
     coalesce(sum(qty_sum) filter(where category='CEMENT'),0) cement_total,
     coalesce(sum(qty_sum) filter(where category='CLINKER'),0) clinker_qty
   from (select state_name,district_name,transporter,category,product_code,sum(qty) qty_sum
         from normalized where upper(btrim(transporter))<>'NOT AVAILABLE'
         group by state_name,district_name,transporter,category,product_code) x
   group by state_name,district_name,transporter
 )
 select
  (select coalesce(jsonb_agg(jsonb_build_object('product_code',product_code,'product_name',product_name) order by product_code),'[]'::jsonb) from product_list),
  coalesce((select jsonb_agg(jsonb_build_object('state',state_name,'district',district_name,'transporter',transporter,'cement_quantities',cement_quantities,'cement_total',cement_total,'clinker_qty',clinker_qty) order by state_name,district_name,transporter) from row_matrix),'[]'::jsonb),
  (select jsonb_build_object('cement_total',coalesce(sum(qty) filter(where category='CEMENT'),0),'clinker_total',coalesce(sum(qty) filter(where category='CLINKER'),0)) from normalized)
 into v_products,v_rows,v_totals;
 return jsonb_build_object('report_date',p_date,'products',v_products,'rows',v_rows,'totals',v_totals);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_update_viewer_access_v3(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb, p_date_access text, p_allow_whatsapp boolean, p_allow_csv boolean, p_custom_from_date date DEFAULT NULL::date, p_custom_to_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare result jsonb;
begin
 if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role='admin') then raise exception 'Administrator access required'; end if;
 if p_date_access not in ('current_day','last_2_days','last_7_days','last_30_days','custom_range','all_dates') then raise exception 'Invalid date access option'; end if;
 if p_date_access='custom_range' and (p_custom_from_date is null or p_custom_to_date is null) then raise exception 'Select both Custom From and To dates'; end if;
 if p_date_access='custom_range' and p_custom_from_date>p_custom_to_date then raise exception 'Custom From date must be before To date'; end if;
 result:=public.admin_update_viewer_v2(p_user_id,p_full_name,p_is_active,p_report_keys);
 insert into private.viewer_app_permissions(user_id,date_access,allow_whatsapp,allow_csv,custom_from_date,custom_to_date,updated_by,updated_at)
 values(p_user_id,p_date_access,coalesce(p_allow_whatsapp,true),coalesce(p_allow_csv,true),p_custom_from_date,p_custom_to_date,(select auth.uid()),now())
 on conflict(user_id) do update set date_access=excluded.date_access,allow_whatsapp=excluded.allow_whatsapp,allow_csv=excluded.allow_csv,
 custom_from_date=excluded.custom_from_date,custom_to_date=excluded.custom_to_date,updated_by=excluded.updated_by,updated_at=now();
 return result || jsonb_build_object('success',true);
end $function$;

CREATE OR REPLACE FUNCTION private.viewer_date_bounds()
 RETURNS TABLE(min_date date, max_date date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare mode text; from_d date; to_d date; today_d date := (now() at time zone 'Asia/Kolkata')::date;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role='viewer') then
   return query select null::date,null::date; return;
 end if;
 select a.date_access,a.custom_from_date,a.custom_to_date into mode,from_d,to_d
 from private.viewer_app_permissions a where a.user_id=(select auth.uid());
 mode:=coalesce(mode,'all_dates');
 if mode='current_day' then return query select today_d,today_d;
 elsif mode='last_2_days' then return query select today_d-1,today_d;
 elsif mode='last_7_days' then return query select today_d-6,today_d;
 elsif mode='last_30_days' then return query select today_d-29,today_d;
 elsif mode='custom_range' then return query select from_d,to_d;
 else return query select null::date,null::date;
 end if;
end
$function$;

CREATE OR REPLACE FUNCTION private.assert_viewer_date_access(p_date date)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare bounds record;
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role in ('admin','viewer')
  ) then
    raise exception 'Active viewer or administrator access required';
  end if;

  if exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin') then
    return;
  end if;

  perform private.assert_viewer_device_session();

  if p_date is null then
    raise exception 'Select a valid report date';
  end if;

  select * into bounds from private.viewer_date_bounds();
  if (bounds.min_date is not null and p_date < bounds.min_date)
     or (bounds.max_date is not null and p_date > bounds.max_date) then
    raise exception 'Requested date is outside the date access assigned by the administrator';
  end if;
end
$function$;

CREATE OR REPLACE FUNCTION private.apply_viewer_date_range(p_date_from date, p_date_to date)
 RETURNS TABLE(date_from date, date_to date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare bounds record; is_admin boolean; mode text;
begin
 select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role='admin') into is_admin;
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('admin','viewer')) then
   raise exception 'Active viewer or administrator access required';
 end if;
 if is_admin then return query select p_date_from,p_date_to; return; end if;
 select coalesce(a.date_access,'all_dates') into mode from private.viewer_app_permissions a where a.user_id=(select auth.uid());
 mode:=coalesce(mode,'all_dates');
 if mode='all_dates' and p_date_from is null and p_date_to is null then return query select null::date,null::date; return; end if;
 select * into bounds from private.viewer_date_bounds();
 if p_date_from is null or p_date_to is null then raise exception 'A From date and To date are required for this report'; end if;
 if p_date_from>p_date_to then raise exception 'From date must be before To date'; end if;
 if (bounds.min_date is not null and p_date_from<bounds.min_date) or (bounds.max_date is not null and p_date_to>bounds.max_date) then
   raise exception 'Requested date range is outside the date access assigned by the administrator';
 end if;
 return query select p_date_from,p_date_to;
end
$function$;

CREATE OR REPLACE FUNCTION private.assert_viewer_month_access(p_month date)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare bounds record; month_start date; month_end date;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('admin','viewer')) then
  raise exception 'Active viewer or administrator access required';
 end if;
 if exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin') then return; end if;
 if p_month is null then raise exception 'Select a valid report month'; end if;
 select * into bounds from private.viewer_date_bounds();
 month_start:=date_trunc('month',p_month)::date;
 month_end:=(month_start+interval '1 month-1 day')::date;
 if (bounds.min_date is not null and month_start<bounds.min_date) or (bounds.max_date is not null and month_end>bounds.max_date) then
  raise exception 'This monthly report requires date access covering the full month';
 end if;
end
$function$;

CREATE OR REPLACE FUNCTION private.assert_viewer_device_session()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
  -- Device/session binding intentionally disabled. Active account authorization
  -- and per-user report/date permissions remain enforced by the calling functions.
  return;
end
$function$;

CREATE OR REPLACE FUNCTION public.release_my_viewer_device()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_session_id uuid;
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'viewer'
  ) then
    return;
  end if;

  v_session_id := nullif((select auth.jwt())->>'session_id', '')::uuid;
  if v_session_id is not null then
    delete from private.viewer_device_sessions
    where user_id = (select auth.uid()) and session_id = v_session_id;
  end if;
end
$function$;

CREATE OR REPLACE FUNCTION public.admin_reset_viewer_device(p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  ) then
    raise exception 'Active administrator access required';
  end if;

  delete from private.viewer_device_sessions s
  using public.profiles target
  where s.user_id = target.id and target.id = p_user_id and target.role = 'viewer';

  return found;
end
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_packing_bags()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active
      and role = 'admin'
  );
$function$;

CREATE OR REPLACE FUNCTION public.save_packing_bag_type(p_code text, p_name text, p_product_codes text[], p_sales_channels text[], p_bags_per_mt numeric DEFAULT 20, p_damage_rate numeric DEFAULT 0.0004, p_sort_order integer DEFAULT 100)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_id uuid;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  if nullif(btrim(p_code),'') is null or nullif(btrim(p_name),'') is null then
    raise exception 'Bag code and name are required';
  end if;
  if p_bags_per_mt is null or p_bags_per_mt <= 0 then raise exception 'Bags per MT must be greater than zero'; end if;
  if p_damage_rate is null or p_damage_rate < 0 or p_damage_rate > 0.05 then raise exception 'Invalid damage rate'; end if;
  insert into public.packing_bag_types(code,name,product_codes,sales_channels,bags_per_mt,damage_rate,sort_order)
  values (upper(btrim(p_code)),btrim(p_name),coalesce(p_product_codes,'{}'),coalesce(p_sales_channels,'{}'),p_bags_per_mt,p_damage_rate,coalesce(p_sort_order,100))
  on conflict(code) do update set name=excluded.name,product_codes=excluded.product_codes,
    sales_channels=excluded.sales_channels,bags_per_mt=excluded.bags_per_mt,
    damage_rate=excluded.damage_rate,sort_order=excluded.sort_order,is_active=true,updated_at=now()
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_packing_bag_opening_balance(p_bag_type_id uuid, p_financial_year_start date, p_quantity numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_id uuid;
begin
  if not private.is_admin() then raise exception 'Administrator access required'; end if;
  if p_financial_year_start is null or extract(month from p_financial_year_start) <> 4
     or extract(day from p_financial_year_start) <> 1 then
    raise exception 'Opening balance date must be 1 April of the financial year';
  end if;
  if p_quantity is null or p_quantity < 0 then raise exception 'Opening balance cannot be negative'; end if;
  insert into public.packing_bag_opening_balances(bag_type_id,financial_year_start,quantity,created_by)
  values (p_bag_type_id,p_financial_year_start,p_quantity,auth.uid())
  on conflict(bag_type_id,financial_year_start) do update
    set quantity=excluded.quantity,updated_at=now()
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_packing_bag_receipts(p_entries jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_added integer := 0;
  v_count integer := 0;
begin
  if not private.can_manage_packing_bags() then
    raise exception 'Only an active admin can enter packing bag receipts';
  end if;

  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Receipt entries must be a JSON array';
  end if;
  if jsonb_array_length(p_entries) = 0 then
    raise exception 'At least one receipt entry is required';
  end if;
  if jsonb_array_length(p_entries) > 2000 then
    raise exception 'Maximum 2000 receipt rows per upload';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_entries) as x(bag_type_id uuid, receipt_date date, quantity numeric)
    where bag_type_id is null or receipt_date is null or quantity is null or quantity <= 0
  ) then
    raise exception 'Each receipt requires a bag type, date and positive quantity';
  end if;

  select count(*) into v_count
  from jsonb_to_recordset(p_entries) as x(bag_type_id uuid, receipt_date date, quantity numeric)
  left join public.packing_bag_types b on b.id = x.bag_type_id and b.is_active
  where b.id is null;

  if v_count > 0 then
    raise exception 'One or more bag types are invalid or inactive';
  end if;

  insert into public.packing_bag_receipts
    (bag_type_id, receipt_date, quantity, source_ref, remarks, created_by)
  select
    x.bag_type_id, x.receipt_date, x.quantity,
    nullif(btrim(x.source_ref), ''), nullif(btrim(x.remarks), ''), auth.uid()
  from jsonb_to_recordset(p_entries) as x(
    bag_type_id uuid, receipt_date date, quantity numeric, source_ref text, remarks text
  )
  on conflict (bag_type_id, receipt_date, source_ref)
    where source_ref is not null do nothing;

  get diagnostics v_added = row_count;
  return jsonb_build_object('inserted', v_added, 'submitted', jsonb_array_length(p_entries));
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_bag_stock_statement(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_fy_start date;
  v_month_start date;
  v_anchor_date date;
  v_result jsonb;
begin
  if p_date is null then
    raise exception 'Select a report date';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and role in ('admin','viewer','uploader','dispatch_uploader')
  ) then
    raise exception 'Authorized packing bag access required';
  end if;

  v_fy_start := make_date(
    extract(year from p_date)::integer
      - case when extract(month from p_date) < 4 then 1 else 0 end,
    4, 1
  );
  v_month_start := date_trunc('month', p_date)::date;
  select min(as_of_date) into v_anchor_date
  from private.packing_bag_stock_baselines;

  if v_anchor_date is not null and p_date >= v_anchor_date then
    if p_date = v_anchor_date then
      with historical_upload as (
        select u.bag_type_id, count(*) as upload_count,
          (count(distinct u.usage_date) = (v_anchor_date-v_fy_start+1)) as is_complete,
          sum(u.consumption_qty) filter(where u.usage_date<p_date) as consumption_before,
          sum(u.consumption_qty) filter(where u.usage_date=p_date) as consumption_od,
          sum(u.consumption_qty) filter(where u.usage_date between v_month_start and p_date) as consumption_mtd,
          sum(u.consumption_qty) as consumption_ytd,
          sum(u.damages_qty) filter(where u.usage_date<p_date) as damages_before,
          sum(u.damages_qty) filter(where u.usage_date=p_date) as damages_od,
          sum(u.damages_qty) filter(where u.usage_date between v_month_start and p_date) as damages_mtd,
          sum(u.damages_qty) as damages_ytd
        from public.packing_bag_usage_uploads u
        where u.usage_date between v_fy_start and v_anchor_date
        group by u.bag_type_id
      ),
      rows as (
        select b.id, b.code, b.name, b.uom, b.sort_order,
               coalesce(o.quantity,0)+s.receipts_ytd-s.receipts_od
                    -coalesce(h.consumption_before,0)-coalesce(h.damages_before,0) as opening_balance,
               s.receipts_od, s.receipts_mtd, s.receipts_ytd,
               coalesce(h.consumption_od,0) as consumption_od,
               coalesce(h.consumption_mtd,0) as consumption_mtd,
               coalesce(h.consumption_ytd,0) as consumption_ytd,
               coalesce(h.damages_od,0) as damages_od,
               coalesce(h.damages_mtd,0) as damages_mtd,
               coalesce(h.damages_ytd,0) as damages_ytd,
               coalesce(o.quantity,0)+s.receipts_ytd
                    -coalesce(h.consumption_ytd,0)-coalesce(h.damages_ytd,0) as closing_balance,
               true as opening_balance_set
        from public.packing_bag_types b
        join private.packing_bag_stock_baselines s on s.bag_type_id=b.id
        left join historical_upload h on h.bag_type_id=b.id
        left join public.packing_bag_opening_balances o
          on o.bag_type_id=b.id and o.financial_year_start=v_fy_start
        where b.is_active
      )
      select jsonb_build_object(
        'report_date', p_date,
        'financial_year_start', v_fy_start,
        'month_start', v_month_start,
        'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order,x.name) from rows x),'[]'::jsonb),
        'totals', (select jsonb_build_object(
          'opening_balance',sum(opening_balance),'receipts_od',sum(receipts_od),
          'receipts_mtd',sum(receipts_mtd),'receipts_ytd',sum(receipts_ytd),
          'consumption_od',sum(consumption_od),'consumption_mtd',sum(consumption_mtd),
          'consumption_ytd',sum(consumption_ytd),'damages_od',sum(damages_od),
          'damages_mtd',sum(damages_mtd),'damages_ytd',sum(damages_ytd),
          'closing_balance',sum(closing_balance)) from rows)
      ) into v_result;
      return v_result;
    end if;

    with dispatch_daily as (
      select d.bag_type_id as id, d.usage_date as report_date,
             d.consumption_qty as consumption, d.damages_qty as damages
      from private.packing_bag_usage_daily(v_anchor_date+1,p_date) d
    ),
    historical_upload as (
      select u.bag_type_id as id, count(*) as upload_count,
        (count(distinct u.usage_date) = (v_anchor_date-v_fy_start+1)) as is_complete,
        sum(u.consumption_qty) as consumption_ytd,
        sum(u.damages_qty) as damages_ytd,
        sum(u.consumption_qty) filter(where u.usage_date>=v_month_start) as consumption_mtd,
        sum(u.damages_qty) filter(where u.usage_date>=v_month_start) as damages_mtd
      from public.packing_bag_usage_uploads u
      where u.usage_date between v_fy_start and v_anchor_date
      group by u.bag_type_id
    ),
    receipt_daily as (
      select b.id,r.receipt_date,sum(r.quantity) as receipts
      from public.packing_bag_types b
      join public.packing_bag_receipts r
        on r.bag_type_id=b.id
       and r.receipt_date > v_anchor_date
       and r.receipt_date <= p_date
      where b.is_active
      group by b.id,r.receipt_date
    ),
    per_type as (
      select b.id,b.code,b.name,b.uom,b.sort_order,
        coalesce(o.quantity,0)+s.receipts_ytd-coalesce(h.consumption_ytd,0)-coalesce(h.damages_ytd,0) as anchor_closing,
        s.receipts_mtd as anchor_receipts_mtd,
        s.receipts_ytd as anchor_receipts_ytd,
        coalesce(h.consumption_mtd,0) as anchor_consumption_mtd,
        coalesce(h.consumption_ytd,0) as anchor_consumption_ytd,
        coalesce(h.damages_mtd,0) as anchor_damages_mtd,
        coalesce(h.damages_ytd,0) as anchor_damages_ytd,
        coalesce((select sum(x.consumption) from dispatch_daily x where x.id=b.id and x.report_date=p_date),0) as consumption_od,
        coalesce((select sum(x.damages) from dispatch_daily x where x.id=b.id and x.report_date=p_date),0) as damages_od,
        coalesce((select sum(x.receipts) from receipt_daily x where x.id=b.id and x.receipt_date=p_date),0) as receipts_od,
        coalesce((select sum(x.consumption) from dispatch_daily x where x.id=b.id and x.report_date >= greatest(v_month_start,v_anchor_date+1) and x.report_date<=p_date),0) as post_month_consumption,
        coalesce((select sum(x.damages) from dispatch_daily x where x.id=b.id and x.report_date >= greatest(v_month_start,v_anchor_date+1) and x.report_date<=p_date),0) as post_month_damages,
        coalesce((select sum(x.receipts) from receipt_daily x where x.id=b.id and x.receipt_date >= greatest(v_month_start,v_anchor_date+1) and x.receipt_date<=p_date),0) as post_month_receipts,
        coalesce((select sum(x.consumption) from dispatch_daily x where x.id=b.id),0) as post_ytd_consumption,
        coalesce((select sum(x.damages) from dispatch_daily x where x.id=b.id),0) as post_ytd_damages,
        coalesce((select sum(x.receipts) from receipt_daily x where x.id=b.id),0) as post_ytd_receipts,
        coalesce((select sum(x.consumption) from dispatch_daily x where x.id=b.id and x.report_date<p_date),0) as consumption_before,
        coalesce((select sum(x.damages) from dispatch_daily x where x.id=b.id and x.report_date<p_date),0) as damages_before,
        coalesce((select sum(x.receipts) from receipt_daily x where x.id=b.id and x.receipt_date<p_date),0) as receipts_before,
        b.damage_rate
      from public.packing_bag_types b
      join private.packing_bag_stock_baselines s on s.bag_type_id=b.id
      left join historical_upload h on h.id=b.id
      left join public.packing_bag_opening_balances o
        on o.bag_type_id=b.id and o.financial_year_start=v_fy_start
      where b.is_active
    ),
    rows as (
      select id,code,name,uom,sort_order,
        anchor_closing+receipts_before-consumption_before-damages_before as opening_balance,
        receipts_od,
        case when v_month_start<=v_anchor_date then anchor_receipts_mtd+post_month_receipts else post_month_receipts end as receipts_mtd,
        anchor_receipts_ytd+post_ytd_receipts as receipts_ytd,
        consumption_od,
        case when v_month_start<=v_anchor_date then anchor_consumption_mtd+post_month_consumption else post_month_consumption end as consumption_mtd,
        anchor_consumption_ytd+post_ytd_consumption as consumption_ytd,
        damages_od,
        case when v_month_start<=v_anchor_date then anchor_damages_mtd+post_month_damages else post_month_damages end as damages_mtd,
        anchor_damages_ytd+post_ytd_damages as damages_ytd,
        anchor_closing+post_ytd_receipts-post_ytd_consumption-post_ytd_damages as closing_balance,
        true as opening_balance_set
      from per_type
    )
    select jsonb_build_object(
      'report_date',p_date,
      'financial_year_start',v_fy_start,
      'month_start',v_month_start,
      'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order,x.name) from rows x),'[]'::jsonb),
      'totals',(select jsonb_build_object(
        'opening_balance',sum(opening_balance),'receipts_od',sum(receipts_od),
        'receipts_mtd',sum(receipts_mtd),'receipts_ytd',sum(receipts_ytd),
        'consumption_od',sum(consumption_od),'consumption_mtd',sum(consumption_mtd),
        'consumption_ytd',sum(consumption_ytd),'damages_od',sum(damages_od),
        'damages_mtd',sum(damages_mtd),'damages_ytd',sum(damages_ytd),
        'closing_balance',sum(closing_balance)) from rows)
    ) into v_result;
    return v_result;
  end if;

  with dispatch_by_type as (
    select b.id,
      coalesce(sum(d.consumption_qty) filter(where d.usage_date=p_date),0) as consumption_od,
      coalesce(sum(d.consumption_qty) filter(where d.usage_date between v_month_start and p_date),0) as consumption_mtd,
      coalesce(sum(d.consumption_qty) filter(where d.usage_date between v_fy_start and p_date),0) as consumption_ytd,
      coalesce(sum(d.consumption_qty) filter(where d.usage_date>=v_fy_start and d.usage_date<p_date),0) as consumption_before_date,
      coalesce(sum(d.damages_qty) filter(where d.usage_date=p_date),0) as damages_od,
      coalesce(sum(d.damages_qty) filter(where d.usage_date between v_month_start and p_date),0) as damages_mtd,
      coalesce(sum(d.damages_qty) filter(where d.usage_date between v_fy_start and p_date),0) as damages_ytd,
      coalesce(sum(d.damages_qty) filter(where d.usage_date>=v_fy_start and d.usage_date<p_date),0) as damages_before_date
    from public.packing_bag_types b
    left join private.packing_bag_usage_daily(v_fy_start,p_date) d on d.bag_type_id=b.id
    where b.is_active
    group by b.id
  ),
  receipt_by_type as (
    select b.id,
      coalesce(sum(r.quantity) filter(where r.receipt_date=p_date),0) as receipts_od,
      coalesce(sum(r.quantity) filter(where r.receipt_date between v_month_start and p_date),0) as receipts_mtd,
      coalesce(sum(r.quantity) filter(where r.receipt_date between v_fy_start and p_date),0) as receipts_ytd,
      coalesce(sum(r.quantity) filter(where r.receipt_date>=v_fy_start and r.receipt_date<p_date),0) as receipts_before_date
    from public.packing_bag_types b
    left join public.packing_bag_receipts r
      on r.bag_type_id=b.id and r.receipt_date between v_fy_start and p_date
    where b.is_active
    group by b.id
  ),
  opening_by_type as (
    select o.bag_type_id,o.quantity
    from public.packing_bag_opening_balances o
    where o.financial_year_start=v_fy_start
  ),
  rows as (
    select b.id,b.code,b.name,b.uom,b.sort_order,
      case when o.quantity is not null then o.quantity+coalesce(r.receipts_before_date,0)
        -coalesce(d.consumption_before_date,0)-coalesce(d.damages_before_date,0) end as opening_balance,
      coalesce(r.receipts_od,0) as receipts_od,
      coalesce(r.receipts_mtd,0) as receipts_mtd,
      coalesce(r.receipts_ytd,0) as receipts_ytd,
      coalesce(d.consumption_od,0) as consumption_od,
      coalesce(d.consumption_mtd,0) as consumption_mtd,
      coalesce(d.consumption_ytd,0) as consumption_ytd,
      coalesce(d.damages_od,0) as damages_od,
      coalesce(d.damages_mtd,0) as damages_mtd,
      coalesce(d.damages_ytd,0) as damages_ytd,
      case when o.quantity is not null then o.quantity+coalesce(r.receipts_ytd,0)
        -coalesce(d.consumption_ytd,0)-coalesce(d.damages_ytd,0) end as closing_balance,
      (o.quantity is not null) as opening_balance_set
    from public.packing_bag_types b
    left join dispatch_by_type d on d.id=b.id
    left join receipt_by_type r on r.id=b.id
    left join opening_by_type o on o.bag_type_id=b.id
    where b.is_active
  )
  select jsonb_build_object(
    'report_date',p_date,
    'financial_year_start',v_fy_start,
    'month_start',v_month_start,
    'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order,x.name) from rows x),'[]'::jsonb),
    'totals',(select jsonb_build_object(
      'opening_balance',case when bool_and(opening_balance_set) then coalesce(sum(opening_balance),0) else null end,
      'receipts_od',coalesce(sum(receipts_od),0),'receipts_mtd',coalesce(sum(receipts_mtd),0),
      'receipts_ytd',coalesce(sum(receipts_ytd),0),'consumption_od',coalesce(sum(consumption_od),0),
      'consumption_mtd',coalesce(sum(consumption_mtd),0),'consumption_ytd',coalesce(sum(consumption_ytd),0),
      'damages_od',coalesce(sum(damages_od),0),'damages_mtd',coalesce(sum(damages_mtd),0),
      'damages_ytd',coalesce(sum(damages_ytd),0),
      'closing_balance',case when bool_and(opening_balance_set) then coalesce(sum(closing_balance),0) else null end
    ) from rows)
  ) into v_result;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_app_login_failure(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare v_result jsonb;
begin
  insert into public.app_login_security(user_id, failed_attempts, is_locked, updated_at)
  values (p_user_id, 1, false, now())
  on conflict (user_id) do update
    set failed_attempts = least(public.app_login_security.failed_attempts + 1, 5),
        is_locked = (public.app_login_security.failed_attempts + 1 >= 5),
        updated_at = now()
  returning jsonb_build_object('failed_attempts', failed_attempts, 'is_locked', is_locked)
  into v_result;
  return v_result;
end
$function$;

CREATE OR REPLACE FUNCTION public.reset_app_login_security(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  insert into public.app_login_security(user_id, failed_attempts, is_locked, updated_at)
  values (p_user_id, 0, false, now())
  on conflict (user_id) do update
    set failed_attempts = 0, is_locked = false, updated_at = now();
  return jsonb_build_object('success', true, 'failed_attempts', 0, 'is_locked', false);
end
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_plant_integrated_report(p_report_key text, p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from, date_trunc('month', current_date)::date);
  v_to date := coalesce(p_date_to, current_date);
  v_rows jsonb;
begin
  if not private.is_active_user() then
    raise exception 'Active portal account required';
  end if;
  if v_from > v_to then raise exception 'From date must not be after To date'; end if;
  if v_to - v_from > (case when p_report_key = 'daily_summary' then 2000 else 1096 end) then raise exception 'Date range exceeds the configured report limit'; end if;

  if p_report_key = 'shift_production' then
    with adjusted as (
      select x as row_data
      from jsonb_array_elements(public.get_packing_plant_stoppage_report(v_from,v_to)->'rows') x
      where coalesce(x->>'stop_number','') in ('1','')
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'business_date',(row_data->>'business_date')::date,
      'packer_code',case row_data->>'asset_name' when 'Packer 1' then 'P1' when 'Packer 2' then 'P2' when 'Packer 3' then 'P3' else 'BULK' end,
      'product_code',case when row_data->>'asset_name'='Bulk Loading' then 'Bulk Dispatch' else 'Bagged Dispatch' end,
      'production_mt',coalesce((row_data->>'day_production_mt')::numeric,0),
      'running_hours',coalesce((row_data->>'day_running_hours')::numeric,0),
      'target_tph',coalesce((row_data->>'target_tph')::numeric,0),
      'adjustment_status',row_data->>'adjustment_status'
    ) order by row_data->>'business_date',row_data->>'shift_code',row_data->>'asset_name'),'[]'::jsonb)
    into v_rows from adjusted;

  elsif p_report_key = 'daily_summary' then
    with historical_asset_day as (
      select business_date, asset_name,
        sum(production_mt)::numeric as production_mt,
        sum(running_hours)::numeric as running_hours
      from public.packing_plant_grade_performance_daily
      where business_date between v_from and least(v_to, date '2026-11-23')
      group by business_date, asset_name
    ),
    historical as (
      select business_date,
        round(sum(production_mt),2) as production_mt,
        count(*) filter(where asset_name <> 'Bulk Loading' and running_hours > 0) as active_packers,
        round(sum(running_hours),2) as running_hours,
        round(sum(greatest(0,24-running_hours)),2) as stoppage_hours
      from historical_asset_day
      group by business_date
    ),
    shift_payload as (
      select case
        when v_to >= date '2026-11-24'
          then public.get_packing_plant_stoppage_report(greatest(v_from,date '2026-11-24'),v_to)->'rows'
        else '[]'::jsonb
      end as rows
    ),
    shift_rows as (
      select x as row_data
      from shift_payload p
      cross join lateral jsonb_array_elements(coalesce(p.rows,'[]'::jsonb)) x
      where coalesce(x->>'stop_number','') in ('1','')
    ),
    shift_daily as (
      select (row_data->>'business_date')::date as business_date,
        round(sum(coalesce((row_data->>'day_production_mt')::numeric,0)),2) as production_mt,
        count(*) filter(where row_data->>'asset_name' <> 'Bulk Loading'
          and coalesce((row_data->>'day_running_hours')::numeric,0)>0) as active_packers,
        round(sum(coalesce((row_data->>'day_running_hours')::numeric,0)),2) as running_hours,
        round(sum(coalesce((row_data->>'day_stoppage_hours')::numeric,0)),2) as stoppage_hours
      from shift_rows
      group by 1
    ),
    daily as (
      select * from historical
      union all
      select * from shift_daily
    ),
    truck as (
      select business_date,sum(quantity_mt) as truck_loading_mt
      from public.pp_truck_loading
      where business_date between v_from and v_to
      group by business_date
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'business_date',d.business_date,
      'production_mt',d.production_mt,
      'active_packers',d.active_packers,
      'running_hours',d.running_hours,
      'stoppage_hours',d.stoppage_hours,
      'truck_loading_mt',coalesce(tr.truck_loading_mt,0)
    ) order by d.business_date),'[]'::jsonb)
    into v_rows
    from daily d left join truck tr using(business_date);
  elsif p_report_key = 'production_dispatch' then
    with disp as (
      select d.dispatch_date as business_date,
        case when upper(d.product_code)='OPC53B' then 'OPC53 Bulk'
             when upper(d.product_code)='OPC53H' then 'OPC53 Bag'
             when upper(d.product_code)='PPCB' then 'PPC Bulk'
             when upper(d.product_code) in ('PPCH','PPCL') then 'PPC Bag'
             else upper(d.product_code) end as product,
        sum(d.qty)::numeric(14,2) as dispatch_mt
      from private.cement_dispatch_details d
      where d.dispatch_date between v_from and v_to
        and not exists (select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)
      group by d.dispatch_date,2
      union all
      select c.dispatch_date,'Clinker'::text,sum(c.qty)::numeric(14,2)
      from private.clinker_dispatch_invoices c
      where c.dispatch_date between v_from and v_to
      group by c.dispatch_date
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'business_date',business_date,'product',product,'production_mt',dispatch_mt,
      'dispatch_mt',dispatch_mt,'difference_mt',0
    ) order by business_date,product),'[]'::jsonb)
    into v_rows from disp;
  elsif p_report_key = 'day_dispatches' then
    with dispatch_rows as (
      select d.dispatch_date,
        case when upper(d.product_code)='OPC53B' then 'OPC53 Bulk'
             when upper(d.product_code)='PPCB' then 'PPC Bulk'
             when upper(d.product_code)='OPC53H' then 'OPC53 Bag'
             when upper(d.product_code) in ('PPCH','PPCL') then 'PPC Bag'
             when upper(d.product_code) like 'OPC%' then 'OPC53 Bag'
             when upper(d.product_code) like 'PPC%' then 'PPC Bag'
             else upper(coalesce(d.product_code,'Not Available')) end as product,
        d.invoice_no,d.customer_name,d.vehicle_no,d.transporter_name as transporter,
        d.qty::numeric(14,3) as qty, 'Cement'::text as dispatch_type
      from private.cement_dispatch_details d
      where d.dispatch_date between v_from and v_to
      union all
      select c.dispatch_date,'Clinker'::text,c.invoice_no,c.customer_name,c.vehicle_no,
        c.transporter_code as transporter,c.qty::numeric(14,3),'Clinker'::text
      from private.clinker_dispatch_invoices c
      where c.dispatch_date between v_from and v_to
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'dispatch_date',dispatch_date,'dispatch_type',dispatch_type,'product',product,
      'invoice_no',invoice_no,'customer_name',customer_name,'vehicle_no',vehicle_no,
      'transporter',transporter,'qty',qty)
      order by dispatch_date,dispatch_type,invoice_no),'[]'::jsonb)
    into v_rows from dispatch_rows;
  elsif p_report_key = 'raw_material_receipts' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.receipt_date,x.material_group,x.supplier), '[]'::jsonb)
    into v_rows from (
      select second_date as receipt_date,
        'Raw Material & Others'::text as material_group,
        coalesce(nullif(btrim(material),''),'Not Available') as material,
        coalesce(nullif(btrim(supplier),''),'Not Available') as supplier,
        count(*) as transactions,
        sum(net_weight)/1000.0 as net_mt,
        count(*) filter(where nullif(btrim(shift),'') is null) as unclassified_shift_records
      from private.weighbridge_completed
      where second_date between v_from and v_to
        and upper(btrim(weigh_type)) = 'EXTERNAL'
        and lower(coalesce(material,'')) not like '%scrap%'
      group by second_date,2,3,4
    ) x;
  elsif p_report_key = 'monthly_performance' then
    with disp as (
      select date_trunc('month',d.dispatch_date)::date as month_start,sum(d.qty)::numeric as dispatch_mt
      from private.cement_dispatch_details d
      where d.dispatch_date between v_from and v_to
        and not exists (select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)
      group by 1
      union all
      select date_trunc('month',c.dispatch_date)::date,sum(c.qty)::numeric
      from private.clinker_dispatch_invoices c
      where c.dispatch_date between v_from and v_to
      group by 1
    ), totals as (
      select month_start,sum(dispatch_mt) as dispatch_mt from disp group by month_start
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'month',to_char(month_start,'Mon YYYY'),'production_mt',dispatch_mt,
      'dispatch_mt',dispatch_mt,'difference_mt',0
    ) order by month_start),'[]'::jsonb)
    into v_rows from totals;
  else
    raise exception 'Unknown Packing Plant report key: %',p_report_key;
  end if;
  return jsonb_build_object('report_key',p_report_key,'date_from',v_from,'date_to',v_to,'rows',v_rows);
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_clinker_dispatch_details(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare saved integer;
begin
  if not exists (
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active and role in ('admin','dispatch_uploader','uploader')
  ) then raise exception 'Dispatch uploader or administrator access required'; end if;

  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload a batch of 1 to 500 clinker invoice details';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(invoice_no text,invoice_date date,dispatch_date date,product_code text,qty numeric,vehicle_no text)
    where length(coalesce(trim(r.invoice_no),'')) not between 1 and 100
       or r.invoice_date is null or r.dispatch_date is null
       or length(coalesce(trim(r.product_code),''))=0
       or r.qty is null or r.qty<0
       or length(coalesce(trim(r.vehicle_no),''))=0
  ) then raise exception 'Invalid clinker invoice details: invoice, dates, product, quantity and vehicle are required'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(dispatch_date date)
    where r.dispatch_date < (timezone('Asia/Kolkata',now())::date - 3)
       or r.dispatch_date > timezone('Asia/Kolkata',now())::date
  ) and not exists (
    select 1 from public.profiles where id=(select auth.uid()) and role='admin' and is_active
  ) then raise exception 'Dispatch uploaders may upload only today and the previous 3 days'; end if;

  insert into private.clinker_dispatch_invoices
    (invoice_no,invoice_date,dispatch_date,product_code,qty,vehicle_no,source_key,
     customer_code,customer_name,invoice_type,company_code,order_no,transporter_code,
     warehouse,ou_code,destination_name,mandal_name,district_name,state_name,
     destination_code,mandal_code,district_code,state_code,source_file_name)
  select upper(trim(r.invoice_no)),r.invoice_date,r.dispatch_date,left(trim(r.product_code),100),
    r.qty,upper(trim(r.vehicle_no)),
    'clinker-dispatch:'||upper(trim(r.invoice_no)),
    nullif(trim(r.customer_code),''),nullif(trim(r.customer_name),''),
    nullif(trim(r.invoice_type),''),nullif(trim(r.company_code),''),nullif(trim(r.order_no),''),
    nullif(trim(r.transporter_code),''),nullif(trim(r.warehouse),''),nullif(trim(r.ou_code),''),
    nullif(trim(r.destination_name),''),nullif(trim(r.mandal_name),''),nullif(trim(r.district_name),''),
    nullif(trim(r.state_name),''),nullif(trim(r.destination_code),''),nullif(trim(r.mandal_code),''),
    nullif(trim(r.district_code),''),nullif(trim(r.state_code),''),nullif(trim(r.source_file_name),'')
  from jsonb_to_recordset(p_rows) as r(
    invoice_no text,invoice_date date,dispatch_date date,product_code text,qty numeric,vehicle_no text,
    customer_code text,customer_name text,invoice_type text,company_code text,order_no text,
    transporter_code text,warehouse text,ou_code text,destination_name text,mandal_name text,
    district_name text,state_name text,destination_code text,mandal_code text,district_code text,
    state_code text,source_file_name text
  )
  on conflict(invoice_no) do update set
    invoice_date=excluded.invoice_date,dispatch_date=excluded.dispatch_date,
    product_code=excluded.product_code,qty=excluded.qty,vehicle_no=excluded.vehicle_no,
    source_key=excluded.source_key,
    customer_code=coalesce(excluded.customer_code,private.clinker_dispatch_invoices.customer_code),
    customer_name=coalesce(excluded.customer_name,private.clinker_dispatch_invoices.customer_name),
    invoice_type=coalesce(excluded.invoice_type,private.clinker_dispatch_invoices.invoice_type),
    company_code=coalesce(excluded.company_code,private.clinker_dispatch_invoices.company_code),
    order_no=coalesce(excluded.order_no,private.clinker_dispatch_invoices.order_no),
    transporter_code=coalesce(excluded.transporter_code,private.clinker_dispatch_invoices.transporter_code),
    warehouse=coalesce(excluded.warehouse,private.clinker_dispatch_invoices.warehouse),
    ou_code=coalesce(excluded.ou_code,private.clinker_dispatch_invoices.ou_code),
    destination_name=coalesce(excluded.destination_name,private.clinker_dispatch_invoices.destination_name),
    mandal_name=coalesce(excluded.mandal_name,private.clinker_dispatch_invoices.mandal_name),
    district_name=coalesce(excluded.district_name,private.clinker_dispatch_invoices.district_name),
    state_name=coalesce(excluded.state_name,private.clinker_dispatch_invoices.state_name),
    destination_code=coalesce(excluded.destination_code,private.clinker_dispatch_invoices.destination_code),
    mandal_code=coalesce(excluded.mandal_code,private.clinker_dispatch_invoices.mandal_code),
    district_code=coalesce(excluded.district_code,private.clinker_dispatch_invoices.district_code),
    state_code=coalesce(excluded.state_code,private.clinker_dispatch_invoices.state_code),
    source_file_name=coalesce(excluded.source_file_name,private.clinker_dispatch_invoices.source_file_name),
    imported_at=now();

  get diagnostics saved=row_count;
  return saved;
end
$function$;

CREATE OR REPLACE FUNCTION public.pp_check_running_interval_overlap()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform pg_advisory_xact_lock(hashtext(new.shift_id::text), hashtext(new.packer_code));

  if exists (
    select 1
    from public.pp_running_intervals x
    where x.shift_id = new.shift_id
      and x.packer_code = new.packer_code
      and x.id is distinct from new.id
      and int4range(x.start_minute, x.end_minute, '[)')
          && int4range(new.start_minute, new.end_minute, '[)')
  ) then
    raise exception 'Running intervals cannot overlap for the same packer, even when products differ.'
      using errcode = '23P01';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_pp_dispatch_matches(p_date_from date, p_date_to date)
 RETURNS TABLE(invoice_no text, dispatch_date date, vehicle_no text, product_code text, qty numeric, packslip_no text, customer_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
 if (select auth.uid()) is null or not exists (
   select 1 from public.profiles p where p.id=auth.uid() and p.is_active and p.role in ('admin','uploader')
 ) then raise exception 'Active Packing Plant uploader or administrator access required'; end if;
 if p_date_from is null or p_date_to is null or p_date_to < p_date_from or p_date_to-p_date_from > 3 then
   raise exception 'Dispatch match date range must be 1 to 4 consecutive days';
 end if;
 return query
 select d.invoice_no,d.dispatch_date,d.vehicle_no,d.product_code,d.qty,d.packslip_no,d.customer_name
 from private.cement_dispatch_details d
 where d.dispatch_date between p_date_from and p_date_to
   and nullif(trim(d.vehicle_no),'') is not null
 order by d.dispatch_date,d.vehicle_no,d.invoice_no;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_pp_bulk_loading_transactions(p_date_from date, p_date_to date)
 RETURNS TABLE(line_key text, pass_no text, vehicle_no text, product_code text, completion_date date, completion_time text, net_weight numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
  if (select auth.uid()) is null or not exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active
      and p.role in ('admin','uploader')
  ) then
    raise exception 'Active Packing Plant uploader or administrator access required';
  end if;

  if p_date_from is null or p_date_to is null or p_date_to < p_date_from then
    raise exception 'Select a valid bulk loading date range';
  end if;

  return query
  select
    w.line_key::text,
    w.pass_no::text,
    w.vehicle_no::text,
    upper(trim(w.material))::text,
    w.second_date::date,
    w.second_time::text,
    w.net_weight::numeric
  from private.weighbridge_completed w
  where w.weigh_type = 'Cement'
    and upper(trim(w.material)) in ('OPC53B','PPCB')
    and w.second_date between p_date_from and p_date_to
    and nullif(regexp_replace(upper(coalesce(w.vehicle_no,'')), '[^A-Z0-9]', '', 'g'),'') is not null
    and w.second_date is not null
    and w.second_time is not null
  order by w.second_date, w.second_time, w.vehicle_no, w.pass_no;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_plant_stoppage_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from, date_trunc('month', current_date)::date);
  v_to date := coalesce(p_date_to, current_date);
  v_rows jsonb;
  v_running_rows jsonb;
begin
  if not private.is_active_user() then raise exception 'Active portal account required'; end if;
  if v_from > v_to then raise exception 'From Date must not be after To Date'; end if;
  if v_to - v_from > 1096 then raise exception 'Date range cannot exceed 3 years'; end if;

  with assets(packer_code, asset_name, min_tph, max_tph, asset_order) as (
    values ('P1'::text,'Packer 1'::text,95.0::numeric,102.0::numeric,1),
           ('BULK','Bulk Loading',115.0,120.0,2),
           ('P2','Packer 2',95.0,102.0,3),
           ('P3','Packer 3',130.0,140.0,4)
  ),
  dispatch_day as (
    select d.dispatch_date as business_date,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('OPC53H')),0)::numeric as opc_bagged_mt,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('PPCH','PPCL','PPCSUPERL')),0)::numeric as ppc_bagged_mt,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('OPC53H','PPCH','PPCL','PPCSUPERL')),0)::numeric as bagged_mt,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('OPC53B','PPCB')),0)::numeric as bulk_mt
    from private.cement_dispatch_details d
    where d.dispatch_date between v_from and v_to
      and upper(d.product_code) in ('OPC53H','PPCH','PPCL','PPCSUPERL','OPC53B','PPCB')
      and not exists (select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)
    group by d.dispatch_date
  ),
  asset_shifts as (
    select s.id as shift_id,s.business_date,s.shift_code,a.packer_code,a.asset_name,
      a.min_tph::numeric as target_tph,
      a.asset_order,
      case s.shift_code when 'A' then 360 when 'B' then 840 when 'C' then 1320 else 0 end as shift_start,
      case when s.shift_code='D' then 1440 else 480 end as shift_capacity
    from public.pp_shifts s cross join assets a
    where s.business_date between v_from and v_to
      and (s.shift_code='D' or (s.shift_code in ('A','B','C') and s.business_date < date '2026-11-24'))
  ),
  raw_run as (
    select shift_id,packer_code,sum(end_minute-start_minute)::numeric as run_min
    from public.pp_running_intervals group by shift_id,packer_code
  ),
  raw_stop as (
    select shift_id,packer_code,sum(end_minute-start_minute)::numeric as stop_min
    from public.pp_stoppages group by shift_id,packer_code
  ),
  daily_run as (
    select a.business_date,a.packer_code,sum(coalesce(r.run_min,0))::numeric as raw_run_min
    from asset_shifts a left join raw_run r on r.shift_id=a.shift_id and r.packer_code=a.packer_code
    group by a.business_date,a.packer_code
  ),
  packer_weights as (
    select business_date,sum(raw_run_min) filter (where packer_code in ('P1','P2','P3'))::numeric as all_packer_run_min
    from daily_run group by business_date
  ),
  allocation_capacity as (
    select dd.business_date,
      coalesce(dd.bagged_mt * coalesce(p1.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p1_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p2.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p2_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p3.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p3_capacity_mt,
      coalesce(dd.opc_bagged_mt,0)::numeric as opc_bagged_mt,
      coalesce(dd.ppc_bagged_mt,0)::numeric as ppc_bagged_mt
    from dispatch_day dd
    left join daily_run p1 on p1.business_date=dd.business_date and p1.packer_code='P1'
    left join daily_run p2 on p2.business_date=dd.business_date and p2.packer_code='P2'
    left join daily_run p3 on p3.business_date=dd.business_date and p3.packer_code='P3'
    left join packer_weights pw on pw.business_date=dd.business_date
  ),
  p1_allocation as (
    select *, case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(opc_bagged_mt*2)/2,round(least(opc_bagged_mt,p1_capacity_mt)*2)/2) else least(opc_bagged_mt,p1_capacity_mt) end as p1_opc_mt from allocation_capacity
  ),
  p3_ppc_allocation as (
    select *, case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(ppc_bagged_mt*2)/2,round(least(ppc_bagged_mt,p3_capacity_mt)*2)/2) else least(ppc_bagged_mt,p3_capacity_mt) end as p3_ppc_mt from p1_allocation
  ),
  p3_opc_allocation as (
    select *, case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then floor(least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_capacity_mt-p3_ppc_mt,0))*2)/2 else least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_capacity_mt-p3_ppc_mt,0)) end as p3_opc_mt
    from p3_ppc_allocation
  ),
  p2_opc_allocation as (
    select *, case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0) else least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_capacity_mt) end as p2_opc_mt
    from p3_opc_allocation
  ),
  final_allocation as (
    select *, case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(ppc_bagged_mt-p3_ppc_mt,0) else least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_capacity_mt-p2_opc_mt,0)) end as p2_ppc_mt
    from p2_opc_allocation
  ),
  daily_production as (
    select dr.business_date,dr.packer_code,
      case
        when dr.packer_code='BULK' then coalesce(dd.bulk_mt,0)
        when dr.packer_code='P1' then coalesce(fa.p1_opc_mt,0)
        when dr.packer_code='P2' then coalesce(fa.p2_opc_mt,0)+coalesce(fa.p2_ppc_mt,0)
        when dr.packer_code='P3' then coalesce(fa.p3_ppc_mt,0)+coalesce(fa.p3_opc_mt,0)
        else 0
      end::numeric as production_mt
    from daily_run dr
    left join dispatch_day dd on dd.business_date=dr.business_date
    left join final_allocation fa on fa.business_date=dr.business_date
  ),
  date_asset_capacity as (
    select a.business_date,a.packer_code,a.asset_name,a.target_tph,a.asset_order,
      sum(a.shift_capacity)::numeric as available_min,
      coalesce(dp.production_mt,0) as production_mt,
      coalesce(case when a.packer_code='BULK' then dd.bulk_mt else dd.bagged_mt end,0) as dispatch_mt,
      sum(coalesce(r.run_min,0))::numeric as raw_day_run_min
    from asset_shifts a
    left join raw_run r on r.shift_id=a.shift_id and r.packer_code=a.packer_code
    left join daily_production dp on dp.business_date=a.business_date and dp.packer_code=a.packer_code
    left join dispatch_day dd on dd.business_date=a.business_date
    group by a.business_date,a.packer_code,a.asset_name,a.target_tph,a.asset_order,dp.production_mt,dd.bulk_mt,dd.bagged_mt
  ),
  daily_adjustment as (
    select d.*,
      case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end as required_run_min,
      least(available_min,case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end) as adjusted_run_min,
      case
        when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'
        when (
          case
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph
              then production_mt/target_tph*60
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
              case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
              then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
            else raw_day_run_min
          end
        ) > available_min then 'INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph then 'ADJUSTED UP TO MINIMUM TPH'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
          case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end then 'ADJUSTED DOWN TO MAXIMUM TPH'
        else 'RECORDED RUNNING HOURS RETAINED'
      end as adjustment_status
    from date_asset_capacity d
  ),
  shift_targets as (
    select a.*,
      coalesce(r.run_min,0) as raw_shift_run_min,
      coalesce(st.stop_min,0) as raw_shift_stop_min,
      coalesce(da.raw_day_run_min,0) as raw_day_run_min,
      coalesce(da.adjusted_run_min,0) as adjusted_day_run_min,
      coalesce(da.production_mt,0) as daily_production_mt,
      coalesce(da.adjustment_status,'NO DISPATCH / NO DAILY RECORD') as adjustment_status,
      case when coalesce(da.raw_day_run_min,0)>0
        then coalesce(da.adjusted_run_min,0)*coalesce(r.run_min,0)/da.raw_day_run_min
        else 0 end as adjusted_shift_run_min,
      case when coalesce(da.raw_day_run_min,0)>0
        then coalesce(da.production_mt,0)*coalesce(r.run_min,0)/da.raw_day_run_min
        else 0 end as shift_production_mt
    from asset_shifts a
    left join raw_run r on r.shift_id=a.shift_id and r.packer_code=a.packer_code
    left join raw_stop st on st.shift_id=a.shift_id and st.packer_code=a.packer_code
    left join daily_adjustment da on da.business_date=a.business_date and da.packer_code=a.packer_code
  ),
  targets as (
    select s.*,
      greatest(0,shift_capacity-adjusted_shift_run_min) as adjusted_shift_stop_min
    from shift_targets s
  ),
  segments as (
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'RUN'::text as segment_type,i.id::text as segment_id,i.start_minute,i.end_minute,
      i.product_code,null::text as category,null::text as reason_snapshot,null::text as clean_shift_code
    from targets t join public.pp_running_intervals i on i.shift_id=t.shift_id and i.packer_code=t.packer_code
    union all
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'STOP'::text,st.id::text,st.start_minute,st.end_minute,
      null::text,st.category,st.reason_snapshot,null::text

    from targets t
    join (
      select distinct on (shift_id,packer_code,start_minute,end_minute,category,reason_snapshot,stoppage_classification) *
      from public.pp_stoppages st
      where not (
        st.start_minute=0 and st.end_minute=1440
        and lower(st.reason_snapshot) like '%no trucks for loading%'
        and exists (
          select 1 from public.pp_stoppages detailed
          where detailed.shift_id=st.shift_id
            and detailed.packer_code=st.packer_code
            and (detailed.start_minute>0 or detailed.end_minute<1440)
            and lower(detailed.reason_snapshot) like '%no trucks for loading%'
        )
      )
      order by shift_id,packer_code,start_minute,end_minute,category,reason_snapshot,stoppage_classification,created_at,id
    ) st on st.shift_id=t.shift_id and st.packer_code=t.packer_code

    union all
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'CLEAN'::text,d.id::text,
      (extract(epoch from d.start_time)/60)::integer,
      ((extract(epoch from d.start_time)/60)::integer
        + round(d.stoppage_hours*60)::integer),
      null::text,'Process'::text,'Packer Cleaning'::text,d.auto_shift_code
    from targets t
    join public.pp_daily_stoppage_reasons d
      on d.auto_shift_date=t.business_date and d.asset_name=t.asset_name
     and d.auto_generated=true and lower(trim(d.reason))='packer cleaning'
     and d.start_time is not null and d.end_time is not null
     and (
       (t.shift_code='D' and d.auto_shift_code in ('A','B','C'))
       or (t.shift_code in ('A','B','C') and d.auto_shift_code=t.shift_code)
     )
  ),
  segment_totals as (
    select s.*,
      sum(end_minute-start_minute) filter(where segment_type='RUN') over(partition by shift_id,packer_code) as raw_run_min,
      sum(end_minute-start_minute) filter(where segment_type='STOP') over(partition by shift_id,packer_code) as raw_stop_min,
      sum(end_minute-start_minute) filter(where segment_type='CLEAN') over(partition by shift_id,packer_code) as fixed_clean_min
    from segments s
  ),
  scaled as (
    select s.*,
      case when segment_type='RUN' and coalesce(raw_run_min,0)>0
        then (end_minute-start_minute)*adjusted_shift_run_min/raw_run_min
        when segment_type='STOP' and coalesce(raw_stop_min,0)>0
        then (end_minute-start_minute)*greatest(adjusted_shift_stop_min-coalesce(fixed_clean_min,0),0)/raw_stop_min
        when segment_type='CLEAN' then (end_minute-start_minute)::numeric
        else 0 end as adjusted_duration_min
    from segment_totals s
  ),
  anchor_order as (
    select s.*,
      coalesce(sum(end_minute-start_minute) over (partition by shift_id,packer_code order by start_minute,end_minute,segment_id rows between unbounded preceding and 1 preceding),0)::numeric as prior_clean_min,
      coalesce(lag(end_minute) over (partition by shift_id,packer_code order by start_minute,end_minute,segment_id),0)::numeric as prior_anchor_end
    from scaled s where segment_type='CLEAN'
  ),
  gap_before_anchor as (
    select shift_id,packer_code,prior_anchor_end as gap_start,start_minute::numeric as gap_end,prior_clean_min
    from anchor_order where start_minute > prior_anchor_end
  ),
  last_anchor as (
    select distinct on (shift_id,packer_code) shift_id,packer_code,end_minute::numeric as last_end,
      sum(end_minute-start_minute) over (partition by shift_id,packer_code)::numeric as total_clean_min,
      case when shift_code='D' then 1440 else 480 end::numeric as shift_capacity
    from scaled where segment_type='CLEAN'
    order by shift_id,packer_code,start_minute desc,end_minute desc,segment_id desc
  ),
  gaps_after_anchor as (
    select shift_id,packer_code,last_end as gap_start,shift_capacity as gap_end,total_clean_min as prior_clean_min
    from last_anchor where last_end < shift_capacity
  ),
  partitions_without_clean as (
    select distinct t.shift_id,t.packer_code,t.shift_capacity::numeric as shift_capacity
    from targets t where not exists (
      select 1 from scaled c where c.shift_id=t.shift_id and c.packer_code=t.packer_code and c.segment_type='CLEAN'
    )
  ),
  free_gaps as (
    select shift_id,packer_code,gap_start,gap_end,prior_clean_min,gap_start-prior_clean_min as free_start,gap_end-prior_clean_min as free_end from gap_before_anchor
    union all
    select shift_id,packer_code,gap_start,gap_end,prior_clean_min,gap_start-prior_clean_min,gap_end-prior_clean_min from gaps_after_anchor
    union all
    select shift_id,packer_code,0::numeric,shift_capacity,0::numeric,0::numeric,shift_capacity from partitions_without_clean
  ),
  nonclean_cumulative as (
    select s.*,
      coalesce(sum(adjusted_duration_min) over (partition by shift_id,packer_code order by start_minute,end_minute,segment_type,segment_id rows between unbounded preceding and 1 preceding),0)::numeric as free_segment_start,
      sum(adjusted_duration_min) over (partition by shift_id,packer_code order by start_minute,end_minute,segment_type,segment_id rows between unbounded preceding and current row)::numeric as free_segment_end
    from scaled s where segment_type <> 'CLEAN'
  ),
  positioned_fragments as (
    select s.*,
      (g.gap_start + greatest(s.free_segment_start,g.free_start)-g.free_start)::numeric as adjusted_start_min,
      (g.gap_start + least(s.free_segment_end,g.free_end)-g.free_start)::numeric as adjusted_end_min,
      (least(s.free_segment_end,g.free_end)-greatest(s.free_segment_start,g.free_start))::numeric as fragment_duration_min
    from nonclean_cumulative s join free_gaps g
      on g.shift_id=s.shift_id and g.packer_code=s.packer_code
     and s.free_segment_end > g.free_start and s.free_segment_start < g.free_end
  ),
  positioned as (
    select p.*,
      sum(case when segment_type in ('STOP','CLEAN') then 1 else 0 end)
        over (partition by shift_id,packer_code
          order by adjusted_start_min,adjusted_end_min,segment_type,segment_id) as stop_number
    from (
      select s.*,
        start_minute::numeric as adjusted_start_min,
        end_minute::numeric as adjusted_end_min
      from scaled s
      where segment_type='CLEAN'
      union all
      select f.shift_id,f.business_date,f.shift_code,f.packer_code,f.asset_name,f.target_tph,
        f.asset_order,f.shift_start,f.adjusted_shift_run_min,f.adjusted_shift_stop_min,
        f.shift_production_mt,f.adjustment_status,f.segment_type,f.segment_id,
        f.start_minute,f.end_minute,f.product_code,f.category,f.reason_snapshot,f.clean_shift_code,
        f.raw_run_min,f.raw_stop_min,f.fixed_clean_min,f.fragment_duration_min,
        f.adjusted_start_min,f.adjusted_end_min
      from positioned_fragments f
    ) p
  ),
  report_rows as (
    select p.*,
      adjusted_shift_stop_min/60 as shift_stoppage_hours,
      adjusted_shift_run_min/60 as shift_running_hours
    from positioned p
    where segment_type in ('STOP','CLEAN') and adjusted_duration_min > 0.01
    union all
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'STOP'::text,null::text,0,0,null::text,null::text,null::text,null::text,0::numeric,0::numeric,0::numeric,0::numeric,0::numeric,0::numeric,null::bigint,
      t.adjusted_shift_stop_min/60,t.adjusted_shift_run_min/60
    from targets t
    where not exists (select 1 from positioned p where p.shift_id=t.shift_id and p.packer_code=t.packer_code and p.segment_type in ('STOP','CLEAN') and p.adjusted_duration_min > 0.01)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'calendar_date',case when reason_snapshot='Packer Cleaning' and clean_shift_code='C' then business_date+1 else business_date end,'asset_name',asset_name,
    'stop_number',stop_number,
    'stop_time',case when stop_number is null then null when segment_type='CLEAN' and clean_shift_code='C' then to_char(time '00:00'+(start_minute%1440)*interval '1 minute','HH24:MI') when shift_code='D' and round(adjusted_start_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_start_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'start_time',case when stop_number is null then null when segment_type='CLEAN' and clean_shift_code='C' then to_char(time '00:00'+(end_minute%1440)*interval '1 minute','HH24:MI') when shift_code='D' and round(adjusted_end_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_end_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'duration_hours',round(adjusted_duration_min/60,2),'category',category,
    'stoppage_classification',case when reason_snapshot='Packer Cleaning' then 'Planned' when category is null then null when category='Planned' then 'Planned' else 'Unplanned' end,
    'reason',reason_snapshot,
    'day_stoppage_hours',case when stop_number=1 or stop_number is null then round(shift_stoppage_hours,2) else 0 end,
    'day_running_hours',case when stop_number=1 or stop_number is null then round(shift_running_hours,2) else 0 end,
    'day_running_minutes',case when stop_number=1 or stop_number is null then adjusted_shift_run_min else 0 end,
    'day_production_mt',case when stop_number=1 or stop_number is null then round(shift_production_mt,2) else 0 end,
    'target_tph',case when adjustment_status like 'INFEASIBLE%' then null when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end,'adjustment_status',adjustment_status
  ) order by business_date,case shift_code when 'A' then 1 when 'B' then 2 when 'C' then 3 else 4 end,
    asset_order,adjusted_start_min),'[]'::jsonb)
  , (select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'asset_name',asset_name,
 
    'start_time',case when shift_code='D' and round(adjusted_start_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_start_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'end_time',case when shift_code='D' and round(adjusted_end_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_end_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'duration_hours',round(adjusted_duration_min/60,2),
    'target_tph',case when adjustment_status like 'INFEASIBLE%' then null when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end,'adjustment_status',adjustment_status
  ) order by business_date,case shift_code when 'A' then 1 when 'B' then 2 when 'C' then 3 else 4 end,asset_order,adjusted_start_min),'[]'::jsonb)
    from positioned where segment_type='RUN' and adjusted_duration_min > 0.01)
  into v_rows,v_running_rows from report_rows;

  -- Historical month-sheet aggregates replace only placeholder days; actual logged stoppages remain authoritative.
  v_rows := (
    select coalesce(jsonb_agg(x.value order by (x.value->>'business_date'), (x.value->>'asset_name')), '[]'::jsonb)
    from jsonb_array_elements(coalesce(v_rows,'[]'::jsonb)) x(value)
    where not (
      coalesce(x.value->>'stop_number','')=''
      and exists (
        select 1 from public.packing_plant_historical_stoppage_summary_daily hs
        where hs.business_date=(x.value->>'business_date')::date
          and hs.asset_name=x.value->>'asset_name'
      )
    )
  ) || coalesce((
    with historical as (
      select hs.*, hr.stoppage_reason, hr.stoppage_hours,
        row_number() over(partition by hs.business_date,hs.asset_name order by hr.stoppage_reason nulls first) as rn
      from public.packing_plant_historical_stoppage_summary_daily hs
      left join public.packing_plant_historical_stoppage_reason_daily hr
        on hr.business_date=hs.business_date and hr.asset_name=hs.asset_name
      where hs.business_date between v_from and v_to
        and not exists (
          select 1 from jsonb_array_elements(coalesce(v_rows,'[]'::jsonb)) existing(value)
          where existing.value->>'business_date'=hs.business_date::text
            and existing.value->>'asset_name'=hs.asset_name
            and existing.value->>'stop_number' is not null
        )
    )
    select jsonb_agg(jsonb_build_object(
      'business_date',business_date,'asset_name',asset_name,
      'stop_number',rn,
      'stop_time',null,'start_time',null,
      'duration_hours',coalesce(stoppage_hours,0),
      'category','Historical Aggregate','stoppage_classification',null,
      'reason',coalesce(stoppage_reason,'No stoppage recorded'),
      'day_stoppage_hours',case when rn=1 then total_stoppage_hours else 0 end,
      'day_running_hours',case when rn=1 then running_hours else 0 end,
      'day_production_mt',case when rn=1 then coalesce(dispatch_mt,0) else 0 end,
      'target_tph',null,'adjustment_status','HISTORICAL AGGREGATE - TIMES NOT RECORDED'
    ) order by business_date,asset_name,rn)
    from historical
  ), '[]'::jsonb);

  return jsonb_build_object('report_key','daily_stoppage','date_from',v_from,'date_to',v_to,'rows',v_rows,'running_rows',v_running_rows);
end;
$function$;

CREATE OR REPLACE FUNCTION public.replace_pp_attendance_range(p_date_from date, p_date_to date, p_rows jsonb, p_expected_count integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
  v_distinct integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  ) then
    raise exception 'Administrator access required';
  end if;

  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Invalid attendance replacement date range';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Attendance rows must be a JSON array';
  end if;

  select count(*), count(distinct (x.business_date, x.shift_code, x.employee_id))
    into v_count, v_distinct
  from jsonb_to_recordset(p_rows) as x(
    business_date date,
    shift_code text,
    employee_id uuid,
    attendance_status text,
    duty_classification text
  );

  if v_count <> p_expected_count or v_count <> v_distinct or v_count = 0 then
    raise exception 'Attendance row count or duplicate-key validation failed (received %, distinct %, expected %)', v_count, v_distinct, p_expected_count;
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as x(
      business_date date,
      shift_code text,
      employee_id uuid,
      attendance_status text,
      duty_classification text
    )
    where x.business_date is null
       or x.business_date < p_date_from
       or x.business_date > p_date_to
       or x.shift_code not in ('A','B','C','G')
       or x.attendance_status <> 'present'
       or x.duty_classification not in ('actual_duty','extra_duty')
  ) then
    raise exception 'Attendance payload contains invalid date, shift, or status values';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as x(
      business_date date,
      shift_code text,
      employee_id uuid,
      attendance_status text,
      duty_classification text
    )
    left join public.pp_employees e on e.id = x.employee_id and e.is_active = true
    where e.id is null
  ) then
    raise exception 'Attendance payload contains an unknown or inactive employee';
  end if;

  delete from public.pp_attendance
  where business_date between p_date_from and p_date_to;

  insert into public.pp_attendance
    (business_date, shift_code, employee_id, attendance_status, duty_classification, created_by)
  select x.business_date, x.shift_code, x.employee_id, 'present',
         x.duty_classification, auth.uid()
  from jsonb_to_recordset(p_rows) as x(
    business_date date,
    shift_code text,
    employee_id uuid,
    attendance_status text,
    duty_classification text
  );

  get diagnostics v_count = row_count;
  if v_count <> p_expected_count then
    raise exception 'Inserted attendance count mismatch: inserted %, expected %', v_count, p_expected_count;
  end if;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_packing_bag_receipt(p_receipt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$ declare v_deleted integer := 0; begin if not private.can_manage_packing_bags() then raise exception 'Only an active admin can remove packing bag receipts'; end if; if p_receipt_id is null then raise exception 'Receipt ID is required'; end if; delete from public.packing_bag_receipts where id=p_receipt_id; get diagnostics v_deleted = row_count; if v_deleted=0 then raise exception 'Receipt not found; it may already have been removed'; end if; return jsonb_build_object('deleted',v_deleted,'receipt_id',p_receipt_id); end; $function$;

CREATE OR REPLACE FUNCTION public.update_packing_bag_receipt(p_receipt_id uuid, p_bag_type_id uuid, p_receipt_date date, p_quantity numeric, p_source_ref text DEFAULT NULL::text, p_remarks text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_updated integer := 0;
begin
  if not private.can_manage_packing_bags() then
    raise exception 'Only an active admin can modify packing bag receipts';
  end if;
  if p_receipt_id is null or p_bag_type_id is null or p_receipt_date is null or p_quantity is null or p_quantity <= 0 then
    raise exception 'Receipt ID, bag type, date and positive quantity are required';
  end if;
  if not exists(select 1 from public.packing_bag_types where id=p_bag_type_id and is_active) then
    raise exception 'Selected bag type is invalid or inactive';
  end if;
  if exists (
    select 1 from public.packing_bag_receipts r
    where r.id <> p_receipt_id
      and r.bag_type_id=p_bag_type_id
      and r.receipt_date=p_receipt_date
      and nullif(btrim(r.source_ref),'') is not distinct from nullif(btrim(p_source_ref),'')
  ) then
    raise exception 'Another receipt already uses this bag type, date and receipt reference';
  end if;
  update public.packing_bag_receipts
  set bag_type_id=p_bag_type_id,
      receipt_date=p_receipt_date,
      quantity=p_quantity,
      source_ref=nullif(btrim(p_source_ref),''),
      remarks=nullif(btrim(p_remarks),'')
  where id=p_receipt_id;
  get diagnostics v_updated = row_count;
  if v_updated=0 then raise exception 'Receipt not found; it may have been removed'; end if;
  return jsonb_build_object('updated',v_updated,'receipt_id',p_receipt_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_packing_bag_usage_upload(p_entries jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_saved integer := 0; v_count integer := 0;
begin
  if not private.is_admin() then raise exception 'Only an active administrator can upload consumption and damages'; end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries)=0 then
    raise exception 'Upload must contain at least one data row';
  end if;
  if jsonb_array_length(p_entries)>10000 then raise exception 'Maximum 10000 rows per upload'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_entries) as x(bag_type_id uuid, usage_date date, consumption_qty numeric, damages_qty numeric)
    where bag_type_id is null or usage_date is null or usage_date < date '2026-04-01'
      or usage_date > current_date or consumption_qty is null or consumption_qty < 0
      or damages_qty is null or damages_qty < 0
  ) then raise exception 'Each row requires a valid bag type, date from 01-Apr-2026, and non-negative consumption and damages'; end if;
  select count(*) into v_count
  from jsonb_to_recordset(p_entries) as x(bag_type_id uuid)
  left join public.packing_bag_types b on b.id=x.bag_type_id and b.is_active
  where b.id is null;
  if v_count>0 then raise exception 'One or more bag types are invalid or inactive'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_entries) as x(bag_type_id uuid, usage_date date)
    group by bag_type_id,usage_date having count(*)>1
  ) then raise exception 'Duplicate bag type and date rows found in this workbook. Combine them before upload.'; end if;
  insert into public.packing_bag_usage_uploads(bag_type_id,usage_date,consumption_qty,damages_qty,remarks,created_by)
  select x.bag_type_id,x.usage_date,x.consumption_qty,x.damages_qty,nullif(btrim(x.remarks),''),auth.uid()
  from jsonb_to_recordset(p_entries) as x(bag_type_id uuid,usage_date date,consumption_qty numeric,damages_qty numeric,remarks text)
  on conflict (bag_type_id,usage_date) do update set
    consumption_qty=excluded.consumption_qty,damages_qty=excluded.damages_qty,
    remarks=excluded.remarks,created_by=auth.uid(),updated_at=now();
  get diagnostics v_saved=row_count;
  return jsonb_build_object('saved',v_saved,'submitted',jsonb_array_length(p_entries),'mode','upsert');
end; $function$;

CREATE OR REPLACE FUNCTION private.packing_bag_usage_daily(p_from date, p_to date)
 RETURNS TABLE(bag_type_id uuid, usage_date date, dispatch_consumption numeric, dispatch_damages numeric, consumption_qty numeric, damages_qty numeric, has_upload boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with dispatch_daily as (
    select b.id as bag_type_id, s.report_date as usage_date,
           sum(s.qty*b.bags_per_mt)::numeric as dispatch_consumption,
           round(sum(s.qty*b.bags_per_mt)*b.damage_rate)::numeric as dispatch_damages
    from public.packing_bag_types b
    join private.report_saved_lines s on s.kind='invoiced'
      and s.report_date between p_from and p_to
      and upper(btrim(s.product_code))=any(b.product_codes)
    left join private.cement_dispatch_details d on upper(btrim(d.invoice_no))=upper(btrim(s.source_ref))
    left join private.cancelled_dispatch_invoices c on upper(btrim(c.invoice_no))=upper(btrim(s.source_ref))
    where b.is_active and c.invoice_no is null
      and (cardinality(b.sales_channels)=0 or upper(btrim(coalesce(d.sales_channel,'')))=any(b.sales_channels))
    group by b.id,s.report_date,b.damage_rate
  ),
  combined as (
    select coalesce(d.bag_type_id,u.bag_type_id) as bag_type_id,
           coalesce(d.usage_date,u.usage_date) as usage_date,
           d.dispatch_consumption,d.dispatch_damages,
           u.consumption_qty as uploaded_consumption,
           u.damages_qty as uploaded_damages,
           (u.id is not null) as has_upload
    from dispatch_daily d
    full outer join public.packing_bag_usage_uploads u
      on u.bag_type_id=d.bag_type_id and u.usage_date=d.usage_date
  )
  select c.bag_type_id,c.usage_date,
         c.dispatch_consumption,c.dispatch_damages,
         case
           when c.usage_date <= date '2026-11-18'
             then coalesce(c.uploaded_consumption,0)::numeric
           else coalesce(c.uploaded_consumption,c.dispatch_consumption,0)::numeric
         end,
         case
           when c.usage_date <= date '2026-11-18'
             then coalesce(c.uploaded_damages,0)::numeric
           else coalesce(c.uploaded_damages,c.dispatch_damages,0)::numeric
         end,
         coalesce(c.has_upload,false)
  from combined c
  where c.usage_date between p_from and p_to;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_plant_performance_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from, date_trunc('month', current_date)::date);
  v_to date := coalesce(p_date_to, current_date);
  v_fy_start date;
  v_rows jsonb;
begin
  if not private.is_active_user() then raise exception 'Active portal account required'; end if;
  if v_from > v_to then raise exception 'From Date must not be after To Date'; end if;
  if v_to - v_from > 1096 then raise exception 'Date range cannot exceed 3 years'; end if;
  v_fy_start := case when extract(month from v_from)>=4
    then make_date(extract(year from v_from)::int,4,1)
    else make_date(extract(year from v_from)::int-1,4,1) end;

  with dates as (
    select generate_series(v_from,v_to,interval '1 day')::date business_date
  ),
  dispatch_daily as (
    select d.dispatch_date business_date,
      case when upper(d.product_code) in ('OPC53H','OPC53B') then 'OPC53'
           when upper(d.product_code) in ('PPCH','PPCL','PPCSUPERL','PPCB') then 'PPC' end grade,
      coalesce(sum(d.qty) filter(where upper(d.product_code) in ('OPC53H','PPCH','PPCL','PPCSUPERL')),0)::numeric bagged_qty,
      coalesce(sum(d.qty) filter(where upper(d.product_code) in ('OPC53B','PPCB')),0)::numeric bulk_qty
    from private.cement_dispatch_details d
    where d.dispatch_date between v_fy_start and v_to
      and upper(d.product_code) in ('OPC53H','PPCH','PPCL','PPCSUPERL','OPC53B','PPCB')
      and not exists(select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)
    group by d.dispatch_date,2
  ),
  dispatch_totals as (
    select business_date,sum(bagged_qty) bagged_total,sum(bulk_qty) bulk_total
    from dispatch_daily group by business_date
  ),
  asset_day as (
    select (x->>'business_date')::date business_date,
      x->>'asset_name' asset_name,
      sum(coalesce((x->>'day_production_mt')::numeric,0)) production_mt,
      sum(coalesce((x->>'day_running_minutes')::numeric / 60,(x->>'day_running_hours')::numeric,0)) running_hours,
      sum(coalesce((x->>'day_stoppage_hours')::numeric,0)) stoppage_hours
    from jsonb_array_elements(public.get_packing_plant_stoppage_report(v_fy_start,v_to)->'rows') x
    where coalesce(x->>'stop_number','') in ('1','')
    group by 1,2
  ),
  history_complete_dates as (
    select business_date
    from (
      select business_date,asset_name,count(*) grade_count,sum(running_hours) section_run_hours
      from public.packing_plant_grade_performance_daily
      where business_date between v_fy_start and v_to
        and business_date < date '2026-12-04'
      group by business_date,asset_name
    ) section_checks
    group by business_date
    having count(*) = 4 and sum(grade_count) = 8 and max(section_run_hours) <= 24
  ),
  history as (
    select h.business_date,h.asset_name,h.grade,h.production_mt,h.running_hours
    from public.packing_plant_grade_performance_daily h
    join history_complete_dates d using (business_date)
  ),
  base as (
    select dt.business_date,g.grade,
      coalesce(dd.bagged_qty,0) bagged_qty,coalesce(dd.bulk_qty,0) bulk_qty,
      coalesce(t.bagged_total,0) bagged_total,coalesce(t.bulk_total,0) bulk_total,
      coalesce(p1.production_mt,0) p1_day_qty,coalesce(p1.running_hours,0) p1_day_run,coalesce(p1.stoppage_hours,0) p1_day_stop,
      coalesce(p2.production_mt,0) p2_day_qty,coalesce(p2.running_hours,0) p2_day_run,coalesce(p2.stoppage_hours,0) p2_day_stop,
      coalesce(p3.production_mt,0) p3_day_qty,coalesce(p3.running_hours,0) p3_day_run,coalesce(p3.stoppage_hours,0) p3_day_stop,
      coalesce(bl.production_mt,0) bulk_day_qty,coalesce(bl.running_hours,0) bulk_day_run,coalesce(bl.stoppage_hours,0) bulk_day_stop,
      h1.production_mt h1_qty,h1.running_hours h1_run,
      h2.production_mt h2_qty,h2.running_hours h2_run,
      h3.production_mt h3_qty,h3.running_hours h3_run,
      hb.production_mt hb_qty,hb.running_hours hb_run
    from dates dt cross join (values('OPC53'::text),('PPC'::text)) g(grade)
    left join dispatch_daily dd on dd.business_date=dt.business_date and dd.grade=g.grade
    left join dispatch_totals t on t.business_date=dt.business_date
    left join asset_day p1 on p1.business_date=dt.business_date and p1.asset_name='Packer 1'
    left join asset_day p2 on p2.business_date=dt.business_date and p2.asset_name='Packer 2'
    left join asset_day p3 on p3.business_date=dt.business_date and p3.asset_name='Packer 3'
    left join asset_day bl on bl.business_date=dt.business_date and bl.asset_name='Bulk Loading'
    left join history h1 on h1.business_date=dt.business_date and h1.asset_name='Packer 1' and h1.grade=g.grade
    left join history h2 on h2.business_date=dt.business_date and h2.asset_name='Packer 2' and h2.grade=g.grade
    left join history h3 on h3.business_date=dt.business_date and h3.asset_name='Packer 3' and h3.grade=g.grade
    left join history hb on hb.business_date=dt.business_date and hb.asset_name='Bulk Loading' and hb.grade=g.grade
  ),
  daily_allocation_base as (
    select business_date,
      max(bagged_qty) filter (where grade='OPC53') as opc_bagged_mt,
      max(bagged_qty) filter (where grade='PPC') as ppc_bagged_mt,
      max(p1_day_qty) as p1_total_mt,
      max(p2_day_qty) as p2_total_mt,
      max(p3_day_qty) as p3_total_mt
    from base
    group by business_date
  ),
  p1_grade_allocation as (
    select *,case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(opc_bagged_mt*2)/2,round(least(opc_bagged_mt,p1_total_mt)*2)/2) else least(opc_bagged_mt,p1_total_mt) end as p1_opc_mt from daily_allocation_base
  ),
  p3_ppc_grade_allocation as (
    select *,case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then least(floor(ppc_bagged_mt*2)/2,round(least(ppc_bagged_mt,p3_total_mt)*2)/2) else least(ppc_bagged_mt,p3_total_mt) end as p3_ppc_mt from p1_grade_allocation
  ),
  p3_opc_grade_allocation as (
    select *,case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then floor(least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_total_mt-p3_ppc_mt,0))*2)/2 else least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_total_mt-p3_ppc_mt,0)) end as p3_opc_mt
    from p3_ppc_grade_allocation
  ),
  p2_opc_grade_allocation as (
    select *,case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0) else least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_total_mt) end as p2_opc_mt
    from p3_opc_grade_allocation
  ),
  final_grade_allocation as (
    select *,case when mod(opc_bagged_mt*2,1)=0 and mod(ppc_bagged_mt*2,1)=0 then greatest(ppc_bagged_mt-p3_ppc_mt,0) else least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_total_mt-p2_opc_mt,0)) end as p2_ppc_mt
    from p2_opc_grade_allocation
  ),
  grade_rows as (
    select b.*,
      coalesce(h1_qty,case when b.grade='OPC53' then coalesce(a.p1_opc_mt,0) else 0 end) p1_qty,
      coalesce(h2_qty,case when b.grade='OPC53' then coalesce(a.p2_opc_mt,0) else coalesce(a.p2_ppc_mt,0) end) p2_qty,
      coalesce(h3_qty,case when b.grade='OPC53' then coalesce(a.p3_opc_mt,0) else coalesce(a.p3_ppc_mt,0) end) p3_qty,
      coalesce(hb_qty,bulk_qty) bulk_production_qty,
      coalesce(h1_run,case when b.grade='OPC53' then p1_day_run else 0 end) p1_run,
      coalesce(h2_run,case when p2_day_qty>0 then p2_day_run *
        (case when b.grade='OPC53' then coalesce(a.p2_opc_mt,0) else coalesce(a.p2_ppc_mt,0) end)/p2_day_qty else 0 end) p2_run,
      coalesce(h3_run,case when p3_day_qty>0 then p3_day_run *
        (case when b.grade='OPC53' then coalesce(a.p3_opc_mt,0) else coalesce(a.p3_ppc_mt,0) end)/p3_day_qty else 0 end) p3_run,
      coalesce(hb_run,case when bulk_total>0 then bulk_day_run*bulk_qty/bulk_total else 0 end) bulk_run,
      case when h1_run is not null then 0 else case when b.grade='OPC53' then p1_day_stop else 0 end end p1_stop,
      case when h2_run is not null then 0 else case when p2_day_qty>0 then p2_day_stop *
        (case when b.grade='OPC53' then coalesce(a.p2_opc_mt,0) else coalesce(a.p2_ppc_mt,0) end)/p2_day_qty else 0 end end p2_stop,
      case when h3_run is not null then 0 else case when p3_day_qty>0 then p3_day_stop *
        (case when b.grade='OPC53' then coalesce(a.p3_opc_mt,0) else coalesce(a.p3_ppc_mt,0) end)/p3_day_qty else 0 end end p3_stop,
      case when hb_run is not null then 0 else case when bulk_total>0 then bulk_day_stop*bulk_qty/bulk_total else 0 end end bulk_stop
    from base b
    left join final_grade_allocation a using (business_date)
  ),
  cumulative as (
    select gr.*,
      bagged_qty+bulk_qty on_date,
      coalesce((select sum(d.bagged_qty+d.bulk_qty) from dispatch_daily d
        where d.grade=gr.grade and d.business_date between date_trunc('month',gr.business_date)::date and gr.business_date),0) mtd,
      coalesce((select sum(d.bagged_qty+d.bulk_qty) from dispatch_daily d
        where d.grade=gr.grade and d.business_date between v_fy_start and gr.business_date),0) ytd
    from grade_rows gr
  ),
  output_rows as (
    select business_date,1 sort_order,grade,
      p1_qty,p1_run,p1_stop,p2_qty,p2_run,p2_stop,p3_qty,p3_run,p3_stop,
      bulk_production_qty,bulk_run,bulk_stop,
      p1_qty+p2_qty+p3_qty+bulk_production_qty total_dispatch_qty,on_date,mtd,ytd
    from cumulative
    union all
    select business_date,2,'Total',
      sum(p1_qty),sum(p1_run),case when bool_or(h1_run is not null) then greatest(0,24-sum(p1_run)) else sum(p1_stop) end,
      sum(p2_qty),sum(p2_run),case when bool_or(h2_run is not null) then greatest(0,24-sum(p2_run)) else sum(p2_stop) end,
      sum(p3_qty),sum(p3_run),case when bool_or(h3_run is not null) then greatest(0,24-sum(p3_run)) else sum(p3_stop) end,
      sum(bulk_production_qty),sum(bulk_run),case when bool_or(hb_run is not null) then greatest(0,24-sum(bulk_run)) else sum(bulk_stop) end,
      sum(p1_qty+p2_qty+p3_qty+bulk_production_qty),sum(on_date),sum(mtd),sum(ytd)
    from cumulative group by business_date
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'grade',grade,
    'p1_qty',round(p1_qty,2),'p1_running_hours',round(p1_run,2),'p1_stoppage_hours',round(p1_stop,2),
    'p2_qty',round(p2_qty,2),'p2_running_hours',round(p2_run,2),'p2_stoppage_hours',round(p2_stop,2),
    'p3_qty',round(p3_qty,2),'p3_running_hours',round(p3_run,2),'p3_stoppage_hours',round(p3_stop,2),
    'bulk_qty',round(bulk_production_qty,2),'bulk_running_hours',round(bulk_run,2),'bulk_stoppage_hours',round(bulk_stop,2),
    'total_dispatch_qty',round(total_dispatch_qty,2),'on_date',round(on_date,2),'mtd',round(mtd,2),'ytd',round(ytd,2),
    'p1_tph',case when p1_run>0 then round(p1_qty/p1_run,2) else 0 end,
    'p2_tph',case when p2_run>0 then round(p2_qty/p2_run,2) else 0 end,
    'p3_tph',case when p3_run>0 then round(p3_qty/p3_run,2) else 0 end,
    'bulk_tph',case when bulk_run>0 then round(bulk_production_qty/bulk_run,2) else 0 end
  ) order by business_date,sort_order),'[]'::jsonb)
  into v_rows from output_rows;
  return jsonb_build_object('report_key','packing_plant_performance_daywise','date_from',v_from,'date_to',v_to,'rows',v_rows);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_plant_historical_stoppage_report(p_date_from date, p_date_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_rows jsonb;
begin
  if not private.is_active_user() then raise exception 'Active portal account required'; end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Valid From Date and To Date are required';
  end if;
  with reason_rows as (
    select r.business_date, r.asset_name, r.stoppage_reason,
      r.stoppage_hours, s.total_stoppage_hours, s.running_hours,
      s.dispatch_mt, s.utilisation_percent,
      row_number() over (partition by r.business_date,r.asset_name order by r.stoppage_reason) as stop_number
    from public.packing_plant_historical_stoppage_reason_daily r
    left join public.packing_plant_historical_stoppage_summary_daily s
      on s.business_date=r.business_date and s.asset_name=r.asset_name
    where r.business_date between p_date_from and p_date_to
      and not exists (
        select 1 from public.pp_shifts sh
        join public.pp_stoppages st on st.shift_id=sh.id
        where sh.business_date=r.business_date
          and sh.shift_code in ('A','B','C','D')
          and st.packer_code=case r.asset_name when 'Packer 1' then 'P1' when 'Packer 2' then 'P2' else 'P3' end
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'asset_name',asset_name,'stop_number',stop_number,
    'stop_time',null,'start_time',null,'duration_hours',round(stoppage_hours,2),
    'category','Historical Aggregate','stoppage_classification','Historical Aggregate',
    'reason',stoppage_reason,
    'day_stoppage_hours',case when stop_number=1 then round(coalesce(total_stoppage_hours,0),2) else 0 end,
    'day_running_hours',case when stop_number=1 then round(coalesce(running_hours,0),2) else 0 end,
    'day_production_mt',case when stop_number=1 then round(coalesce(dispatch_mt,0),2) else 0 end,
    'historical_aggregate',true,'utilisation_percent',utilisation_percent
  ) order by business_date,asset_name,stop_number),'[]'::jsonb)
  into v_rows from reason_rows;
  return jsonb_build_object('report_key','historical_stoppage_aggregate','rows',v_rows);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_plant_daily_stoppage_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from,date_trunc('month',current_date)::date);
  v_to date := coalesce(p_date_to,current_date);
  v_source jsonb;
  v_rows jsonb;
begin
  if not private.is_active_user() then
    raise exception 'Active portal account required';
  end if;
  if v_from > v_to then raise exception 'From Date must not be after To Date'; end if;
  if v_to-v_from > 1096 then raise exception 'Date range cannot exceed 3 years'; end if;

  -- Use the adjusted stop intervals as the source of actual reason hours.
  -- Planned residual hours are added by the portal only after it has merged
  -- shift, day-wise and historical reason sources.
  v_source := public.get_packing_plant_stoppage_report(v_from,v_to)->'rows';

  with src as (
    select
      (x->>'business_date')::date business_date,
      x->>'asset_name' asset_name,
      nullif(x->>'stop_number','')::integer source_stop_number,
      nullif(x->>'stop_time','') stop_time,
      nullif(x->>'start_time','') start_time,
      -- Historical Aggregate rows carry a daily summary plus category totals.
      -- Their detailed reason rows are loaded once by the portal from
      -- packing_plant_historical_stoppage_reason_daily; exclude the aggregate
      -- details here to prevent duplicate reason rows and double counting.
      case when x->>'category'='Historical Aggregate' then 0::numeric
           else coalesce(nullif(x->>'duration_hours','')::numeric,0) end source_duration,
      nullif(x->>'category','') category,
      nullif(x->>'stoppage_classification','') stoppage_classification,
      nullif(x->>'reason','') reason,
      nullif(x->>'day_stoppage_hours','')::numeric day_stoppage_hours,
      nullif(x->>'day_running_hours','')::numeric day_running_hours,
      nullif(x->>'day_production_mt','')::numeric day_production_mt,
      nullif(x->>'target_tph','')::numeric target_tph,
      nullif(x->>'adjustment_status','') adjustment_status
    from jsonb_array_elements(coalesce(v_source,'[]'::jsonb)) x
    where (x->>'business_date')::date between v_from and v_to
  ),
  daily_source as (
    select business_date,asset_name,
      round(sum(coalesce(day_stoppage_hours,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_stop,
      round(sum(coalesce(day_running_hours,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_run,
      round(sum(coalesce(day_production_mt,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_prod,
      max(target_tph) target_tph,
      string_agg(distinct adjustment_status,'; ') adjustment_status
    from src
    group by business_date,asset_name
  ),
  history_complete_dates as (
    select business_date
    from (
      select business_date,asset_name,count(*) grade_count,sum(running_hours) section_run_hours
      from public.packing_plant_grade_performance_daily
      where business_date between v_from and v_to
        and business_date < date '2026-12-04'
      group by business_date,asset_name
    ) section_checks
    group by business_date
    having count(*) = 4 and sum(grade_count) = 8 and max(section_run_hours) <= 24
  ),
  history_daily as (
    select h.business_date,h.asset_name,
      sum(h.running_hours)::numeric day_run,
      greatest(0,24-sum(h.running_hours))::numeric day_stop,
      sum(h.production_mt)::numeric day_prod
    from public.packing_plant_grade_performance_daily h
    join history_complete_dates d using (business_date)
    group by h.business_date,h.asset_name
  ),
  daily as (
    select coalesce(s.business_date,h.business_date) business_date,
      coalesce(s.asset_name,h.asset_name) asset_name,
      round(case when h.business_date is not null then h.day_stop else s.day_stop end,2) day_stop,
      round(case when h.business_date is not null then h.day_run else s.day_run end,2) day_run,
      round(case when h.business_date is not null then h.day_prod else s.day_prod end,2) day_prod,
      case when h.business_date is not null then null else s.target_tph end target_tph,
      case when h.business_date is not null then 'HISTORICAL ACTUAL - 24:00 LESS RUNNING HOURS' else s.adjustment_status end adjustment_status,
      (h.business_date is not null) is_history
    from daily_source s
    full join history_daily h using (business_date,asset_name)
  ),
  intervals0 as (
    select s.*,d.day_stop,d.day_run,d.day_prod,d.target_tph daily_target_tph,d.adjustment_status daily_status,d.is_history,
      row_number() over(partition by s.business_date,s.asset_name order by s.stop_time nulls last,s.start_time nulls last,s.source_stop_number nulls last) rn,
      count(*) over(partition by s.business_date,s.asset_name) cnt
    from src s join daily d using(business_date,asset_name)
    where s.source_duration>0.0001
  ),
  intervals1 as (
    -- Preserve every recorded interval's actual duration. Never stretch the
    -- final reason row to consume the day's entire stoppage balance.
    select i.*,round(source_duration,2) duration_hours
    from intervals0 i
  ),
  actual_rows as (
    select business_date,asset_name,rn stop_number,cnt stop_count,
      stop_time,start_time,duration_hours,
      coalesce(category,'Planned') category,
      coalesce(stoppage_classification,case when category='Planned' or category is null then 'Planned' else 'Unplanned' end) stoppage_classification,
      coalesce(reason,'No trucks for loading') reason,
      day_stop,day_run,day_prod,daily_target_tph target_tph,daily_status adjustment_status
    from intervals1
  ),
  placeholders as (
    -- Keep one zero-duration summary carrier when no interval exists so the
    -- portal can still display running/stoppage/production totals. The
    -- frontend adds any positive Planned residual after merging other sources.
    select d.business_date,d.asset_name,1::bigint stop_number,1::bigint stop_count,
      null::text stop_time,null::text start_time,
      0::numeric duration_hours,
      null::text category,
      null::text stoppage_classification,
      'No stoppage recorded'::text reason,
      d.day_stop,d.day_run,d.day_prod,d.target_tph,d.adjustment_status
    from daily d
    where not exists(select 1 from intervals0 i where i.business_date=d.business_date and i.asset_name=d.asset_name)
      and (d.day_run is not null or d.day_stop>0)
  ),
  combined as (
    select * from actual_rows
    union all
    select * from placeholders
  ),
  numbered as (
    select c.*,
      row_number() over(partition by business_date,asset_name order by stop_time nulls last,start_time nulls last,stop_number) rn,
      count(*) over(partition by business_date,asset_name) final_count
    from combined c
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,
    'asset_name',asset_name,
    'stop_number',case when stop_time is null and duration_hours=0 then null else rn end,
    'stop_count',final_count,
    'stop_time',stop_time,
    'start_time',start_time,
    'duration_hours',duration_hours,
    'category',category,
    'stoppage_classification',stoppage_classification,
    'reason',reason,
    'day_stoppage_hours',case when rn=1 then day_stop else 0 end,
    'day_running_hours',case when rn=1 then day_run else 0 end,
    'day_production_mt',case when rn=1 then day_prod else 0 end,
    'reason_hours_entered',null,
    'reason_balance_hours',case when rn=1 then 0 else null end,
    'target_tph',target_tph,
    'adjustment_status',adjustment_status
  ) order by business_date,asset_name,rn),'[]'::jsonb)
  into v_rows
  from numbered;

  return jsonb_build_object(
    'report_key','daily_stoppage',
    'date_from',v_from,
    'date_to',v_to,
    'rows',v_rows,
    'running_rows','[]'::jsonb
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_bag_ledger(p_from date, p_to date)
 RETURNS TABLE(usage_date date, bag_type_id uuid, bag_code text, bag_name text, item_code text, uom text, opening_balance numeric, receipts_qty numeric, consumption_qty numeric, damages_qty numeric, closing_balance numeric, consumption_source text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_fy_start date;
begin
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Select a valid ledger date range';
  end if;
  if p_to - p_from > 370 then
    raise exception 'Ledger date range cannot exceed 371 days';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.is_active
      and p.role in ('admin','viewer','uploader','dispatch_uploader')
  ) then
    raise exception 'Authorized packing bag access required';
  end if;

  v_fy_start := make_date(
    extract(year from p_from)::integer
      - case when extract(month from p_from) < 4 then 1 else 0 end,
    4, 1
  );

  return query
  with recursive dates as (
    select v_fy_start as d
    union all
    select dt.d + 1 from dates dt where dt.d < p_to
  ),
  bag_master as (
    select b.id,b.code,b.name,b.item_code,b.uom,b.sort_order,
           coalesce(o.quantity,0)::numeric as fy_opening
    from public.packing_bag_types b
    left join public.packing_bag_opening_balances o
      on o.bag_type_id=b.id and o.financial_year_start=v_fy_start
    where b.is_active
  ),
  usage_rows as (
    select u.bag_type_id,u.usage_date,u.consumption_qty,u.damages_qty,u.has_upload
    from private.packing_bag_usage_daily(v_fy_start,p_to) u
  ),
  receipt_rows as (
    select r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric as qty
    from public.packing_bag_receipts r
    where r.receipt_date between v_fy_start and p_to
    group by r.bag_type_id,r.receipt_date
  ),
  daily_rows as (
    select dt.d as ledger_day,b.id as ledger_bag_type_id,b.code as ledger_bag_code,
           b.name as ledger_bag_name,b.item_code as ledger_item_code,
           b.uom as ledger_uom,b.sort_order as ledger_sort_order,
           b.fy_opening as ledger_fy_opening,
           coalesce(rr.qty,0)::numeric as ledger_receipts_qty,
           coalesce(ur.consumption_qty,0)::numeric as ledger_consumption_qty,
           coalesce(ur.damages_qty,0)::numeric as ledger_damages_qty,
           case
             when dt.d <= date '2026-11-18' and coalesce(ur.has_upload,false)
               then 'Actual upload'
             when dt.d <= date '2026-11-18'
               then 'No actual upload (production excluded)'
             when coalesce(ur.has_upload,false)
               then 'Actual upload'
             else 'Dispatch-derived'
           end as ledger_consumption_source
    from dates dt
    cross join bag_master b
    left join usage_rows ur on ur.bag_type_id=b.id and ur.usage_date=dt.d
    left join receipt_rows rr on rr.bag_type_id=b.id and rr.receipt_date=dt.d
  ),
  balances as (
    select dr.*,
      (dr.ledger_fy_opening
       + coalesce(sum(dr.ledger_receipts_qty-dr.ledger_consumption_qty-dr.ledger_damages_qty)
         over(partition by dr.ledger_bag_type_id order by dr.ledger_day
         rows between unbounded preceding and 1 preceding),0))::numeric as ledger_opening_balance
    from daily_rows dr
  )
  select bl.ledger_day,bl.ledger_bag_type_id,bl.ledger_bag_code,
         bl.ledger_bag_name,bl.ledger_item_code,bl.ledger_uom,
         bl.ledger_opening_balance,bl.ledger_receipts_qty,
         bl.ledger_consumption_qty,bl.ledger_damages_qty,
         (bl.ledger_opening_balance+bl.ledger_receipts_qty-
          bl.ledger_consumption_qty-bl.ledger_damages_qty)::numeric,
         bl.ledger_consumption_source
  from balances bl
  where bl.ledger_day between p_from and p_to
  order by bl.ledger_day,bl.ledger_sort_order,bl.ledger_bag_name;
end;
$function$;

CREATE OR REPLACE FUNCTION private.touch_pp_daily_stoppage_reason()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_auto_packer_cleaning_for_date(p_shift_date date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_shift_id uuid;
  v_shift_creator uuid;
  v_packer text;
  v_asset text;
  v_shift_code text;
  v_shift_start integer;
  v_shift_end integer;
  v_candidate integer;
  v_cursor integer;
  v_remaining integer;
  v_day date;
  v_day_offset integer;
  v_segment_start integer;
  v_segment_end integer;
  v_segment_minutes integer;
  v_start_date date;
  v_start_minute integer;
  v_start_time time;
  v_end_time time;
  v_start_creator uuid;
  v_overlap boolean;
  v_stoppage record;
  v_original_rows jsonb[];
  v_source_ids uuid[];
  v_idx integer;
begin
  if p_shift_date is null or p_shift_date < date '2026-11-24' then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('auto-packer-cleaning:' || p_shift_date::text, 0));

  -- Remove generated residuals and restore the original No-trucks rows.
  delete from public.pp_stoppages
   where auto_generated = true
     and auto_shift_date = p_shift_date;

  for v_stoppage in
    select original_row
      from public.pp_auto_packer_cleaning_adjustments
     where auto_shift_date = p_shift_date
     order by created_at
  loop
    insert into public.pp_stoppages
    select (jsonb_populate_record(null::public.pp_stoppages, v_stoppage.original_row)).*
    on conflict (id) do nothing;
  end loop;

  delete from public.pp_auto_packer_cleaning_adjustments
   where auto_shift_date = p_shift_date;

  delete from public.pp_daily_stoppage_reasons
   where auto_generated = true
     and auto_shift_date = p_shift_date;

  select s.id, s.created_by
    into v_shift_id, v_shift_creator
    from public.pp_shifts s
   where s.business_date = p_shift_date
     and s.shift_code = 'D'
   order by s.created_at desc
   limit 1;

  if v_shift_id is null then
    return;
  end if;

  for v_packer in select unnest(array['P1','P2','P3']::text[])
  loop
    v_asset := case v_packer when 'P1' then 'Packer 1' when 'P2' then 'Packer 2' else 'Packer 3' end;

    for v_shift_code, v_shift_start, v_shift_end in
      select x.shift_code, x.shift_start, x.shift_end
        from (values ('A'::text,360,840),('B'::text,840,1320),('C'::text,1320,1800)) x(shift_code,shift_start,shift_end)
    loop
      select max(((s.business_date - p_shift_date) * 1440) + ri.end_minute)
        into v_candidate
        from public.pp_shifts s
        join public.pp_running_intervals ri on ri.shift_id = s.id
       where s.shift_code = 'D'
         and s.business_date between p_shift_date and p_shift_date + 1
         and ri.packer_code = v_packer
         and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < v_shift_end
         and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_shift_start
         and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) <= v_shift_end;

      if v_candidate is null then
        continue;
      end if;

      -- For A, B and C, keep the last qualifying running interval's end as
      -- the cleaning start. The candidate was calculated from the run rows
      -- above and may cross midnight for Shift C.

      -- A run continuing beyond a shift boundary belongs to the next shift;
      -- do not place cleaning at the boundary while the packer is still running.
      if exists (
        select 1
          from public.pp_shifts s
          join public.pp_running_intervals ri on ri.shift_id = s.id
         where s.shift_code = 'D'
           and s.business_date between p_shift_date and p_shift_date + 1
           and ri.packer_code = v_packer
           and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < v_shift_end
           and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_shift_end
      ) then
        continue;
      end if;

      v_start_date := p_shift_date + (v_candidate / 1440);
      v_start_minute := v_candidate % 1440;
      v_start_time := time '00:00' + (v_start_minute * interval '1 minute');
      v_end_time := time '00:00' + (((v_start_minute + 30) % 1440) * interval '1 minute');

      select s.created_by
        into v_start_creator
        from public.pp_shifts s
       where s.business_date = v_start_date
         and s.shift_code = 'D'
       order by s.created_at desc
       limit 1;
      v_start_creator := coalesce(v_start_creator, v_shift_creator);

      -- No automatic cleaning may overlap any running interval.
      select exists (
        select 1
          from public.pp_shifts s
          join public.pp_running_intervals ri on ri.shift_id = s.id
         where s.shift_code = 'D'
           and s.business_date between v_start_date and v_start_date + 1
           and ri.packer_code = v_packer
           and (((s.business_date - v_start_date) * 1440) + ri.start_minute) < (v_start_minute + 30)
           and (((s.business_date - v_start_date) * 1440) + ri.end_minute) > v_start_minute
      ) into v_overlap;
      if v_overlap then
        continue;
      end if;

      -- Avoid overlapping manually entered daily reasons.
      select exists (
        select 1
          from public.pp_daily_stoppage_reasons d
         where d.asset_name = v_asset
           and d.auto_generated = false
           and d.business_date between v_start_date and v_start_date + 1
           and (
             (d.start_time is not null and d.end_time is not null
              and (((d.business_date - v_start_date) * 1440)
                   + extract(epoch from d.start_time) / 60) < (v_start_minute + 30)
              and (((d.business_date - v_start_date) * 1440)
                   + extract(epoch from d.end_time) / 60
                   + case when d.end_time <= d.start_time then 1440 else 0 end) > v_start_minute)
             or (d.start_time is null and d.end_time is null
                 and lower(trim(d.reason)) = 'packer cleaning')
           )
      ) into v_overlap;
      if v_overlap then
        continue;
      end if;

      -- Find the residual "No trucks for loading" segment(s) beginning exactly
      -- at the cleaning point. Shift C may require a second segment after midnight.
      v_cursor := v_candidate;
      v_remaining := 30;
      v_original_rows := array[]::jsonb[];
      v_source_ids := array[]::uuid[];

      while v_remaining > 0 loop
        v_day_offset := v_cursor / 1440;
        v_day := p_shift_date + v_day_offset;
        v_segment_start := v_cursor % 1440;
        v_segment_minutes := least(v_remaining, 1440 - v_segment_start);
        v_segment_end := v_segment_start + v_segment_minutes;

        select st.*
          into v_stoppage
          from public.pp_shifts s
          join public.pp_stoppages st on st.shift_id = s.id
         where s.business_date = v_day
           and s.shift_code = 'D'
           and st.packer_code = v_packer
           and st.start_minute = v_segment_start
           and st.end_minute >= v_segment_end
           and lower(st.reason_snapshot) like '%no trucks for loading%'
         order by st.created_at desc
         limit 1;

        if found then
          select coalesce(array_agg(
            jsonb_set(to_jsonb(st), '{auto_clean_segment_end}', to_jsonb(v_segment_end), true)
            order by st.created_at,st.id
          ), array[]::jsonb[])
            into v_original_rows
            from public.pp_shifts s
            join public.pp_stoppages st on st.shift_id=s.id
           where s.business_date=v_day
             and s.shift_code='D'
             and st.packer_code=v_packer
             and st.start_minute=v_segment_start
             and st.end_minute=v_stoppage.end_minute
             and lower(st.reason_snapshot) like '%no trucks for loading%';
          v_source_ids := v_source_ids || array(
            select st.id
              from public.pp_shifts s
              join public.pp_stoppages st on st.shift_id=s.id
             where s.business_date=v_day
               and s.shift_code='D'
               and st.packer_code=v_packer
               and st.start_minute=v_segment_start
               and st.end_minute=v_stoppage.end_minute
               and lower(st.reason_snapshot) like '%no trucks for loading%'
          );
        elsif exists (
          select 1 from public.pp_shifts s
           where s.business_date = v_day and s.shift_code = 'D'
        ) then
          select exists (
            select 1
              from public.pp_shifts s
              join public.pp_stoppages st on st.shift_id = s.id
             where s.business_date = v_day
               and s.shift_code = 'D'
               and st.packer_code = v_packer
               and st.start_minute < v_segment_end
               and st.end_minute > v_segment_start
          ) into v_overlap;
          if v_overlap then
            v_remaining := -1;
            exit;
          end if;
        end if;

        v_cursor := v_cursor + v_segment_minutes;
        v_remaining := v_remaining - v_segment_minutes;
      end loop;

      if v_remaining < 0 then
        continue;
      end if;

      -- Respect all other stoppage records in the proposed 30-minute window.
      select exists (
        select 1
          from public.pp_shifts s
          join public.pp_stoppages st on st.shift_id = s.id
         where s.shift_code = 'D'
           and s.business_date between v_start_date and v_start_date + 1
           and st.packer_code = v_packer
           and (((s.business_date - v_start_date) * 1440) + st.start_minute) < (v_start_minute + 30)
           and (((s.business_date - v_start_date) * 1440) + st.end_minute) > v_start_minute
           and not (st.id = any(v_source_ids))
           and not (
             st.start_minute=0 and st.end_minute=1440
             and lower(st.reason_snapshot) like '%no trucks for loading%'
             and exists (
               select 1 from public.pp_stoppages detailed
                where detailed.shift_id=st.shift_id
                  and detailed.packer_code=st.packer_code
                  and (detailed.start_minute>0 or detailed.end_minute<1440)
                  and lower(detailed.reason_snapshot) like '%no trucks for loading%'
             )
           )
      ) into v_overlap;
      if v_overlap then
        continue;
      end if;

      -- Replace each covered No-trucks segment, preserving its remaining tail.
      for v_idx in 1..coalesce(array_length(v_original_rows,1),0) loop
        v_stoppage := jsonb_populate_record(null::public.pp_stoppages, v_original_rows[v_idx]);

        insert into public.pp_auto_packer_cleaning_adjustments
          (auto_shift_date,auto_shift_code,packer_code,original_row)
        values (p_shift_date,v_shift_code,v_packer,v_original_rows[v_idx]);

        delete from public.pp_stoppages where id = v_stoppage.id;

        v_segment_end := (v_original_rows[v_idx]->>'auto_clean_segment_end')::integer;
        if v_idx = 1 and v_stoppage.end_minute > v_segment_end then
          insert into public.pp_stoppages
            (shift_id,packer_code,start_minute,end_minute,category,reason_id,reason_snapshot,
             stoppage_classification,auto_generated,auto_shift_date,auto_shift_code)
          values
            (v_stoppage.shift_id,v_stoppage.packer_code,v_segment_end,v_stoppage.end_minute,
             v_stoppage.category,v_stoppage.reason_id,v_stoppage.reason_snapshot,
             v_stoppage.stoppage_classification,true,p_shift_date,v_shift_code);
        end if;
      end loop;

      insert into public.pp_daily_stoppage_reasons
        (business_date,asset_name,category,stoppage_classification,reason,stoppage_hours,
         start_time,end_time,created_by,auto_generated,auto_shift_date,auto_shift_code)
      values
        (v_start_date,v_asset,'Process','Planned','Packer Cleaning',0.50,
         v_start_time,v_end_time,v_start_creator,true,p_shift_date,v_shift_code)
      on conflict (auto_shift_date,auto_shift_code,asset_name)
        where auto_generated = true
      do update set
        business_date = excluded.business_date,
        category = excluded.category,
        stoppage_classification = excluded.stoppage_classification,
        reason = excluded.reason,
        stoppage_hours = excluded.stoppage_hours,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        updated_at = now(),
        updated_by = null;
    end loop;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_auto_packer_cleaning_from_running_interval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_old_date date;
  v_new_date date;
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    select business_date into v_old_date from public.pp_shifts where id = old.shift_id;
    if v_old_date is not null then perform private.run_auto_packer_cleaning_sync(v_old_date); end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    select business_date into v_new_date from public.pp_shifts where id = new.shift_id;
    if v_new_date is not null and v_new_date is distinct from v_old_date then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    elsif v_new_date is not null and tg_op = 'INSERT' then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_auto_packer_cleaning_from_shift()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    perform private.run_auto_packer_cleaning_sync(old.business_date);
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if tg_op = 'INSERT' or new.business_date is distinct from old.business_date or new.shift_code is distinct from old.shift_code then
      perform private.run_auto_packer_cleaning_sync(new.business_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.run_auto_packer_cleaning_sync(p_business_date date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_previous_guard text;
begin
  if p_business_date is null or current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    return;
  end if;
  v_previous_guard := coalesce(current_setting('app.auto_packer_cleaning_internal', true), 'off');
  perform set_config('app.auto_packer_cleaning_internal', 'on', true);
  perform private.sync_auto_packer_cleaning_for_date(p_business_date);
  perform private.sync_auto_packer_cleaning_for_date(p_business_date - 1);
  perform set_config('app.auto_packer_cleaning_internal', v_previous_guard, true);
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_auto_packer_cleaning_from_stoppage()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_old_date date;
  v_new_date date;
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    select business_date into v_old_date from public.pp_shifts where id = old.shift_id;
    if v_old_date is not null then perform private.run_auto_packer_cleaning_sync(v_old_date); end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    select business_date into v_new_date from public.pp_shifts where id = new.shift_id;
    if v_new_date is not null and v_new_date is distinct from v_old_date then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    elsif v_new_date is not null and tg_op = 'INSERT' then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_auto_packer_cleaning_from_daily_reason()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    perform private.run_auto_packer_cleaning_sync(old.business_date);
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if tg_op = 'INSERT' or new.business_date is distinct from old.business_date then
      perform private.run_auto_packer_cleaning_sync(new.business_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.reject_overlapping_pp_daily_stoppage_reason()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_start timestamp without time zone;
  v_end timestamp without time zone;
  v_other record;
  v_lock_date date;
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on'
     or coalesce(new.auto_generated, false) then
    return new;
  end if;

  if new.start_time is null or new.end_time is null then
    return new;
  end if;

  v_start := new.business_date::timestamp + new.start_time;
  v_end := new.business_date::timestamp + new.end_time;
  if v_end <= v_start then
    v_end := v_end + interval '1 day';
  end if;

  for v_lock_date in
    select d::date
    from generate_series(new.business_date - 1, new.business_date + 1, interval '1 day') as d
    order by d
  loop
    perform pg_advisory_xact_lock(hashtextextended(new.asset_name || ':' || v_lock_date::text, 0));
  end loop;

  select x.reason, x.asset_name, x.start_at, x.end_at
    into v_other
  from (
    select r.reason, r.asset_name,
           r.business_date::timestamp + r.start_time as start_at,
           (r.business_date::timestamp + r.end_time)
             + case when r.end_time <= r.start_time then interval '1 day' else interval '0' end as end_at
    from public.pp_daily_stoppage_reasons r
    where r.asset_name = new.asset_name
      and r.id is distinct from new.id
      and r.start_time is not null
      and r.end_time is not null
      and r.business_date between new.business_date - 1 and new.business_date + 1
  ) x
  where v_start < x.end_at and x.start_at < v_end
  limit 1;

  if found then
    raise exception using
      errcode = '23P01',
      message = format(
        'Stoppage overlaps existing %s for %s (%s to %s). Enter a non-overlapping interval.',
        coalesce(v_other.reason, 'stoppage'),
        new.asset_name,
        to_char(v_other.start_at, 'DD-MM-YYYY HH24:MI'),
        to_char(v_other.end_at, 'DD-MM-YYYY HH24:MI')
      );
  end if;

  -- The production/running-hours screen records the whole unclassified gap as
  -- Planned - No trucks for loading. Daily reason entries replace portions of
  -- that provisional balance, so this one reason is intentionally not treated
  -- as a conflicting stoppage. Every other shift stoppage still blocks overlap.
  select x.reason, x.asset_name, x.start_at, x.end_at
    into v_other
  from (
    select coalesce(p.reason_snapshot, p.category, 'Shift stoppage') as reason,
           case upper(p.packer_code)
             when 'P1' then 'Packer 1'
             when 'P2' then 'Packer 2'
             when 'P3' then 'Packer 3'
             when 'BULK' then 'Bulk Loading'
             else p.packer_code
           end as asset_name,
           s.business_date::timestamp + make_interval(mins => p.start_minute::integer) as start_at,
           s.business_date::timestamp + make_interval(mins => p.end_minute::integer) as end_at
    from public.pp_stoppages p
    join public.pp_shifts s on s.id = p.shift_id
    where s.business_date between new.business_date - 1 and new.business_date + 1
      and p.start_minute is not null
      and p.end_minute is not null
      and not (
        p.category = 'Planned'
        and lower(trim(coalesce(p.reason_snapshot,''))) = 'no trucks for loading'
      )
  ) x
  where x.asset_name = new.asset_name
    and v_start < x.end_at
    and x.start_at < v_end
  limit 1;

  if found then
    raise exception using
      errcode = '23P01',
      message = format(
        'Stoppage overlaps existing shift stoppage %s (%s to %s). Enter a non-overlapping interval.',
        coalesce(v_other.reason, 'stoppage'),
        to_char(v_other.start_at, 'DD-MM-YYYY HH24:MI'),
        to_char(v_other.end_at, 'DD-MM-YYYY HH24:MI')
      );
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_auto_packer_cleaning_from_stoppage_statement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
    declare
      v_date record;
    begin
      if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
        return null;
      end if;

      if tg_op in ('UPDATE','DELETE') then
        for v_date in execute
          'select distinct s.business_date
             from old_rows r
             join public.pp_shifts s on s.id=r.shift_id
            where s.business_date is not null'
        loop
          perform private.run_auto_packer_cleaning_sync(v_date.business_date);
        end loop;
      end if;

      if tg_op in ('INSERT','UPDATE') then
        for v_date in execute
          'select distinct s.business_date
             from new_rows r
             join public.pp_shifts s on s.id=r.shift_id
            where s.business_date is not null'
        loop
          perform private.run_auto_packer_cleaning_sync(v_date.business_date);
        end loop;
      end if;

      return null;
    end;
    $function$;

CREATE OR REPLACE FUNCTION public.replace_packing_plant_shift_stoppages(p_shift_id uuid, p_stoppages jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
    declare
      v_business_date date;
      v_previous_guard text;
    begin
      if not private.is_active_user() then
        raise exception 'Active portal account required';
      end if;
      if not exists (
        select 1 from public.profiles
        where id=auth.uid() and role in ('admin','uploader')
      ) then
        raise exception 'Uploader or administrator access required';
      end if;
      if jsonb_typeof(coalesce(p_stoppages,'[]'::jsonb)) <> 'array' then
        raise exception 'Stoppage rows must be supplied as a JSON array';
      end if;

      select business_date into v_business_date
        from public.pp_shifts
       where id=p_shift_id;
      if v_business_date is null then
        raise exception 'Packing Plant shift record not found';
      end if;

      if exists (
        select 1
          from jsonb_to_recordset(coalesce(p_stoppages,'[]'::jsonb)) as x(
            packer_code text,start_minute integer,end_minute integer,
            category text,reason_id uuid,reason_snapshot text,stoppage_classification text
          )
         where packer_code not in ('P1','P2','P3','BULK')
            or start_minute is null or end_minute is null
            or start_minute < 0 or end_minute > 1440 or end_minute <= start_minute
      ) then
        raise exception 'Invalid stoppage interval supplied';
      end if;

      v_previous_guard := coalesce(current_setting('app.auto_packer_cleaning_internal', true),'off');
      perform set_config('app.auto_packer_cleaning_internal','on',true);

      delete from public.pp_stoppages where shift_id=p_shift_id;

      insert into public.pp_stoppages (
        shift_id,packer_code,start_minute,end_minute,category,reason_id,
        reason_snapshot,stoppage_classification
      )
      select p_shift_id,x.packer_code,x.start_minute::smallint,x.end_minute::smallint,
        coalesce(x.category,'Planned'),x.reason_id,
        coalesce(nullif(btrim(x.reason_snapshot),''),'No trucks for loading'),
        coalesce(x.stoppage_classification,'Planned')
      from jsonb_to_recordset(coalesce(p_stoppages,'[]'::jsonb)) as x(
        packer_code text,start_minute integer,end_minute integer,
        category text,reason_id uuid,reason_snapshot text,stoppage_classification text
      );

      perform set_config('app.auto_packer_cleaning_internal',v_previous_guard,true);
      perform private.run_auto_packer_cleaning_sync(v_business_date);
    end;
    $function$;



CREATE TRIGGER pp_daily_reasons_auto_packer_cleaning AFTER INSERT OR DELETE OR UPDATE ON pp_daily_stoppage_reasons FOR EACH ROW EXECUTE FUNCTION private.sync_auto_packer_cleaning_from_daily_reason();

CREATE TRIGGER pp_daily_reasons_reject_overlapping_intervals BEFORE INSERT OR UPDATE OF business_date, asset_name, start_time, end_time ON pp_daily_stoppage_reasons FOR EACH ROW EXECUTE FUNCTION private.reject_overlapping_pp_daily_stoppage_reason();

CREATE TRIGGER touch_pp_daily_stoppage_reason BEFORE UPDATE ON pp_daily_stoppage_reasons FOR EACH ROW EXECUTE FUNCTION private.touch_pp_daily_stoppage_reason();

CREATE TRIGGER pp_running_intervals_auto_packer_cleaning AFTER INSERT OR DELETE OR UPDATE ON pp_running_intervals FOR EACH ROW EXECUTE FUNCTION private.sync_auto_packer_cleaning_from_running_interval();

CREATE TRIGGER pp_running_intervals_no_overlap BEFORE INSERT OR UPDATE OF shift_id, packer_code, start_minute, end_minute ON pp_running_intervals FOR EACH ROW EXECUTE FUNCTION pp_check_running_interval_overlap();

CREATE TRIGGER pp_shifts_auto_packer_cleaning AFTER INSERT OR DELETE OR UPDATE OF business_date, shift_code ON pp_shifts FOR EACH ROW EXECUTE FUNCTION private.sync_auto_packer_cleaning_from_shift();

CREATE TRIGGER pp_stoppages_auto_cleaning_delete AFTER DELETE ON pp_stoppages REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION private.sync_auto_packer_cleaning_from_stoppage_statement();

CREATE TRIGGER pp_stoppages_auto_cleaning_insert AFTER INSERT ON pp_stoppages REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION private.sync_auto_packer_cleaning_from_stoppage_statement();

CREATE TRIGGER pp_stoppages_auto_cleaning_update AFTER UPDATE ON pp_stoppages REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION private.sync_auto_packer_cleaning_from_stoppage_statement();
