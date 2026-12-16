-- Execute no Supabase SQL Editor. Dados privados por usuário autenticado.
create table if not exists public.trip_planner_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint trip_planner_payload_object check (jsonb_typeof(payload) = 'object')
);
alter table public.trip_planner_state enable row level security;
revoke all on public.trip_planner_state from anon;
grant select, insert, update on public.trip_planner_state to authenticated;
drop policy if exists "trip_state_select_own" on public.trip_planner_state;
drop policy if exists "trip_state_insert_own" on public.trip_planner_state;
drop policy if exists "trip_state_update_own" on public.trip_planner_state;
create policy "trip_state_select_own" on public.trip_planner_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "trip_state_insert_own" on public.trip_planner_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "trip_state_update_own" on public.trip_planner_state
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
