-- Staging-only least-privilege access setup.

-- Deliberately excludes anonymous table access and PUBLIC function execution.

-- Private tables remain inaccessible directly; authenticated users get schema usage only for policy helper calls.

revoke all on schema private from public, anon;

grant usage on schema public to anon, authenticated, service_role;

grant usage on schema private to authenticated;

revoke all on all tables in schema public, private from anon;

revoke all on all sequences in schema public, private from anon;

revoke execute on all functions in schema public, private from public, anon;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

grant usage, select, update on all sequences in schema public to authenticated, service_role;

grant execute on function "private"."apply_viewer_date_range"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "private"."assert_viewer_date_access"(p_date date) to "authenticated";

grant execute on function "private"."assert_viewer_month_access"(p_month date) to "authenticated";

grant execute on function "private"."can_manage_packing_bags"() to "authenticated";

grant execute on function "private"."can_upload"() to "authenticated";

grant execute on function "private"."is_active_user"() to "authenticated";

grant execute on function "private"."is_admin"() to "authenticated";

grant execute on function "private"."viewer_date_bounds"() to "authenticated";

grant execute on function "public"."admin_delete_flash_message"(p_id uuid) to "authenticated";

grant execute on function "public"."admin_delete_flash_message"(p_id uuid) to "service_role";

grant execute on function "public"."admin_list_app_users"() to "authenticated";

grant execute on function "public"."admin_list_app_users"() to "service_role";

grant execute on function "public"."admin_list_flash_messages"() to "authenticated";

grant execute on function "public"."admin_list_flash_messages"() to "service_role";

grant execute on function "public"."admin_reset_viewer_device"(p_user_id uuid) to "authenticated";

grant execute on function "public"."admin_reset_viewer_device"(p_user_id uuid) to "service_role";

grant execute on function "public"."admin_save_flash_message"(p_id uuid, p_message text, p_priority integer, p_style text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_is_active boolean) to "authenticated";

grant execute on function "public"."admin_save_flash_message"(p_id uuid, p_message text, p_priority integer, p_style text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_is_active boolean) to "service_role";

grant execute on function "public"."admin_save_flash_settings"(p_cement_daily_target_qty numeric, p_clinker_daily_target_qty numeric, p_automatic_enabled boolean) to "authenticated";

grant execute on function "public"."admin_save_flash_settings"(p_cement_daily_target_qty numeric, p_clinker_daily_target_qty numeric, p_automatic_enabled boolean) to "service_role";

grant execute on function "public"."admin_update_viewer"(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb) to "authenticated";

grant execute on function "public"."admin_update_viewer"(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb) to "service_role";

grant execute on function "public"."admin_update_viewer_access_v3"(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb, p_date_access text, p_allow_whatsapp boolean, p_allow_csv boolean, p_custom_from_date date, p_custom_to_date date) to "authenticated";

grant execute on function "public"."admin_update_viewer_access_v3"(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb, p_date_access text, p_allow_whatsapp boolean, p_allow_csv boolean, p_custom_from_date date, p_custom_to_date date) to "service_role";

grant execute on function "public"."admin_update_viewer_v2"(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb) to "authenticated";

grant execute on function "public"."admin_update_viewer_v2"(p_user_id uuid, p_full_name text, p_is_active boolean, p_report_keys jsonb) to "service_role";

grant execute on function "public"."commit_report_lines"(p_import_id uuid, p_expected_count integer) to "authenticated";

grant execute on function "public"."commit_report_lines"(p_import_id uuid, p_expected_count integer) to "service_role";

grant execute on function "public"."complete_initial_password_change"() to "authenticated";

grant execute on function "public"."complete_initial_password_change"() to "service_role";

grant execute on function "public"."delete_packing_bag_receipt"(p_receipt_id uuid) to "authenticated";

grant execute on function "public"."delete_packing_bag_receipt"(p_receipt_id uuid) to "service_role";

grant execute on function "public"."get_app_flash_messages"() to "authenticated";

grant execute on function "public"."get_app_flash_messages"() to "service_role";

grant execute on function "public"."get_clinker_customer_report"(p_date date) to "authenticated";

grant execute on function "public"."get_clinker_customer_report"(p_date date) to "service_role";

grant execute on function "public"."get_invoice_filter_suggestions"(p_field text, p_query text, p_months jsonb, p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_invoice_filter_suggestions"(p_field text, p_query text, p_months jsonb, p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_invoice_wise_report"(p_month date, p_invno text, p_dispatchdate text, p_customer text, p_warehouse text, p_itemcode text, p_saleschannel text, p_oano text, p_packslipno text, p_vehicleno text, p_shippingstate text, p_district text, p_transporter text, p_limit integer) to "authenticated";

grant execute on function "public"."get_invoice_wise_report"(p_month date, p_invno text, p_dispatchdate text, p_customer text, p_warehouse text, p_itemcode text, p_saleschannel text, p_oano text, p_packslipno text, p_vehicleno text, p_shippingstate text, p_district text, p_transporter text, p_limit integer) to "service_role";

grant execute on function "public"."get_invoice_wise_report_v2"(p_months jsonb, p_date_from date, p_date_to date, p_invno text, p_dispatchdate text, p_customer text, p_warehouse text, p_itemcode text, p_saleschannel text, p_oano text, p_packslipno text, p_vehicleno text, p_shippingstate text, p_district text, p_transporter text, p_limit integer) to "authenticated";

grant execute on function "public"."get_invoice_wise_report_v2"(p_months jsonb, p_date_from date, p_date_to date, p_invno text, p_dispatchdate text, p_customer text, p_warehouse text, p_itemcode text, p_saleschannel text, p_oano text, p_packslipno text, p_vehicleno text, p_shippingstate text, p_district text, p_transporter text, p_limit integer) to "service_role";

grant execute on function "public"."get_latest_data_upload"() to "authenticated";

grant execute on function "public"."get_latest_data_upload"() to "service_role";

grant execute on function "public"."get_latest_data_upload_details"() to "authenticated";

grant execute on function "public"."get_latest_data_upload_details"() to "service_role";

grant execute on function "public"."get_month_wise_yearly_report"(p_fy_start integer) to "authenticated";

grant execute on function "public"."get_month_wise_yearly_report"(p_fy_start integer) to "service_role";

grant execute on function "public"."get_my_app_access"() to "authenticated";

grant execute on function "public"."get_my_app_access"() to "service_role";

grant execute on function "public"."get_packing_bag_ledger"(p_from date, p_to date) to "authenticated";

grant execute on function "public"."get_packing_bag_ledger"(p_from date, p_to date) to "service_role";

grant execute on function "public"."get_packing_bag_stock_statement"(p_date date) to "authenticated";

grant execute on function "public"."get_packing_bag_stock_statement"(p_date date) to "service_role";

grant execute on function "public"."get_packing_plant_daily_stoppage_report"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_packing_plant_daily_stoppage_report"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_packing_plant_historical_stoppage_report"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_packing_plant_historical_stoppage_report"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_packing_plant_integrated_report"(p_report_key text, p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_packing_plant_integrated_report"(p_report_key text, p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_packing_plant_performance_report"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_packing_plant_performance_report"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_packing_plant_stoppage_report"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_packing_plant_stoppage_report"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_pp_bulk_loading_transactions"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_pp_bulk_loading_transactions"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_pp_dispatch_matches"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_pp_dispatch_matches"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_report_daily_totals"() to "authenticated";

grant execute on function "public"."get_report_daily_totals"() to "service_role";

grant execute on function "public"."get_scrap_invoice_filter_suggestions"(p_field text, p_query text, p_months jsonb, p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_scrap_invoice_filter_suggestions"(p_field text, p_query text, p_months jsonb, p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."get_scrap_invoice_wise_report"(p_date date) to "authenticated";

grant execute on function "public"."get_scrap_invoice_wise_report"(p_date date) to "service_role";

grant execute on function "public"."get_scrap_invoice_wise_report_v2"(p_months jsonb, p_date_from date, p_date_to date, p_invno text, p_invoicedate text, p_itemcode text, p_customercode text, p_customer text, p_vehicleno text, p_destination text, p_state text, p_limit integer) to "authenticated";

grant execute on function "public"."get_scrap_invoice_wise_report_v2"(p_months jsonb, p_date_from date, p_date_to date, p_invno text, p_invoicedate text, p_itemcode text, p_customercode text, p_customer text, p_vehicleno text, p_destination text, p_state text, p_limit integer) to "service_role";

grant execute on function "public"."get_scrap_sales_report"(p_date date) to "authenticated";

grant execute on function "public"."get_scrap_sales_report"(p_date date) to "service_role";

grant execute on function "public"."get_shift_incharge"(p_report_type text, p_report_date date) to "authenticated";

grant execute on function "public"."get_shift_incharge"(p_report_type text, p_report_date date) to "service_role";

grant execute on function "public"."get_state_district_report"(p_date date) to "authenticated";

grant execute on function "public"."get_state_district_report"(p_date date) to "service_role";

grant execute on function "public"."get_trade_non_dispatches"(p_month date) to "authenticated";

grant execute on function "public"."get_trade_non_dispatches"(p_month date) to "service_role";

grant execute on function "public"."get_transporter_day_wise_report"(p_date date) to "authenticated";

grant execute on function "public"."get_transporter_day_wise_report"(p_date date) to "service_role";

grant execute on function "public"."get_transporter_dispatch_report"(p_date date) to "authenticated";

grant execute on function "public"."get_transporter_dispatch_report"(p_date date) to "service_role";

grant execute on function "public"."get_under_loading_report"(p_date date) to "authenticated";

grant execute on function "public"."get_under_loading_report"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_latest_dates"(p_date date) to "authenticated";

grant execute on function "public"."get_weighbridge_latest_dates"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_outside_report"(p_date date) to "authenticated";

grant execute on function "public"."get_weighbridge_outside_report"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_pending_report"(p_date date) to "authenticated";

grant execute on function "public"."get_weighbridge_pending_report"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_product_summary"(p_date date) to "authenticated";

grant execute on function "public"."get_weighbridge_product_summary"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_raw_material_report"(p_date_from date, p_date_to date, p_pass_no text, p_rf_code text, p_vehicle_no text, p_dc_no text, p_material text, p_supplier text, p_transporter text, p_shift text, p_limit integer) to "authenticated";

grant execute on function "public"."get_weighbridge_raw_material_report"(p_date_from date, p_date_to date, p_pass_no text, p_rf_code text, p_vehicle_no text, p_dc_no text, p_material text, p_supplier text, p_transporter text, p_shift text, p_limit integer) to "service_role";

grant execute on function "public"."get_weighbridge_report"(p_date date) to "authenticated";

grant execute on function "public"."get_weighbridge_report"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_report_base"(p_date date) to "service_role";

grant execute on function "public"."get_weighbridge_transaction_report"(p_date_from date, p_date_to date) to "authenticated";

grant execute on function "public"."get_weighbridge_transaction_report"(p_date_from date, p_date_to date) to "service_role";

grant execute on function "public"."pp_check_running_interval_overlap"() to "authenticated";

grant execute on function "public"."pp_check_running_interval_overlap"() to "service_role";

grant execute on function "public"."record_app_login_failure"(p_user_id uuid) to "service_role";

grant execute on function "public"."release_my_viewer_device"() to "authenticated";

grant execute on function "public"."release_my_viewer_device"() to "service_role";

grant execute on function "public"."replace_packing_plant_shift_stoppages"(p_shift_id uuid, p_stoppages jsonb) to "authenticated";

grant execute on function "public"."replace_packing_plant_shift_stoppages"(p_shift_id uuid, p_stoppages jsonb) to "service_role";

grant execute on function "public"."replace_pp_attendance_range"(p_date_from date, p_date_to date, p_rows jsonb, p_expected_count integer) to "authenticated";

grant execute on function "public"."replace_pp_attendance_range"(p_date_from date, p_date_to date, p_rows jsonb, p_expected_count integer) to "service_role";

grant execute on function "public"."replace_weighbridge_snapshot"(p_kind text, p_rows jsonb, p_source_file text) to "authenticated";

grant execute on function "public"."replace_weighbridge_snapshot"(p_kind text, p_rows jsonb, p_source_file text) to "service_role";

grant execute on function "public"."reset_app_login_security"(p_user_id uuid) to "service_role";

grant execute on function "public"."save_cancelled_dispatch_invoices"(p_rows jsonb) to "authenticated";

grant execute on function "public"."save_cancelled_dispatch_invoices"(p_rows jsonb) to "service_role";

grant execute on function "public"."save_cement_dispatch_details"(p_rows jsonb) to "authenticated";

grant execute on function "public"."save_cement_dispatch_details"(p_rows jsonb) to "service_role";

grant execute on function "public"."save_clinker_dispatch_details"(p_rows jsonb) to "authenticated";

grant execute on function "public"."save_clinker_dispatch_details"(p_rows jsonb) to "service_role";

grant execute on function "public"."save_packing_bag_opening_balance"(p_bag_type_id uuid, p_financial_year_start date, p_quantity numeric) to "authenticated";

grant execute on function "public"."save_packing_bag_opening_balance"(p_bag_type_id uuid, p_financial_year_start date, p_quantity numeric) to "service_role";

grant execute on function "public"."save_packing_bag_receipts"(p_entries jsonb) to "authenticated";

grant execute on function "public"."save_packing_bag_receipts"(p_entries jsonb) to "service_role";

grant execute on function "public"."save_packing_bag_type"(p_code text, p_name text, p_product_codes text[], p_sales_channels text[], p_bags_per_mt numeric, p_damage_rate numeric, p_sort_order integer) to "authenticated";

grant execute on function "public"."save_packing_bag_type"(p_code text, p_name text, p_product_codes text[], p_sales_channels text[], p_bags_per_mt numeric, p_damage_rate numeric, p_sort_order integer) to "service_role";

grant execute on function "public"."save_packing_bag_usage_upload"(p_entries jsonb) to "authenticated";

grant execute on function "public"."save_packing_bag_usage_upload"(p_entries jsonb) to "service_role";

grant execute on function "public"."save_report_history"(p_year_type text, p_source_file_name text, p_source_row_count integer, p_source_checksum text, p_reports jsonb) to "authenticated";

grant execute on function "public"."save_report_history"(p_year_type text, p_source_file_name text, p_source_row_count integer, p_source_checksum text, p_reports jsonb) to "service_role";

grant execute on function "public"."save_report_upload"(p_report_date date, p_year_type text, p_source_file_name text, p_source_row_count integer, p_source_checksum text, p_summaries jsonb) to "authenticated";

grant execute on function "public"."save_report_upload"(p_report_date date, p_year_type text, p_source_file_name text, p_source_row_count integer, p_source_checksum text, p_summaries jsonb) to "service_role";

grant execute on function "public"."save_scrap_sales"(p_rows jsonb) to "authenticated";

grant execute on function "public"."save_scrap_sales"(p_rows jsonb) to "service_role";

grant execute on function "public"."save_shift_incharge"(p_report_type text, p_shift_incharge_name text) to "authenticated";

grant execute on function "public"."save_shift_incharge"(p_report_type text, p_shift_incharge_name text) to "service_role";

grant execute on function "public"."save_weighbridge_completed"(p_rows jsonb, p_source_file text) to "authenticated";

grant execute on function "public"."save_weighbridge_completed"(p_rows jsonb, p_source_file text) to "service_role";

grant execute on function "public"."stage_report_lines"(p_import_id uuid, p_lines jsonb) to "authenticated";

grant execute on function "public"."stage_report_lines"(p_import_id uuid, p_lines jsonb) to "service_role";

grant execute on function "public"."update_packing_bag_receipt"(p_receipt_id uuid, p_bag_type_id uuid, p_receipt_date date, p_quantity numeric, p_source_ref text, p_remarks text) to "authenticated";

grant execute on function "public"."update_packing_bag_receipt"(p_receipt_id uuid, p_bag_type_id uuid, p_receipt_date date, p_quantity numeric, p_source_ref text, p_remarks text) to "service_role";

-- No direct grants are given on private tables; backend SECURITY DEFINER functions own access.
