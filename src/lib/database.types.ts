// Tipos do banco no formato do `supabase gen types typescript`.
// Mantidos manualmente enquanto não há projeto vinculado; quando houver,
// regenere com `npm run db:types`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole = "admin" | "gestor" | "colaborador";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "manual_active" | "suspended";
export type BillingMode = "stripe" | "manual";

export type ContractPeriodicity = "mensal" | "bimestral" | "trimestral" | "semestral" | "anual" | "projeto";
export type ContractStatus = "ativo" | "pausado" | "encerrado";
export type ExpenseCategory = "deslocamento" | "software" | "terceirizado" | "impostos" | "outros";
export type ExpenseRecurrence = "pontual" | "mensal" | "bimestral" | "trimestral" | "semestral" | "anual";
export type TimeEntryStatus = "pendente" | "aprovado" | "rejeitado";
export type TimeBankAdjustmentKind = "ajuste" | "compensacao" | "quitacao" | "saldo_inicial";

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      super_admins: {
        Row: {
          id: string;
          email: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          created_at?: string;
        };
        Update: {
          email?: string;
        };
        Relationships: [];
      };
      tenants: {
        Row: {
          id: string;
          name: string;
          cnpj: string | null;
          logo_url: string | null;
          monthly_hours: number;
          margin_attention_tolerance: number;
          timezone: string;
          email_domain: string | null;
          auto_join_domain: boolean;
          subscription_status: SubscriptionStatus;
          billing_mode: BillingMode;
          plan_tier: string;
          trial_ends_at: string;
          current_period_end: string | null;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          manual_notes: string | null;
          max_users: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          cnpj?: string | null;
          logo_url?: string | null;
          monthly_hours?: number;
          margin_attention_tolerance?: number;
          timezone?: string;
          email_domain?: string | null;
          auto_join_domain?: boolean;
          subscription_status?: SubscriptionStatus;
          billing_mode?: BillingMode;
          plan_tier?: string;
          trial_ends_at?: string;
          current_period_end?: string | null;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          manual_notes?: string | null;
          max_users?: number | null;
        };
        Update: {
          name?: string;
          cnpj?: string | null;
          logo_url?: string | null;
          monthly_hours?: number;
          margin_attention_tolerance?: number;
          subscription_status?: SubscriptionStatus;
          billing_mode?: BillingMode;
          plan_tier?: string;
          trial_ends_at?: string;
          current_period_end?: string | null;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          manual_notes?: string | null;
          max_users?: number | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          tenant_id: string;
          full_name: string;
          email: string;
          role: AppRole;
          can_view_costs: boolean;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          tenant_id: string;
          full_name: string;
          email: string;
          role?: AppRole;
          can_view_costs?: boolean;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tenant_id?: string;
          full_name?: string;
          email?: string;
          active?: boolean;
          role?: AppRole;
          can_view_costs?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      invitations: {
        Row: {
          id: string;
          tenant_id: string;
          email: string;
          full_name: string;
          role: AppRole;
          can_view_costs: boolean;
          invited_by: string | null;
          accepted_at: string | null;
          employee_id: string | null;
          created_at: string;
        };
        Insert: {
          tenant_id: string;
          email: string;
          full_name: string;
          role?: AppRole;
          can_view_costs?: boolean;
          employee_id?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      areas: {
        Row: {
          id: string;
          tenant_id: string;
          name: string;
          description: string | null;
          active: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: { tenant_id: string; name: string; description?: string | null; active?: boolean; is_active?: boolean };
        Update: { name?: string; description?: string | null; active?: boolean; is_active?: boolean };
        Relationships: [];
      };
      activities: {
        Row: {
          id: string;
          tenant_id: string;
          area_id: string;
          client_id: string | null;
          name: string;
          billable: boolean;
          active: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: { tenant_id: string; area_id: string; client_id?: string | null; name: string; billable?: boolean; active?: boolean; is_active?: boolean };
        Update: { area_id?: string; client_id?: string | null; name?: string; billable?: boolean; active?: boolean; is_active?: boolean };
        Relationships: [
          {
            foreignKeyName: "activities_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "areas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activities_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      employees: {
        Row: {
          id: string;
          tenant_id: string;
          profile_id: string | null;
          full_name: string;
          email: string | null;
          job_title: string | null;
          monthly_hours: number | null;
          work_days: number[] | null;
          daily_hours: number | null;
          active: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tenant_id: string;
          full_name: string;
          email?: string | null;
          job_title?: string | null;
          monthly_hours?: number | null;
          work_days?: number[] | null;
          daily_hours?: number | null;
          active?: boolean;
          is_active?: boolean;
        };
        Update: {
          full_name?: string;
          email?: string | null;
          job_title?: string | null;
          monthly_hours?: number | null;
          work_days?: number[] | null;
          daily_hours?: number | null;
          active?: boolean;
          is_active?: boolean;
        };
        Relationships: [];
      };
      employee_areas: {
        Row: { employee_id: string; area_id: string; tenant_id: string };
        Insert: { employee_id: string; area_id: string; tenant_id: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "employee_areas_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "employee_areas_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "areas";
            referencedColumns: ["id"];
          },
        ];
      };
      employee_costs: {
        Row: {
          id: string;
          tenant_id: string;
          employee_id: string;
          monthly_salary: number;
          charges_percent: number;
          charges_amount: number;
          benefits: number;
          monthly_hours: number;
          valid_from: string;
          valid_to: string | null;
          hourly_cost: number;
          created_at: string;
        };
        Insert: never;
        Update: {
          valid_to?: string | null;
          monthly_salary?: number;
          charges_percent?: number;
          charges_amount?: number;
          benefits?: number;
          monthly_hours?: number;
          valid_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employee_costs_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
        ];
      };
      employee_leaves: {
        Row: {
          id: string;
          tenant_id: string;
          employee_id: string;
          start_date: string;
          end_date: string;
          type: "ferias" | "recesso" | "folga" | "falta" | "atestado" | "outro";
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id?: string;
          employee_id: string;
          start_date: string;
          end_date: string;
          type?: "ferias" | "recesso" | "folga" | "falta" | "atestado" | "outro";
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          start_date?: string;
          end_date?: string;
          type?: "ferias" | "recesso" | "folga" | "falta" | "atestado" | "outro";
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employee_leaves_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
        ];
      };
      clients: {
        Row: {
          id: string;
          tenant_id: string;
          legal_name: string;
          trade_name: string | null;
          cnpj: string | null;
          contact_name: string | null;
          email: string | null;
          phone: string | null;
          notes: string | null;
          active: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tenant_id: string;
          legal_name: string;
          trade_name?: string | null;
          cnpj?: string | null;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          notes?: string | null;
          active?: boolean;
          is_active?: boolean;
        };
        Update: {
          legal_name?: string;
          trade_name?: string | null;
          cnpj?: string | null;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          notes?: string | null;
          active?: boolean;
          is_active?: boolean;
        };
        Relationships: [];
      };
      client_areas: {
        Row: { client_id: string; area_id: string; tenant_id: string };
        Insert: { client_id: string; area_id: string; tenant_id: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "client_areas_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_areas_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "areas";
            referencedColumns: ["id"];
          },
        ];
      };
      contracts: {
        Row: {
          id: string;
          tenant_id: string;
          client_id: string;
          name: string;
          description: string | null;
          amount: number;
          periodicity: ContractPeriodicity;
          start_date: string;
          end_date: string | null;
          desired_margin: number;
          tax_rate: number;
          expected_hours: number | null;
          status: ContractStatus;
          termination_reason: string | null;
          termination_sub_reason: string | null;
          termination_notes: string | null;
          terminated_at: string | null;
          termination_penalty: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tenant_id: string;
          client_id: string;
          name: string;
          description?: string | null;
          amount: number;
          periodicity?: ContractPeriodicity;
          start_date: string;
          end_date?: string | null;
          desired_margin?: number;
          tax_rate?: number;
          expected_hours?: number | null;
          status?: ContractStatus;
          termination_reason?: string | null;
          termination_sub_reason?: string | null;
          termination_notes?: string | null;
          terminated_at?: string | null;
          termination_penalty?: number | null;
        };
        Update: {
          name?: string;
          description?: string | null;
          amount?: number;
          periodicity?: ContractPeriodicity;
          start_date?: string;
          end_date?: string | null;
          desired_margin?: number;
          tax_rate?: number;
          expected_hours?: number | null;
          status?: ContractStatus;
          termination_reason?: string | null;
          termination_sub_reason?: string | null;
          termination_notes?: string | null;
          terminated_at?: string | null;
          termination_penalty?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "contracts_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_areas: {
        Row: { contract_id: string; area_id: string; tenant_id: string };
        Insert: { contract_id: string; area_id: string; tenant_id: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "contract_areas_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "areas";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_activities: {
        Row: { contract_id: string; activity_id: string; tenant_id: string };
        Insert: { contract_id: string; activity_id: string; tenant_id: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "contract_activities_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_members: {
        Row: { contract_id: string; employee_id: string; tenant_id: string };
        Insert: { contract_id: string; employee_id: string; tenant_id: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "contract_members_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
        ];
      };
      contract_expenses: {
        Row: {
          id: string;
          tenant_id: string;
          contract_id: string;
          description: string;
          category: ExpenseCategory;
          amount: number;
          expense_date: string;
          recurrence: ExpenseRecurrence;
          end_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tenant_id: string;
          contract_id: string;
          description: string;
          category?: ExpenseCategory;
          amount: number;
          expense_date: string;
          recurrence?: ExpenseRecurrence;
          end_date?: string | null;
        };
        Update: {
          description?: string;
          category?: ExpenseCategory;
          amount?: number;
          expense_date?: string;
          recurrence?: ExpenseRecurrence;
          end_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contract_expenses_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      time_entries: {
        Row: {
          id: string;
          tenant_id: string;
          employee_id: string;
          contract_id: string | null;
          client_id: string | null;
          activity_id: string;
          entry_date: string;
          start_time: string | null;
          end_time: string | null;
          minutes: number;
          description: string | null;
          billable: boolean;
          cost_per_hour: number | null;
          cost_amount: number;
          status: TimeEntryStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_comment: string | null;
          deletion_requested_at: string | null;
          deletion_reason: string | null;
          deletion_requested_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tenant_id: string;
          employee_id: string;
          contract_id?: string | null;
          client_id?: string | null;
          activity_id: string;
          entry_date: string;
          start_time?: string | null;
          end_time?: string | null;
          minutes: number;
          description?: string | null;
          deletion_requested_at?: string | null;
          deletion_reason?: string | null;
          deletion_requested_by?: string | null;
        };
        Update: {
          contract_id?: string | null;
          client_id?: string | null;
          activity_id?: string;
          entry_date?: string;
          start_time?: string | null;
          end_time?: string | null;
          minutes?: number;
          description?: string | null;
          deletion_requested_at?: string | null;
          deletion_reason?: string | null;
          deletion_requested_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "time_entries_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_entries_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_entries_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      period_locks: {
        Row: {
          tenant_id: string;
          locked_through: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      time_bank_adjustments: {
        Row: {
          id: string;
          tenant_id: string;
          employee_id: string;
          reference_month: string;
          minutes: number;
          kind: TimeBankAdjustmentKind;
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          employee_id: string;
          reference_month: string;
          minutes: number;
          kind?: TimeBankAdjustmentKind;
          notes?: string | null;
          created_by?: string | null;
        };
        Update: {
          reference_month?: string;
          minutes?: number;
          kind?: TimeBankAdjustmentKind;
          notes?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      contract_options: {
        Row: {
          id: string;
          tenant_id: string;
          client_id: string;
          name: string;
          status: ContractStatus;
          start_date: string;
          end_date: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_contract_options: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          tenant_id: string;
          client_id: string;
          name: string;
          status: ContractStatus;
          start_date: string;
          end_date: string | null;
        }[];
      };
      contract_area_hours: {
        Args: { p_from: string; p_to: string };
        Returns: {
          contract_id: string;
          area_id: string | null;
          area_name: string;
          hours: number;
          billable_hours: number;
          labor_cost: number;
        }[];
      };
      activity_metrics: {
        Args: { p_from: string; p_to: string };
        Returns: {
          activity_id: string;
          activity_name: string;
          area_name: string;
          billable: boolean;
          hours: number;
          labor_cost: number;
          entries_count: number;
          avg_hours: number;
        }[];
      };
      employee_client_cost: {
        Args: { p_from: string; p_to: string };
        Returns: {
          employee_id: string;
          employee_name: string;
          client_id: string;
          client_name: string;
          hours: number;
          labor_cost: number;
        }[];
      };
      employees_missing_cost: {
        Args: Record<PropertyKey, never>;
        Returns: { employee_id: string; employee_name: string; hours_last_90_days: number }[];
      };
      contract_metrics: {
        Args: { p_from: string; p_to: string };
        Returns: {
          contract_id: string;
          contract_name: string;
          client_id: string;
          client_name: string;
          periodicity: ContractPeriodicity;
          contract_status: ContractStatus;
          amount: number;
          desired_margin: number;
          tax_rate: number;
          expected_hours: number | null;
          start_date: string;
          end_date: string | null;
          revenue: number;
          hours: number;
          billable_hours: number;
          labor_cost: number;
          expense_cost: number;
          team_cost_per_hour: number | null;
          entries_count: number;
        }[];
      };
      contract_hours_breakdown: {
        Args: { p_contract_id: string; p_from: string; p_to: string };
        Returns: {
          employee_id: string;
          employee_name: string;
          activity_id: string;
          activity_name: string;
          area_id: string | null;
          area_name: string | null;
          billable: boolean;
          hours: number;
          labor_cost: number;
        }[];
      };
      employee_metrics: {
        Args: { p_from: string; p_to: string };
        Returns: {
          employee_id: string;
          employee_name: string;
          active: boolean;
          available_hours: number;
          hours: number;
          billable_hours: number;
          labor_cost: number;
          entries_count: number;
          last_entry_date: string | null;
          unique_days: number;
          daily_average: number;
        }[];
      };
      my_hours_breakdown: {
        Args: { p_from: string; p_to: string };
        Returns: {
          entry_date: string;
          contract_id: string | null;
          contract_name: string | null;
          client_name: string | null;
          activity_id: string;
          activity_name: string;
          area_id: string | null;
          area_name: string | null;
          billable: boolean;
          hours: number;
        }[];
      };
      review_time_entries: {
        Args: { p_ids: string[]; p_status: TimeEntryStatus; p_comment?: string | null };
        Returns: number;
      };
      request_time_entry_deletion: {
        Args: { p_id: string; p_reason: string };
        Returns: undefined;
      };
      cancel_time_entry_deletion: {
        Args: { p_id: string };
        Returns: undefined;
      };
      review_time_entry_deletion: {
        Args: { p_ids: string[]; p_action: "aprovar" | "rejeitar"; p_comment?: string | null };
        Returns: number;
      };
      set_tenant_domain: {
        Args: { p_domain: string; p_auto_join?: boolean };
        Returns: undefined;
      };
      set_period_lock: {
        Args: { p_locked_through: string | null };
        Returns: undefined;
      };
      set_employee_cost: {
        Args: {
          p_employee_id: string;
          p_monthly_salary: number;
          p_charges_percent: number;
          p_charges_amount: number;
          p_benefits: number;
          p_monthly_hours: number;
          p_valid_from: string;
        };
        Returns: string;
      };
      create_tenant: {
        Args: { p_name: string; p_cnpj: string | null; p_full_name: string };
        Returns: string;
      };
      accept_pending_invitation: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      admin_update_member: {
        Args: { p_profile_id: string; p_role: AppRole; p_can_view_costs: boolean; p_active: boolean };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      contract_periodicity: ContractPeriodicity;
      contract_status: ContractStatus;
      expense_category: ExpenseCategory;
      expense_recurrence: ExpenseRecurrence;
      time_entry_status: TimeEntryStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
