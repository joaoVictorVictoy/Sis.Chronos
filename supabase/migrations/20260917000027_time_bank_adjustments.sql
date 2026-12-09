-- =====================================================================
-- Etapa 27: Banco de Horas Mensal por Colaborador (Ajustes e Compensações)
-- Permite a administradores e gestores lançar ajustes manuais, folgas
-- compensatórias, quitações/zeramentos e saldos iniciais no banco de horas.
-- =====================================================================

create table if not exists public.time_bank_adjustments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  reference_month date not null check (extract(day from reference_month) = 1),
  minutes integer not null check (minutes <> 0),
  kind text not null default 'ajuste'
    check (kind in ('ajuste', 'compensacao', 'quitacao', 'saldo_inicial')),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists time_bank_adjustments_tenant_emp_month_idx
  on public.time_bank_adjustments (tenant_id, employee_id, reference_month);

create trigger time_bank_adjustments_set_updated_at
  before update on public.time_bank_adjustments
  for each row execute function private.set_updated_at();

-- RLS
alter table public.time_bank_adjustments enable row level security;
revoke all on public.time_bank_adjustments from anon;

create policy time_bank_adjustments_select on public.time_bank_adjustments
  for select to authenticated
  using (
    tenant_id = (select private.current_tenant_id())
    and (
      (select private.is_manager())
      or employee_id = (select private.current_employee_id())
    )
  );

create policy time_bank_adjustments_insert on public.time_bank_adjustments
  for insert to authenticated
  with check (
    tenant_id = (select private.current_tenant_id())
    and (select private.is_manager())
  );

create policy time_bank_adjustments_update on public.time_bank_adjustments
  for update to authenticated
  using (
    tenant_id = (select private.current_tenant_id())
    and (select private.is_manager())
  )
  with check (
    tenant_id = (select private.current_tenant_id())
    and (select private.is_manager())
  );

create policy time_bank_adjustments_delete on public.time_bank_adjustments
  for delete to authenticated
  using (
    tenant_id = (select private.current_tenant_id())
    and (select private.is_manager())
  );
