-- =====================================================================
-- 2026-12-09 · 📢 관리자 공지(앱 안 팝업 + 웹 푸시) + 알림 받는 사람 구분
-- =====================================================================
--  원장님 요청
--    1) 선오공이 깔린 폰에 팝업 알림(공지)을 보낼 수 있는지
--    2) 접속 중인 폰·앱을 닫아 둔 폰에 알림을 보낼 수 있는지 → 푸시알림이 가는 게 좋겠다
--    3) 접속했을 때 공지를 볼 수 있게 (팝업 + 공지함)
--
--  · notices              관리자가 쓴 공지 (제목 1~80자 · 본문 1~2,000자 · active 로 숨김)
--  · push_subscriptions.audience  이 기기가 받을 알림 종류
--      'admin'   — 새 질문 알림 (관리자 기기, 지금까지 켠 2대는 자동으로 admin)
--      'student' — 공지 알림 (학생 기기, 학생 화면에서 직접 켠다)
--    → 학생이 알림을 켜도 새 질문 알림이 학생 폰으로 가지 않고,
--      관리자 폰이 공지 알림을 받지 않는다.
--
--  · 실행: Supabase 대시보드(qdzlenhmhszdsnygslhp) → SQL Editor 에 붙여 실행
--  · 여러 번 실행해도 안전. 기존 학생·공부 기록·질문·알림 구독은 그대로 둔다.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. 공지 표
-- ---------------------------------------------------------------------
create table if not exists public.notices (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,                 -- 공지 제목 (팝업 제목·푸시 본문)
  body        text not null,                 -- 공지 본문 (여러 줄 가능)
  active      boolean not null default true, -- 끄면 학생 화면에서 사라진다 (지우지 않고 숨김)
  created_at  timestamptz not null default now(),
  created_by  text,                          -- 쓴 사람 (지금은 '원장님')
  constraint notices_title_len check (length(btrim(title)) between 1 and 80),
  constraint notices_body_len  check (length(btrim(body)) between 1 and 2000)
);

-- 학생 화면은 「켜진 공지 최신순 20개」만 읽는다
create index if not exists notices_active_created_idx
  on public.notices (created_at desc)
  where active;

create index if not exists notices_created_idx
  on public.notices (created_at desc);

-- ---------------------------------------------------------------------
-- 2. 알림 받는 사람 구분 (admin · student)
--    기존 2행(관리자 기기)은 default 'admin' 으로 그대로 채워진다
-- ---------------------------------------------------------------------
alter table public.push_subscriptions add column if not exists audience text not null default 'admin';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'push_subscriptions_audience_chk'
      and conrelid = 'public.push_subscriptions'::regclass
  ) then
    alter table public.push_subscriptions
      add constraint push_subscriptions_audience_chk
      check (audience in ('admin', 'student'));
  end if;
end $$;

create index if not exists push_subscriptions_audience_idx
  on public.push_subscriptions (audience);

-- ---------------------------------------------------------------------
-- 3. 권한 · RLS
--    앱과 알림 서버(Vercel 함수)가 익명 키(anon)로 동작한다
--    (students / study_questions / push_subscriptions 와 같은 방식)
-- ---------------------------------------------------------------------
alter table public.notices enable row level security;

drop policy if exists notices_anon_all on public.notices;
create policy notices_anon_all on public.notices
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.notices to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. 확인용 (주석을 풀어 실행해 보세요)
-- ---------------------------------------------------------------------
-- select id, title, active, created_at from public.notices order by created_at desc limit 10;
-- select audience, count(*) from public.push_subscriptions group by audience;   -- admin 2 · student 0

-- ---------------------------------------------------------------------
-- 되돌리기 (필요할 때만 — 공지 글은 지워진다)
-- ---------------------------------------------------------------------
-- drop table if exists public.notices;
-- drop index if exists public.push_subscriptions_audience_idx;
-- alter table public.push_subscriptions drop constraint if exists push_subscriptions_audience_chk;
-- alter table public.push_subscriptions drop column if exists audience;
