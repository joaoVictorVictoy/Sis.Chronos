-- =============================================================================
-- Escala semanal e meta diária opcional por colaborador (Banco de Horas)
-- =============================================================================
-- Permite configurar dias de trabalho customizados (ex.: Seg–Qui = {1,2,3,4})
-- e meta diária explícita (ex.: 7.5 = 7h30/dia) sem alterar o cálculo de custo/hora.
-- Convenção de dias da semana (compatível com JS Date.getUTCDay / PostgreSQL DOW):
--   0 = Dom, 1 = Seg, 2 = Ter, 3 = Qua, 4 = Qui, 5 = Sex, 6 = Sáb
-- Valores NULL preservam o comportamento padrão (Seg–Sex, monthly_hours ÷ 21).

alter table public.employees
  add column if not exists work_days smallint[] default null,
  add column if not exists daily_hours numeric(5, 2) default null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'employees_work_days_valid'
      and conrelid = 'public.employees'::regclass
  ) then
    alter table public.employees
      add constraint employees_work_days_valid
      check (
        work_days is null
        or (
          array_length(work_days, 1) between 1 and 7
          and work_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'employees_daily_hours_valid'
      and conrelid = 'public.employees'::regclass
  ) then
    alter table public.employees
      add constraint employees_daily_hours_valid
      check (
        daily_hours is null
        or (daily_hours > 0 and daily_hours <= 24)
      );
  end if;
end $$;
