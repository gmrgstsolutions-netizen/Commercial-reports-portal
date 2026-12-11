/*
 * Generated reference snapshot from the production database schema.
 * Generated on 2026-12-11 for isolated staging reconstruction.
 * Contains schema/type metadata only; no production records or credentials.
 * Do not use this file as a substitute for reviewed SQL migrations.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  private: {
    Tables: {
      app_flash_messages: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_active: boolean
          message: string
          priority: number
          starts_at: string
          style: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          message: string
          priority?: number
          starts_at?: string
          style?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          message?: string
          priority?: number
          starts_at?: string
          style?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_flash_settings: {
        Row: {
          automatic_enabled: boolean
          cement_daily_target_qty: number
          clinker_daily_target_qty: number
          daily_target_qty: number
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          automatic_enabled?: boolean
          cement_daily_target_qty?: number
          clinker_daily_target_qty?: number
          daily_target_qty?: number
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          automatic_enabled?: boolean
          cement_daily_target_qty?: number
          clinker_daily_target_qty?: number
          daily_target_qty?: number
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cancelled_dispatch_invoices: {
        Row: {
          invoice_date: string | null
          invoice_no: string
          invoice_type: string
          uploaded_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          invoice_date?: string | null
          invoice_no: string
          invoice_type?: string
          uploaded_at?: string
          uploaded_by?: string
        }
        Update: {
          invoice_date?: string | null
          invoice_no?: string
          invoice_type?: string
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      cement_dispatch_details: {
        Row: {
          cgst: number | null
          customer_name: string
          dispatch_date: string | null
          district_name: string | null
          igst: number | null
          invoice_amount: number | null
          invoice_no: string
          line_key: string
          oa_no: string | null
          packslip_no: string | null
          product_code: string | null
          qty: number | null
          sales_channel: string | null
          sgst: number | null
          state_name: string | null
          taxable_value: number | null
          total_tax: number | null
          total_value: number | null
          transporter_code: string | null
          transporter_name: string | null
          updated_at: string
          updated_by: string | null
          vehicle_no: string
          warehouse: string | null
        }
        ComputedFields: never
        Insert: {
          cgst?: number | null
          customer_name?: string
          dispatch_date?: string | null
          district_name?: string | null
          igst?: number | null
          invoice_amount?: number | null
          invoice_no: string
          line_key?: string
          oa_no?: string | null
          packslip_no?: string | null
          product_code?: string | null
          qty?: number | null
          sales_channel?: string | null
          sgst?: number | null
          state_name?: string | null
          taxable_value?: number | null
          total_tax?: number | null
          total_value?: number | null
          transporter_code?: string | null
          transporter_name?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_no?: string
          warehouse?: string | null
        }
        Update: {
          cgst?: number | null
          customer_name?: string
          dispatch_date?: string | null
          district_name?: string | null
          igst?: number | null
          invoice_amount?: number | null
          invoice_no?: string
          line_key?: string
          oa_no?: string | null
          packslip_no?: string | null
          product_code?: string | null
          qty?: number | null
          sales_channel?: string | null
          sgst?: number | null
          state_name?: string | null
          taxable_value?: number | null
          total_tax?: number | null
          total_value?: number | null
          transporter_code?: string | null
          transporter_name?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_no?: string
          warehouse?: string | null
        }
        Relationships: []
      }
      clinker_dispatch_invoices: {
        Row: {
          company_code: string | null
          customer_code: string | null
          customer_name: string | null
          destination_code: string | null
          destination_name: string | null
          dispatch_date: string
          district_code: string | null
          district_name: string | null
          imported_at: string
          invoice_date: string
          invoice_no: string
          invoice_type: string | null
          mandal_code: string | null
          mandal_name: string | null
          order_no: string | null
          ou_code: string | null
          product_code: string
          qty: number
          source_file_name: string | null
          source_key: string
          state_code: string | null
          state_name: string | null
          transporter_code: string | null
          vehicle_no: string
          warehouse: string | null
        }
        ComputedFields: never
        Insert: {
          company_code?: string | null
          customer_code?: string | null
          customer_name?: string | null
          destination_code?: string | null
          destination_name?: string | null
          dispatch_date: string
          district_code?: string | null
          district_name?: string | null
          imported_at?: string
          invoice_date: string
          invoice_no: string
          invoice_type?: string | null
          mandal_code?: string | null
          mandal_name?: string | null
          order_no?: string | null
          ou_code?: string | null
          product_code: string
          qty: number
          source_file_name?: string | null
          source_key: string
          state_code?: string | null
          state_name?: string | null
          transporter_code?: string | null
          vehicle_no: string
          warehouse?: string | null
        }
        Update: {
          company_code?: string | null
          customer_code?: string | null
          customer_name?: string | null
          destination_code?: string | null
          destination_name?: string | null
          dispatch_date?: string
          district_code?: string | null
          district_name?: string | null
          imported_at?: string
          invoice_date?: string
          invoice_no?: string
          invoice_type?: string | null
          mandal_code?: string | null
          mandal_name?: string | null
          order_no?: string | null
          ou_code?: string | null
          product_code?: string
          qty?: number
          source_file_name?: string | null
          source_key?: string
          state_code?: string | null
          state_name?: string | null
          transporter_code?: string | null
          vehicle_no?: string
          warehouse?: string | null
        }
        Relationships: []
      }
      clinker_dispatch_source_files: {
        Row: {
          completed_at: string
          invoice_count: number
          period_from: string
          period_to: string
          source_file_name: string
          source_key: string
          total_qty: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          invoice_count: number
          period_from: string
          period_to: string
          source_file_name: string
          source_key: string
          total_qty: number
        }
        Update: {
          completed_at?: string
          invoice_count?: number
          period_from?: string
          period_to?: string
          source_file_name?: string
          source_key?: string
          total_qty?: number
        }
        Relationships: []
      }
      packing_bag_stock_baselines: {
        Row: {
          as_of_date: string
          bag_type_id: string
          closing_balance: number
          consumption_mtd: number
          consumption_od: number
          consumption_ytd: number
          damages_mtd: number
          damages_od: number
          damages_ytd: number
          opening_balance: number
          receipts_mtd: number
          receipts_od: number
          receipts_ytd: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          as_of_date: string
          bag_type_id: string
          closing_balance: number
          consumption_mtd?: number
          consumption_od?: number
          consumption_ytd?: number
          damages_mtd?: number
          damages_od?: number
          damages_ytd?: number
          opening_balance: number
          receipts_mtd?: number
          receipts_od?: number
          receipts_ytd?: number
          updated_at?: string
        }
        Update: {
          as_of_date?: string
          bag_type_id?: string
          closing_balance?: number
          consumption_mtd?: number
          consumption_od?: number
          consumption_ytd?: number
          damages_mtd?: number
          damages_od?: number
          damages_ytd?: number
          opening_balance?: number
          receipts_mtd?: number
          receipts_od?: number
          receipts_ytd?: number
          updated_at?: string
        }
        Relationships: []
      }
      packing_plant_quantity_reconciliation_audit: {
        Row: {
          adjusted_production_mt: number
          adjustment_delta_mt: number
          adjustment_method: string
          asset_name: string
          batch_id: string
          business_date: string
          created_at: string
          dispatch_mode: string
          dispatch_product_codes: string[]
          dispatch_target_mt: number
          exception_reason: string | null
          grade: string
          id: string
          original_production_mt: number
          status: string
        }
        ComputedFields: never
        Insert: {
          adjusted_production_mt: number
          adjustment_delta_mt: number
          adjustment_method: string
          asset_name: string
          batch_id: string
          business_date: string
          created_at?: string
          dispatch_mode: string
          dispatch_product_codes?: string[]
          dispatch_target_mt: number
          exception_reason?: string | null
          grade: string
          id?: string
          original_production_mt: number
          status: string
        }
        Update: {
          adjusted_production_mt?: number
          adjustment_delta_mt?: number
          adjustment_method?: string
          asset_name?: string
          batch_id?: string
          business_date?: string
          created_at?: string
          dispatch_mode?: string
          dispatch_product_codes?: string[]
          dispatch_target_mt?: number
          exception_reason?: string | null
          grade?: string
          id?: string
          original_production_mt?: number
          status?: string
        }
        Relationships: []
      }
      report_import_lines: {
        Row: {
          carrier_code: string | null
          created_at: string
          customer_name: string | null
          district_name: string | null
          import_id: string
          kind: string
          line_key: string
          order_no: string | null
          owner_id: string
          product_code: string
          product_name: string
          qty: number
          report_date: string
          source_ref: string | null
          state_name: string | null
          truck: string
          truck_count: number
        }
        ComputedFields: never
        Insert: {
          carrier_code?: string | null
          created_at?: string
          customer_name?: string | null
          district_name?: string | null
          import_id: string
          kind: string
          line_key: string
          order_no?: string | null
          owner_id: string
          product_code: string
          product_name: string
          qty: number
          report_date: string
          source_ref?: string | null
          state_name?: string | null
          truck?: string
          truck_count?: number
        }
        Update: {
          carrier_code?: string | null
          created_at?: string
          customer_name?: string | null
          district_name?: string | null
          import_id?: string
          kind?: string
          line_key?: string
          order_no?: string | null
          owner_id?: string
          product_code?: string
          product_name?: string
          qty?: number
          report_date?: string
          source_ref?: string | null
          state_name?: string | null
          truck?: string
          truck_count?: number
        }
        Relationships: []
      }
      report_saved_lines: {
        Row: {
          carrier_code: string | null
          customer_name: string | null
          district_name: string | null
          kind: string
          line_key: string
          order_no: string | null
          product_code: string
          product_name: string
          qty: number
          report_date: string
          source_ref: string | null
          state_name: string | null
          truck: string
          truck_count: number
        }
        ComputedFields: never
        Insert: {
          carrier_code?: string | null
          customer_name?: string | null
          district_name?: string | null
          kind: string
          line_key: string
          order_no?: string | null
          product_code: string
          product_name: string
          qty: number
          report_date: string
          source_ref?: string | null
          state_name?: string | null
          truck?: string
          truck_count?: number
        }
        Update: {
          carrier_code?: string | null
          customer_name?: string | null
          district_name?: string | null
          kind?: string
          line_key?: string
          order_no?: string | null
          product_code?: string
          product_name?: string
          qty?: number
          report_date?: string
          source_ref?: string | null
          state_name?: string | null
          truck?: string
          truck_count?: number
        }
        Relationships: []
      }
      scrap_sales: {
        Row: {
          basic_value: number
          cgst: number
          customer_code: string
          customer_name: string
          destination_name: string
          district_name: string
          igst: number
          invoice_date: string
          invoice_no: string
          item_code: string
          line_key: string
          mandal_name: string
          quantity: number
          sales_channel: string
          sgst: number
          state_name: string
          tax: number
          total_value: number
          uploaded_at: string
          uploaded_by: string
          vehicle_no: string
          warehouse: string
        }
        ComputedFields: never
        Insert: {
          basic_value?: number
          cgst?: number
          customer_code?: string
          customer_name?: string
          destination_name?: string
          district_name?: string
          igst?: number
          invoice_date: string
          invoice_no: string
          item_code: string
          line_key: string
          mandal_name?: string
          quantity: number
          sales_channel?: string
          sgst?: number
          state_name?: string
          tax?: number
          total_value?: number
          uploaded_at?: string
          uploaded_by?: string
          vehicle_no?: string
          warehouse?: string
        }
        Update: {
          basic_value?: number
          cgst?: number
          customer_code?: string
          customer_name?: string
          destination_name?: string
          district_name?: string
          igst?: number
          invoice_date?: string
          invoice_no?: string
          item_code?: string
          line_key?: string
          mandal_name?: string
          quantity?: number
          sales_channel?: string
          sgst?: number
          state_name?: string
          tax?: number
          total_value?: number
          uploaded_at?: string
          uploaded_by?: string
          vehicle_no?: string
          warehouse?: string
        }
        Relationships: []
      }
      shift_incharge_signoffs: {
        Row: {
          report_date: string
          report_type: string
          shift_incharge_name: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          report_date: string
          report_type: string
          shift_incharge_name: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          report_date?: string
          report_type?: string
          shift_incharge_name?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: []
      }
      viewer_app_permissions: {
        Row: {
          allow_csv: boolean
          allow_whatsapp: boolean
          custom_from_date: string | null
          custom_to_date: string | null
          date_access: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_csv?: boolean
          allow_whatsapp?: boolean
          custom_from_date?: string | null
          custom_to_date?: string | null
          date_access?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          allow_csv?: boolean
          allow_whatsapp?: boolean
          custom_from_date?: string | null
          custom_to_date?: string | null
          date_access?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      viewer_device_sessions: {
        Row: {
          last_seen_at: string
          registered_at: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          registered_at?: string
          session_id: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          registered_at?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      viewer_report_permissions: {
        Row: {
          allowed: boolean
          report_key: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          report_key: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          allowed?: boolean
          report_key?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      weighbridge_completed: {
        Row: {
          dc_date: string | null
          dc_no: string
          dc_qty: number | null
          first_date: string | null
          first_time: string | null
          first_weight: number | null
          from_place: string
          line_key: string
          material: string
          net_weight: number | null
          pass_no: string
          rf_code: string
          second_date: string
          second_time: string | null
          second_weight: number | null
          shift: string
          source_file_name: string
          supplier: string
          time_diff: string
          to_place: string
          transporter: string
          uploaded_at: string
          uploaded_by: string | null
          vehicle_no: string
          weigh_type: string
        }
        ComputedFields: never
        Insert: {
          dc_date?: string | null
          dc_no?: string
          dc_qty?: number | null
          first_date?: string | null
          first_time?: string | null
          first_weight?: number | null
          from_place?: string
          line_key: string
          material?: string
          net_weight?: number | null
          pass_no?: string
          rf_code?: string
          second_date: string
          second_time?: string | null
          second_weight?: number | null
          shift?: string
          source_file_name?: string
          supplier?: string
          time_diff?: string
          to_place?: string
          transporter?: string
          uploaded_at?: string
          uploaded_by?: string | null
          vehicle_no?: string
          weigh_type?: string
        }
        Update: {
          dc_date?: string | null
          dc_no?: string
          dc_qty?: number | null
          first_date?: string | null
          first_time?: string | null
          first_weight?: number | null
          from_place?: string
          line_key?: string
          material?: string
          net_weight?: number | null
          pass_no?: string
          rf_code?: string
          second_date?: string
          second_time?: string | null
          second_weight?: number | null
          shift?: string
          source_file_name?: string
          supplier?: string
          time_diff?: string
          to_place?: string
          transporter?: string
          uploaded_at?: string
          uploaded_by?: string | null
          vehicle_no?: string
          weigh_type?: string
        }
        Relationships: []
      }
      weighbridge_outside_gate: {
        Row: {
          dc_date: string | null
          dc_qty: number
          entry_at: string | null
          from_place: string
          invoice_weight: number | null
          line_key: string
          material: string
          rf_code: string
          source_file_name: string
          supplier: string
          to_place: string
          transporter: string
          uploaded_at: string
          uploaded_by: string | null
          vehicle_no: string
        }
        ComputedFields: never
        Insert: {
          dc_date?: string | null
          dc_qty?: number
          entry_at?: string | null
          from_place?: string
          invoice_weight?: number | null
          line_key: string
          material?: string
          rf_code?: string
          source_file_name?: string
          supplier?: string
          to_place?: string
          transporter?: string
          uploaded_at?: string
          uploaded_by?: string | null
          vehicle_no?: string
        }
        Update: {
          dc_date?: string | null
          dc_qty?: number
          entry_at?: string | null
          from_place?: string
          invoice_weight?: number | null
          line_key?: string
          material?: string
          rf_code?: string
          source_file_name?: string
          supplier?: string
          to_place?: string
          transporter?: string
          uploaded_at?: string
          uploaded_by?: string | null
          vehicle_no?: string
        }
        Relationships: []
      }
      weighbridge_under_loading: {
        Row: {
          dc_date: string | null
          dc_no: string
          dc_qty: number | null
          first_date: string | null
          first_time: string | null
          first_weight: number | null
          from_place: string
          invoice_date: string | null
          invoice_no: string
          invoice_qty: number | null
          line_key: string
          lr_date: string | null
          lr_no: string
          material: string
          pass_no: string
          po_no: string
          report_date: string | null
          rf_code: string
          shift: string
          source_file_name: string
          supplier: string
          to_place: string
          transporter: string
          uploaded_at: string
          uploaded_by: string | null
          vehicle_no: string
          weigh_type: string
        }
        ComputedFields: never
        Insert: {
          dc_date?: string | null
          dc_no?: string
          dc_qty?: number | null
          first_date?: string | null
          first_time?: string | null
          first_weight?: number | null
          from_place?: string
          invoice_date?: string | null
          invoice_no?: string
          invoice_qty?: number | null
          line_key: string
          lr_date?: string | null
          lr_no?: string
          material?: string
          pass_no?: string
          po_no?: string
          report_date?: string | null
          rf_code?: string
          shift?: string
          source_file_name?: string
          supplier?: string
          to_place?: string
          transporter?: string
          uploaded_at?: string
          uploaded_by?: string | null
          vehicle_no?: string
          weigh_type?: string
        }
        Update: {
          dc_date?: string | null
          dc_no?: string
          dc_qty?: number | null
          first_date?: string | null
          first_time?: string | null
          first_weight?: number | null
          from_place?: string
          invoice_date?: string | null
          invoice_no?: string
          invoice_qty?: number | null
          line_key?: string
          lr_date?: string | null
          lr_no?: string
          material?: string
          pass_no?: string
          po_no?: string
          report_date?: string | null
          rf_code?: string
          shift?: string
          source_file_name?: string
          supplier?: string
          to_place?: string
          transporter?: string
          uploaded_at?: string
          uploaded_by?: string | null
          vehicle_no?: string
          weigh_type?: string
        }
        Relationships: []
      }
      weighbridge_upload_log: {
        Row: {
          dataset: string
          duplicate_row_count: number
          id: number
          inserted_row_count: number
          source_file_name: string
          source_row_count: number
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          dataset: string
          duplicate_row_count?: number
          id?: never
          inserted_row_count?: number
          source_file_name?: string
          source_row_count?: number
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          dataset?: string
          duplicate_row_count?: number
          id?: never
          inserted_row_count?: number
          source_file_name?: string
          source_row_count?: number
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_viewer_date_range: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: {
          date_from: string
          date_to: string
        }[]
      }
      assert_viewer_date_access: {
        Args: { p_date: string }
        Returns: undefined
      }
      assert_viewer_device_session: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      assert_viewer_month_access: {
        Args: { p_month: string }
        Returns: undefined
      }
      can_manage_packing_bags: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_upload: { Args: Record<PropertyKey, never>; Returns: boolean }
      clinker_customer_report_data: { Args: { p_date: string }; Returns: Json }
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      packing_bag_usage_daily: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bag_type_id: string
          consumption_qty: number
          damages_qty: number
          dispatch_consumption: number
          dispatch_damages: number
          has_upload: boolean
          usage_date: string
        }[]
      }
      run_auto_packer_cleaning_sync: {
        Args: { p_business_date: string }
        Returns: undefined
      }
      sync_auto_packer_cleaning_for_date: {
        Args: { p_shift_date: string }
        Returns: undefined
      }
      viewer_date_bounds: {
        Args: Record<PropertyKey, never>
        Returns: {
          max_date: string
          min_date: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_login_security: {
        Row: {
          failed_attempts: number
          is_locked: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          failed_attempts?: number
          is_locked?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          failed_attempts?: number
          is_locked?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_login_security_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_report_activity: {
        Row: {
          id: number
          opened_at: string
          report_key: string
          report_name: string
          selected_from_date: string | null
          selected_to_date: string | null
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          opened_at?: string
          report_key: string
          report_name: string
          selected_from_date?: string | null
          selected_to_date?: string | null
          session_id?: string | null
          user_id: string
        }
        Update: {
          id?: number
          opened_at?: string
          report_key?: string
          report_name?: string
          selected_from_date?: string | null
          selected_to_date?: string | null
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_report_activity_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "app_user_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_report_activity_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_user_sessions: {
        Row: {
          app_version: string
          created_at: string
          device_label: string
          id: string
          is_active: boolean
          last_seen_at: string
          login_at: string
          logout_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string
          created_at?: string
          device_label?: string
          id: string
          is_active?: boolean
          last_seen_at?: string
          login_at?: string
          logout_at?: string | null
          user_id: string
        }
        Update: {
          app_version?: string
          created_at?: string
          device_label?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string
          login_at?: string
          logout_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_user_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      packing_bag_opening_balances: {
        Row: {
          bag_type_id: string
          created_at: string
          created_by: string
          financial_year_start: string
          id: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bag_type_id: string
          created_at?: string
          created_by?: string
          financial_year_start: string
          id?: string
          quantity: number
          updated_at?: string
        }
        Update: {
          bag_type_id?: string
          created_at?: string
          created_by?: string
          financial_year_start?: string
          id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "packing_bag_opening_balances_bag_type_id_fkey"
            columns: ["bag_type_id"]
            isOneToOne: false
            referencedRelation: "packing_bag_types"
            referencedColumns: ["id"]
          },
        ]
      }
      packing_bag_receipts: {
        Row: {
          bag_type_id: string
          created_at: string
          created_by: string
          id: string
          quantity: number
          receipt_date: string
          remarks: string | null
          source_ref: string | null
        }
        ComputedFields: never
        Insert: {
          bag_type_id: string
          created_at?: string
          created_by?: string
          id?: string
          quantity: number
          receipt_date: string
          remarks?: string | null
          source_ref?: string | null
        }
        Update: {
          bag_type_id?: string
          created_at?: string
          created_by?: string
          id?: string
          quantity?: number
          receipt_date?: string
          remarks?: string | null
          source_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "packing_bag_receipts_bag_type_id_fkey"
            columns: ["bag_type_id"]
            isOneToOne: false
            referencedRelation: "packing_bag_types"
            referencedColumns: ["id"]
          },
        ]
      }
      packing_bag_types: {
        Row: {
          bags_per_mt: number
          code: string
          created_at: string
          damage_rate: number
          description: string | null
          id: string
          is_active: boolean
          item_code: string | null
          name: string
          product_codes: string[]
          sales_channels: string[]
          sort_order: number
          uom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bags_per_mt?: number
          code: string
          created_at?: string
          damage_rate?: number
          description?: string | null
          id?: string
          is_active?: boolean
          item_code?: string | null
          name: string
          product_codes?: string[]
          sales_channels?: string[]
          sort_order?: number
          uom?: string
          updated_at?: string
        }
        Update: {
          bags_per_mt?: number
          code?: string
          created_at?: string
          damage_rate?: number
          description?: string | null
          id?: string
          is_active?: boolean
          item_code?: string | null
          name?: string
          product_codes?: string[]
          sales_channels?: string[]
          sort_order?: number
          uom?: string
          updated_at?: string
        }
        Relationships: []
      }
      packing_bag_usage_uploads: {
        Row: {
          bag_type_id: string
          consumption_qty: number
          created_at: string
          created_by: string | null
          damages_qty: number
          id: string
          remarks: string | null
          updated_at: string
          usage_date: string
        }
        ComputedFields: never
        Insert: {
          bag_type_id: string
          consumption_qty?: number
          created_at?: string
          created_by?: string | null
          damages_qty?: number
          id?: string
          remarks?: string | null
          updated_at?: string
          usage_date: string
        }
        Update: {
          bag_type_id?: string
          consumption_qty?: number
          created_at?: string
          created_by?: string | null
          damages_qty?: number
          id?: string
          remarks?: string | null
          updated_at?: string
          usage_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "packing_bag_usage_uploads_bag_type_id_fkey"
            columns: ["bag_type_id"]
            isOneToOne: false
            referencedRelation: "packing_bag_types"
            referencedColumns: ["id"]
          },
        ]
      }
      packing_plant_grade_performance_daily: {
        Row: {
          asset_name: string
          business_date: string
          created_at: string
          grade: string
          production_mt: number
          running_hours: number
          source_file: string | null
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          asset_name: string
          business_date: string
          created_at?: string
          grade: string
          production_mt?: number
          running_hours?: number
          source_file?: string | null
          updated_at?: string
          uploaded_by?: string
        }
        Update: {
          asset_name?: string
          business_date?: string
          created_at?: string
          grade?: string
          production_mt?: number
          running_hours?: number
          source_file?: string | null
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      packing_plant_historical_stoppage_reason_daily: {
        Row: {
          asset_name: string
          business_date: string
          created_at: string
          id: string
          reason_description: string | null
          reason_description_source_file: string | null
          reason_description_uploaded_at: string | null
          reason_description_uploaded_by: string | null
          source_file: string | null
          source_sheet: string | null
          stoppage_hours: number
          stoppage_reason: string
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          asset_name: string
          business_date: string
          created_at?: string
          id?: string
          reason_description?: string | null
          reason_description_source_file?: string | null
          reason_description_uploaded_at?: string | null
          reason_description_uploaded_by?: string | null
          source_file?: string | null
          source_sheet?: string | null
          stoppage_hours?: number
          stoppage_reason: string
          updated_at?: string
          uploaded_by?: string
        }
        Update: {
          asset_name?: string
          business_date?: string
          created_at?: string
          id?: string
          reason_description?: string | null
          reason_description_source_file?: string | null
          reason_description_uploaded_at?: string | null
          reason_description_uploaded_by?: string | null
          source_file?: string | null
          source_sheet?: string | null
          stoppage_hours?: number
          stoppage_reason?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      packing_plant_historical_stoppage_summary_daily: {
        Row: {
          asset_name: string
          available_hours: number
          avg_packer_tph: number | null
          business_date: string
          created_at: string
          dispatch_mt: number | null
          id: string
          running_hours: number
          source_file: string | null
          source_sheet: string | null
          total_stoppage_hours: number
          updated_at: string
          uploaded_by: string
          utilisation_percent: number | null
        }
        ComputedFields: never
        Insert: {
          asset_name: string
          available_hours?: number
          avg_packer_tph?: number | null
          business_date: string
          created_at?: string
          dispatch_mt?: number | null
          id?: string
          running_hours?: number
          source_file?: string | null
          source_sheet?: string | null
          total_stoppage_hours?: number
          updated_at?: string
          uploaded_by?: string
          utilisation_percent?: number | null
        }
        Update: {
          asset_name?: string
          available_hours?: number
          avg_packer_tph?: number | null
          business_date?: string
          created_at?: string
          dispatch_mt?: number | null
          id?: string
          running_hours?: number
          source_file?: string | null
          source_sheet?: string | null
          total_stoppage_hours?: number
          updated_at?: string
          uploaded_by?: string
          utilisation_percent?: number | null
        }
        Relationships: []
      }
      pp_attendance: {
        Row: {
          attendance_status: string
          business_date: string
          created_at: string
          created_by: string
          duty_classification: string
          employee_id: string
          id: string
          overtime_hours: number
          shift_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_status?: string
          business_date: string
          created_at?: string
          created_by: string
          duty_classification?: string
          employee_id: string
          id?: string
          overtime_hours?: number
          shift_code: string
          updated_at?: string
        }
        Update: {
          attendance_status?: string
          business_date?: string
          created_at?: string
          created_by?: string
          duty_classification?: string
          employee_id?: string
          id?: string
          overtime_hours?: number
          shift_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pp_attendance_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "pp_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      pp_auto_packer_cleaning_adjustments: {
        Row: {
          auto_shift_code: string
          auto_shift_date: string
          created_at: string
          id: string
          original_row: NonNullable<Json>
          packer_code: string
        }
        ComputedFields: never
        Insert: {
          auto_shift_code: string
          auto_shift_date: string
          created_at?: string
          id?: string
          original_row: NonNullable<Json>
          packer_code: string
        }
        Update: {
          auto_shift_code?: string
          auto_shift_date?: string
          created_at?: string
          id?: string
          original_row?: NonNullable<Json>
          packer_code?: string
        }
        Relationships: []
      }
      pp_bag_counting_sessions: {
        Row: {
          bag_type: string | null
          business_date: string
          counter_no: number
          created_at: string
          duration_seconds: number
          grade: string | null
          id: string
          import_key: string
          imported_by: string
          loading_end: string
          loading_start: string
          packer_code: string
          shift_code: string
          source_file_name: string | null
          source_report_date: string
          target_bags: number | null
          updated_at: string
          vehicle_number: string
        }
        ComputedFields: never
        Insert: {
          bag_type?: string | null
          business_date: string
          counter_no: number
          created_at?: string
          duration_seconds: number
          grade?: string | null
          id?: string
          import_key: string
          imported_by: string
          loading_end: string
          loading_start: string
          packer_code: string
          shift_code: string
          source_file_name?: string | null
          source_report_date: string
          target_bags?: number | null
          updated_at?: string
          vehicle_number: string
        }
        Update: {
          bag_type?: string | null
          business_date?: string
          counter_no?: number
          created_at?: string
          duration_seconds?: number
          grade?: string | null
          id?: string
          import_key?: string
          imported_by?: string
          loading_end?: string
          loading_start?: string
          packer_code?: string
          shift_code?: string
          source_file_name?: string | null
          source_report_date?: string
          target_bags?: number | null
          updated_at?: string
          vehicle_number?: string
        }
        Relationships: []
      }
      pp_daily_stoppage_reasons: {
        Row: {
          asset_name: string
          auto_generated: boolean
          auto_shift_code: string | null
          auto_shift_date: string | null
          business_date: string
          category: string
          created_at: string
          created_by: string
          end_time: string | null
          id: string
          reason: string
          start_time: string | null
          stoppage_classification: string
          stoppage_hours: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          asset_name: string
          auto_generated?: boolean
          auto_shift_code?: string | null
          auto_shift_date?: string | null
          business_date: string
          category: string
          created_at?: string
          created_by?: string
          end_time?: string | null
          id?: string
          reason: string
          start_time?: string | null
          stoppage_classification?: string
          stoppage_hours: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          asset_name?: string
          auto_generated?: boolean
          auto_shift_code?: string | null
          auto_shift_date?: string | null
          business_date?: string
          category?: string
          created_at?: string
          created_by?: string
          end_time?: string | null
          id?: string
          reason?: string
          start_time?: string | null
          stoppage_classification?: string
          stoppage_hours?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      pp_employees: {
        Row: {
          created_at: string
          created_by: string
          employee_code: string | null
          full_name: string
          id: string
          is_active: boolean
          mobile_no: string | null
          staff_category: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          employee_code?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          mobile_no?: string | null
          staff_category: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          employee_code?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          mobile_no?: string | null
          staff_category?: string
          updated_at?: string
        }
        Relationships: []
      }
      pp_holidays: {
        Row: {
          created_at: string
          created_by: string
          description: string
          holiday_date: string
          id: string
          is_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description: string
          holiday_date: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          holiday_date?: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      pp_overtime_entries: {
        Row: {
          business_date: string
          created_at: string
          created_by: string
          employee_id: string
          from_time: string
          id: string
          overtime_minutes: number
          to_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_date: string
          created_at?: string
          created_by: string
          employee_id: string
          from_time: string
          id?: string
          overtime_minutes: number
          to_time: string
          updated_at?: string
        }
        Update: {
          business_date?: string
          created_at?: string
          created_by?: string
          employee_id?: string
          from_time?: string
          id?: string
          overtime_minutes?: number
          to_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pp_overtime_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "pp_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      pp_packslip_timestamps: {
        Row: {
          carrier_code: string | null
          company_code: string
          created_date: string | null
          customer_code: string | null
          customer_name: string | null
          destination_name: string | null
          id: string
          imported_at: string
          imported_by: string | null
          item_code: string
          packslip_date: string
          packslip_no: string
          packslip_shipped_date: string | null
          quantity: number
          source_file_name: string | null
          source_row_number: number | null
          time_difference: string | null
          updated_at: string
          vehicle_no: string | null
        }
        ComputedFields: never
        Insert: {
          carrier_code?: string | null
          company_code?: string
          created_date?: string | null
          customer_code?: string | null
          customer_name?: string | null
          destination_name?: string | null
          id?: string
          imported_at?: string
          imported_by?: string | null
          item_code: string
          packslip_date: string
          packslip_no: string
          packslip_shipped_date?: string | null
          quantity?: number
          source_file_name?: string | null
          source_row_number?: number | null
          time_difference?: string | null
          updated_at?: string
          vehicle_no?: string | null
        }
        Update: {
          carrier_code?: string | null
          company_code?: string
          created_date?: string | null
          customer_code?: string | null
          customer_name?: string | null
          destination_name?: string | null
          id?: string
          imported_at?: string
          imported_by?: string | null
          item_code?: string
          packslip_date?: string
          packslip_no?: string
          packslip_shipped_date?: string | null
          quantity?: number
          source_file_name?: string | null
          source_row_number?: number | null
          time_difference?: string | null
          updated_at?: string
          vehicle_no?: string | null
        }
        Relationships: []
      }
      pp_production: {
        Row: {
          created_at: string
          id: string
          packer_code: string
          period_code: string
          product_code: string
          quantity_mt: number
          shift_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          packer_code: string
          period_code?: string
          product_code: string
          quantity_mt?: number
          shift_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          packer_code?: string
          period_code?: string
          product_code?: string
          quantity_mt?: number
          shift_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pp_production_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "pp_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      pp_running_intervals: {
        Row: {
          created_at: string
          end_minute: number
          id: string
          packer_code: string
          product_code: string
          shift_id: string
          start_minute: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_minute: number
          id?: string
          packer_code: string
          product_code: string
          shift_id: string
          start_minute: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_minute?: number
          id?: string
          packer_code?: string
          product_code?: string
          shift_id?: string
          start_minute?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pp_running_intervals_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "pp_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      pp_shift_staff: {
        Row: {
          created_at: string
          id: string
          packing_plc_operator: string | null
          shift_id: string
          shift_incharge: string | null
          truck_loading_operator: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          packing_plc_operator?: string | null
          shift_id: string
          shift_incharge?: string | null
          truck_loading_operator?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          packing_plc_operator?: string | null
          shift_id?: string
          shift_incharge?: string | null
          truck_loading_operator?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pp_shift_staff_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "pp_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      pp_shifts: {
        Row: {
          business_date: string
          created_at: string
          created_by: string
          id: string
          shift_code: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_date: string
          created_at?: string
          created_by: string
          id?: string
          shift_code: string
          status?: string
          updated_at?: string
        }
        Update: {
          business_date?: string
          created_at?: string
          created_by?: string
          id?: string
          shift_code?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      pp_stoppage_reasons: {
        Row: {
          category: string
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          reason: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          reason?: string
          updated_at?: string
        }
        Relationships: []
      }
      pp_stoppages: {
        Row: {
          auto_generated: boolean
          auto_shift_code: string | null
          auto_shift_date: string | null
          category: string
          created_at: string
          end_minute: number
          id: string
          packer_code: string
          reason_id: string | null
          reason_snapshot: string
          shift_id: string
          start_minute: number
          stoppage_classification: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_generated?: boolean
          auto_shift_code?: string | null
          auto_shift_date?: string | null
          category: string
          created_at?: string
          end_minute: number
          id?: string
          packer_code: string
          reason_id?: string | null
          reason_snapshot: string
          shift_id: string
          start_minute: number
          stoppage_classification?: string
          updated_at?: string
        }
        Update: {
          auto_generated?: boolean
          auto_shift_code?: string | null
          auto_shift_date?: string | null
          category?: string
          created_at?: string
          end_minute?: number
          id?: string
          packer_code?: string
          reason_id?: string | null
          reason_snapshot?: string
          shift_id?: string
          start_minute?: number
          stoppage_classification?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pp_stoppages_reason_id_fkey"
            columns: ["reason_id"]
            isOneToOne: false
            referencedRelation: "pp_stoppage_reasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pp_stoppages_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "pp_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      pp_truck_loading: {
        Row: {
          business_date: string
          created_at: string
          created_by: string
          id: string
          product_code: string
          quantity_mt: number
          remarks: string | null
          shift_code: string
          updated_at: string
          vehicle_number: string
        }
        ComputedFields: never
        Insert: {
          business_date: string
          created_at?: string
          created_by: string
          id?: string
          product_code: string
          quantity_mt: number
          remarks?: string | null
          shift_code: string
          updated_at?: string
          vehicle_number: string
        }
        Update: {
          business_date?: string
          created_at?: string
          created_by?: string
          id?: string
          product_code?: string
          quantity_mt?: number
          remarks?: string | null
          shift_code?: string
          updated_at?: string
          vehicle_number?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          must_change_password: boolean
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          must_change_password?: boolean
          role?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          role?: string
        }
        Relationships: []
      }
      report_summaries: {
        Row: {
          carrier_codes: string
          id: number
          loading_truck_count: number
          mtd_qty: number
          on_date_qty: number
          product_code: string
          product_name: string | null
          under_loading_qty: number
          upload_id: string
          ytd_qty: number
        }
        ComputedFields: never
        Insert: {
          carrier_codes?: string
          id?: never
          loading_truck_count?: number
          mtd_qty?: number
          on_date_qty?: number
          product_code: string
          product_name?: string | null
          under_loading_qty?: number
          upload_id: string
          ytd_qty?: number
        }
        Update: {
          carrier_codes?: string
          id?: never
          loading_truck_count?: number
          mtd_qty?: number
          on_date_qty?: number
          product_code?: string
          product_name?: string | null
          under_loading_qty?: number
          upload_id?: string
          ytd_qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "report_summaries_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "report_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      report_uploads: {
        Row: {
          id: string
          report_date: string
          source_checksum: string | null
          source_file_name: string
          source_row_count: number
          uploaded_at: string
          uploaded_by: string
          year_type: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          report_date: string
          source_checksum?: string | null
          source_file_name: string
          source_row_count: number
          uploaded_at?: string
          uploaded_by?: string
          year_type: string
        }
        Update: {
          id?: string
          report_date?: string
          source_checksum?: string | null
          source_file_name?: string
          source_row_count?: number
          uploaded_at?: string
          uploaded_by?: string
          year_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_delete_flash_message: { Args: { p_id: string }; Returns: undefined }
      admin_list_app_users: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_flash_messages: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_reset_viewer_device: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      admin_save_flash_message: {
        Args: {
          p_ends_at?: string
          p_id: string
          p_is_active?: boolean
          p_message: string
          p_priority?: number
          p_starts_at?: string
          p_style?: string
        }
        Returns: string
      }
      admin_save_flash_settings: {
        Args: {
          p_automatic_enabled?: boolean
          p_cement_daily_target_qty: number
          p_clinker_daily_target_qty: number
        }
        Returns: undefined
      }
      admin_update_viewer: {
        Args: {
          p_full_name: string
          p_is_active: boolean
          p_report_keys: Json
          p_user_id: string
        }
        Returns: Json
      }
      admin_update_viewer_access_v3: {
        Args: {
          p_allow_csv: boolean
          p_allow_whatsapp: boolean
          p_custom_from_date?: string
          p_custom_to_date?: string
          p_date_access: string
          p_full_name: string
          p_is_active: boolean
          p_report_keys: Json
          p_user_id: string
        }
        Returns: Json
      }
      admin_update_viewer_v2: {
        Args: {
          p_full_name: string
          p_is_active: boolean
          p_report_keys: Json
          p_user_id: string
        }
        Returns: Json
      }
      commit_report_lines: {
        Args: { p_expected_count: number; p_import_id: string }
        Returns: Json
      }
      complete_initial_password_change: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      delete_packing_bag_receipt: {
        Args: { p_receipt_id: string }
        Returns: Json
      }
      get_app_flash_messages: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_clinker_customer_report: { Args: { p_date: string }; Returns: Json }
      get_invoice_filter_suggestions: {
        Args: {
          p_date_from?: string
          p_date_to?: string
          p_field: string
          p_months?: Json
          p_query?: string
        }
        Returns: Json
      }
      get_invoice_wise_report: {
        Args: {
          p_customer?: string
          p_dispatchdate?: string
          p_district?: string
          p_invno?: string
          p_itemcode?: string
          p_limit?: number
          p_month: string
          p_oano?: string
          p_packslipno?: string
          p_saleschannel?: string
          p_shippingstate?: string
          p_transporter?: string
          p_vehicleno?: string
          p_warehouse?: string
        }
        Returns: Json
      }
      get_invoice_wise_report_v2: {
        Args: {
          p_customer?: string
          p_date_from?: string
          p_date_to?: string
          p_dispatchdate?: string
          p_district?: string
          p_invno?: string
          p_itemcode?: string
          p_limit?: number
          p_months?: Json
          p_oano?: string
          p_packslipno?: string
          p_saleschannel?: string
          p_shippingstate?: string
          p_transporter?: string
          p_vehicleno?: string
          p_warehouse?: string
        }
        Returns: Json
      }
      get_latest_data_upload: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_latest_data_upload_details: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_month_wise_yearly_report: {
        Args: { p_fy_start: number }
        Returns: Json
      }
      get_my_app_access: { Args: Record<PropertyKey, never>; Returns: Json }
      get_packing_bag_ledger: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bag_code: string
          bag_name: string
          bag_type_id: string
          closing_balance: number
          consumption_qty: number
          consumption_source: string
          damages_qty: number
          item_code: string
          opening_balance: number
          receipts_qty: number
          uom: string
          usage_date: string
        }[]
      }
      get_packing_bag_stock_statement: {
        Args: { p_date: string }
        Returns: Json
      }
      get_packing_plant_daily_stoppage_report: {
        Args: { p_date_from?: string; p_date_to?: string }
        Returns: Json
      }
      get_packing_plant_historical_stoppage_report: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: Json
      }
      get_packing_plant_integrated_report: {
        Args: { p_date_from?: string; p_date_to?: string; p_report_key: string }
        Returns: Json
      }
      get_packing_plant_performance_report: {
        Args: { p_date_from?: string; p_date_to?: string }
        Returns: Json
      }
      get_packing_plant_stoppage_report: {
        Args: { p_date_from?: string; p_date_to?: string }
        Returns: Json
      }
      get_pp_bulk_loading_transactions: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: {
          completion_date: string
          completion_time: string
          line_key: string
          net_weight: number
          pass_no: string
          product_code: string
          vehicle_no: string
        }[]
      }
      get_pp_dispatch_matches: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: {
          customer_name: string
          dispatch_date: string
          invoice_no: string
          packslip_no: string
          product_code: string
          qty: number
          vehicle_no: string
        }[]
      }
      get_report_daily_totals: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_scrap_invoice_filter_suggestions: {
        Args: {
          p_date_from?: string
          p_date_to?: string
          p_field: string
          p_months?: Json
          p_query?: string
        }
        Returns: {
          value: string
        }[]
      }
      get_scrap_invoice_wise_report: { Args: { p_date: string }; Returns: Json }
      get_scrap_invoice_wise_report_v2: {
        Args: {
          p_customer?: string
          p_customercode?: string
          p_date_from?: string
          p_date_to?: string
          p_destination?: string
          p_invno?: string
          p_invoicedate?: string
          p_itemcode?: string
          p_limit?: number
          p_months?: Json
          p_state?: string
          p_vehicleno?: string
        }
        Returns: Json
      }
      get_scrap_sales_report: { Args: { p_date: string }; Returns: Json }
      get_shift_incharge: {
        Args: { p_report_date: string; p_report_type: string }
        Returns: string
      }
      get_state_district_report: { Args: { p_date: string }; Returns: Json }
      get_trade_non_dispatches: { Args: { p_month: string }; Returns: Json }
      get_transporter_day_wise_report: {
        Args: { p_date: string }
        Returns: Json
      }
      get_transporter_dispatch_report: {
        Args: { p_date: string }
        Returns: Json
      }
      get_under_loading_report: { Args: { p_date: string }; Returns: Json }
      get_weighbridge_latest_dates: { Args: { p_date: string }; Returns: Json }
      get_weighbridge_outside_report: {
        Args: { p_date: string }
        Returns: {
          category: string
          material: string
          qty: number
          trucks: number
        }[]
      }
      get_weighbridge_pending_report: {
        Args: { p_date: string }
        Returns: {
          category: string
          material: string
          qty: number
          trucks: number
        }[]
      }
      get_weighbridge_product_summary: {
        Args: { p_date: string }
        Returns: Json
      }
      get_weighbridge_raw_material_report: {
        Args: {
          p_date_from?: string
          p_date_to?: string
          p_dc_no?: string
          p_limit?: number
          p_material?: string
          p_pass_no?: string
          p_rf_code?: string
          p_shift?: string
          p_supplier?: string
          p_transporter?: string
          p_vehicle_no?: string
        }
        Returns: Json
      }
      get_weighbridge_report: { Args: { p_date: string }; Returns: Json }
      get_weighbridge_report_base: { Args: { p_date: string }; Returns: Json }
      get_weighbridge_transaction_report: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: Json
      }
      record_app_login_failure: { Args: { p_user_id: string }; Returns: Json }
      release_my_viewer_device: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      replace_packing_plant_shift_stoppages: {
        Args: { p_shift_id: string; p_stoppages: Json }
        Returns: undefined
      }
      replace_pp_attendance_range: {
        Args: {
          p_date_from: string
          p_date_to: string
          p_expected_count: number
          p_rows: Json
        }
        Returns: number
      }
      replace_weighbridge_snapshot: {
        Args: { p_kind: string; p_rows: Json; p_source_file?: string }
        Returns: Json
      }
      reset_app_login_security: { Args: { p_user_id: string }; Returns: Json }
      save_cancelled_dispatch_invoices: {
        Args: { p_rows: Json }
        Returns: Json
      }
      save_cement_dispatch_details: { Args: { p_rows: Json }; Returns: number }
      save_clinker_dispatch_details: { Args: { p_rows: Json }; Returns: number }
      save_packing_bag_opening_balance: {
        Args: {
          p_bag_type_id: string
          p_financial_year_start: string
          p_quantity: number
        }
        Returns: string
      }
      save_packing_bag_receipts: { Args: { p_entries: Json }; Returns: Json }
      save_packing_bag_type: {
        Args: {
          p_bags_per_mt?: number
          p_code: string
          p_damage_rate?: number
          p_name: string
          p_product_codes: string[]
          p_sales_channels: string[]
          p_sort_order?: number
        }
        Returns: string
      }
      save_packing_bag_usage_upload: {
        Args: { p_entries: Json }
        Returns: Json
      }
      save_report_history: {
        Args: {
          p_reports: Json
          p_source_checksum: string
          p_source_file_name: string
          p_source_row_count: number
          p_year_type: string
        }
        Returns: number
      }
      save_report_upload: {
        Args: {
          p_report_date: string
          p_source_checksum: string
          p_source_file_name: string
          p_source_row_count: number
          p_summaries: Json
          p_year_type: string
        }
        Returns: string
      }
      save_scrap_sales: { Args: { p_rows: Json }; Returns: Json }
      save_shift_incharge: {
        Args: { p_report_type: string; p_shift_incharge_name: string }
        Returns: Json
      }
      save_weighbridge_completed: {
        Args: { p_rows: Json; p_source_file?: string }
        Returns: Json
      }
      stage_report_lines: {
        Args: { p_import_id: string; p_lines: Json }
        Returns: number
      }
      update_packing_bag_receipt: {
        Args: {
          p_bag_type_id: string
          p_quantity: number
          p_receipt_date: string
          p_receipt_id: string
          p_remarks?: string
          p_source_ref?: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  private: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

