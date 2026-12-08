-- =====================================================================
-- 선오공 — 검은용 임시 1/10 · 첫 한 마리에서 멈춤 (2026-12-08)
--
--   · 목적: 원장 요청으로 "임시로 1/10 로 줄였다가 하나 나오면 다시 늘리자".
--           roll_black_dragon() 이 아직 아무도 검은용을 갖지 않았을 때만 1/10 로 굴리고,
--           한 마리가 나온 뒤(black_dragon_count > 0 인 학생이 생긴 뒤)에는 false 를 돌려준다.
--           감시가 늦어도 두 마리 이상 나오지 않는다.
--   · 보너스 규칙은 그대로 — 원래 나온 일반용·무지개용은 그대로 남는다.
--   · force_black 검증 분기('on'/'off')는 임시 모드보다 먼저라 그대로 쓸 수 있다.
--   · 원래 확률: 1/1,000 (0.001) — supabase/migrate-2026-11-22-black-dragon-rate.sql
--
--  ※ 검은용이 한 마리 나온 뒤에는 아래 "되돌리는 SQL" 을 실행해 원래 1/1,000 로 돌린다.
--     (되돌리지 않으면 한 마리가 나온 뒤로는 검은용이 영영 안 나온다.)
--
--  Supabase SQL Editor 에 그대로 붙여 넣어 실행하면 됩니다. (여러 번 실행해도 안전)
--
--  확인용 (주석을 풀어 실행):
--    select prosrc from pg_proc where proname = 'roll_black_dragon';
--    select count(*) as hits from generate_series(1, 2000) g where public.roll_black_dragon();
--      → 150~250 이면 0.10 (검은용을 가진 학생이 없는 동안)
-- =====================================================================

create or replace function public.roll_black_dragon()
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_force text := coalesce(current_setting('sunogong.force_black', true), '');
begin
  if v_force = 'on' then
    return true;
  end if;
  if v_force = 'off' then
    return false;
  end if;
  -- 2026-12-08 임시 이스터에그 모드: 아직 아무도 검은용을 갖지 않았을 때만 1/10 로 굴린다.
  if exists (select 1 from public.students where coalesce(black_dragon_count, 0) > 0) then
    return false;
  end if;
  return random() < 0.10;
end;
$$;

revoke execute on function public.roll_black_dragon() from public;
revoke execute on function public.roll_black_dragon() from anon, authenticated;

-- ---------------------------------------------------------------------
-- 되돌리는 SQL — 검은용이 한 마리 나온 뒤(또는 임시 모드를 그만둘 때) 이것만 실행한다.
--   첫 한 마리 가드를 지우고 원래 1/1,000 로 돌아간다.
-- ---------------------------------------------------------------------
-- create or replace function public.roll_black_dragon()
-- returns boolean
-- language plpgsql
-- volatile
-- security definer
-- set search_path = public
-- as $$
-- declare
--   v_force text := coalesce(current_setting('sunogong.force_black', true), '');
-- begin
--   if v_force = 'on' then
--     return true;
--   end if;
--   if v_force = 'off' then
--     return false;
--   end if;
--   return random() < 0.001;
-- end;
-- $$;
--
-- revoke execute on function public.roll_black_dragon() from public;
-- revoke execute on function public.roll_black_dragon() from anon, authenticated;
