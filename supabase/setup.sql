-- MoV-play · Supabase 설정 (SQL Editor 에 통째로 붙여넣고 Run — 여러 번 실행해도 괜찮아요)
-- 이름이 모두 movplay 로 시작해서, OWD 같은 다른 앱과 한 프로젝트를 같이 써도 겹치지 않아요.
--
-- 저장 방식: 앱의 모든 기록은 movplay_docs 표 한 곳에 "경로 = 문서" 로 들어가요.
--   profiles/<사용자 id>          이름·성별·초대 코드          (로그인한 사람 모두 봄, 본인만 씀)
--   links/<id>                    파트너 연결                  (모두 봄·씀)
--   tourneys/<id>                 대회 + 종목 + 경기 기록      (모두 봄·씀)
--   rulebooks/<id>                요강 급수 규칙               (모두 봄·씀)
--   config/app                    관리자 목록                  (모두 봄, 관리자만 씀)
--   reads/<id>                    요강 읽기 요청               (올린 사람·관리자만 봄)
--   data/users/<사용자 id>/...    참가비·회고·친구 목록        (본인만 봄·씀)

create table if not exists public.movplay_docs (
  path text primary key,
  col text not null,
  id text not null,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  constraint movplay_docs_path_ok check (path = col || '/' || id),
  constraint movplay_docs_size_ok check (octet_length(data::text) < 900000)
);
create index if not exists movplay_docs_col_idx on public.movplay_docs (col);
alter table public.movplay_docs enable row level security;
alter table public.movplay_docs replica identity full;
-- 로그인한 사용자가 앱에서 이 표를 쓸 수 있게 (무엇을 보고 쓰는지는 아래 권한 규칙이 정해요)
grant select, insert, update, delete on public.movplay_docs to authenticated;
revoke all on public.movplay_docs from anon;

-- 관리자인지 (config/app 의 admins 목록에 내 id 가 있는지)
create or replace function public.movplay_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (d.data -> 'admins') ? auth.uid()::text from public.movplay_docs d where d.path = 'config/app'), false);
$$;
-- 아직 관리자가 아무도 없는지 (처음 한 번, 맨 먼저 등록한 사람이 관리자가 돼요)
create or replace function public.movplay_no_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.movplay_docs d where d.path = 'config/app');
$$;

-- 주인(owner)은 처음 만든 사람으로 고정, 고친 시각은 자동
create or replace function public.movplay_docs_touch() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then new.owner := old.owner; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists movplay_docs_touch on public.movplay_docs;
create trigger movplay_docs_touch before insert or update on public.movplay_docs for each row execute function public.movplay_docs_touch();

drop policy if exists movplay_docs_read on public.movplay_docs;
drop policy if exists movplay_docs_insert on public.movplay_docs;
drop policy if exists movplay_docs_update on public.movplay_docs;
drop policy if exists movplay_docs_delete on public.movplay_docs;

create policy movplay_docs_read on public.movplay_docs for select to authenticated using (
  col in ('profiles', 'links', 'tourneys', 'rulebooks', 'config')
  or col = 'data/users/' || auth.uid()::text
  or (col = 'reads' and (owner = auth.uid() or public.movplay_is_admin()))
);

create policy movplay_docs_insert on public.movplay_docs for insert to authenticated with check (
  owner = auth.uid() and (
    (col = 'profiles' and id = auth.uid()::text)
    or col in ('links', 'tourneys', 'rulebooks', 'reads')
    or col = 'data/users/' || auth.uid()::text
    or (col = 'config' and id = 'app' and (public.movplay_is_admin() or public.movplay_no_admin()))
    or public.movplay_is_admin()
  )
);

create policy movplay_docs_update on public.movplay_docs for update to authenticated
using (
  (col = 'profiles' and id = auth.uid()::text)
  or col in ('links', 'tourneys', 'rulebooks')
  or col = 'data/users/' || auth.uid()::text
  or (col = 'reads' and owner = auth.uid())
  or public.movplay_is_admin()
)
with check (
  (col = 'profiles' and id = auth.uid()::text)
  or col in ('links', 'tourneys', 'rulebooks')
  or col = 'data/users/' || auth.uid()::text
  or (col = 'reads' and owner = auth.uid())
  or public.movplay_is_admin()
);

create policy movplay_docs_delete on public.movplay_docs for delete to authenticated using (
  owner = auth.uid()
  or col = 'data/users/' || auth.uid()::text
  or public.movplay_is_admin()
);

-- 다른 사람이 고치면 바로 보이게 (Realtime)
do $$ begin
  alter publication supabase_realtime add table public.movplay_docs;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- ── 파일 저장소 ──
-- videos: 경기 영상 (32MB까지). 링크를 아는 사람은 볼 수 있어요 (주소에 긴 무작위 이름이 들어가요)
-- reads : 요강 캡처 (5MB까지). 올린 사람과 관리자만 봐요. 관리자가 등록하면 지워요
insert into storage.buckets (id, name, public, file_size_limit)
values ('movplay-videos', 'movplay-videos', true, 33554432)
on conflict (id) do update set public = true, file_size_limit = 33554432;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('movplay-reads', 'movplay-reads', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png'];

drop policy if exists "movplay videos upload" on storage.objects;
drop policy if exists "movplay videos delete" on storage.objects;
drop policy if exists "movplay reads upload" on storage.objects;
drop policy if exists "movplay reads see" on storage.objects;
drop policy if exists "movplay reads delete" on storage.objects;

create policy "movplay videos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'movplay-videos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "movplay videos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'movplay-videos' and ((storage.foldername(name))[1] = auth.uid()::text or public.movplay_is_admin()));

create policy "movplay reads upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'movplay-reads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "movplay reads see" on storage.objects for select to authenticated
  using (bucket_id = 'movplay-reads' and ((storage.foldername(name))[1] = auth.uid()::text or public.movplay_is_admin()));
create policy "movplay reads delete" on storage.objects for delete to authenticated
  using (bucket_id = 'movplay-reads' and ((storage.foldername(name))[1] = auth.uid()::text or public.movplay_is_admin()));

-- 앱 서버가 새 표를 바로 알아보게
notify pgrst, 'reload schema';

-- ── 예비 사용자 신청 (join.html) ──
-- 로그인 없이 누구나 신청만 할 수 있고, 신청 목록은 관리자만 봐요.
create table if not exists public.movplay_waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 20),
  email text not null check (char_length(email) <= 120 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  insta text check (char_length(insta) <= 40),
  gender text check (gender in ('F', 'M')),
  grade text check (char_length(grade) <= 20),
  region text check (char_length(region) <= 10),
  freq text check (char_length(freq) <= 20),
  device text check (device in ('iphone', 'android', 'other')),
  source text check (char_length(source) <= 40),
  memo text check (char_length(memo) <= 300),
  agree boolean not null check (agree),
  status text not null default 'wait' check (status in ('wait', 'invited', 'joined', 'no'))
);
create unique index if not exists movplay_waitlist_email on public.movplay_waitlist (lower(email));
alter table public.movplay_waitlist enable row level security;
grant insert on public.movplay_waitlist to anon, authenticated;
grant select, update, delete on public.movplay_waitlist to authenticated;

drop policy if exists movplay_waitlist_join on public.movplay_waitlist;
drop policy if exists movplay_waitlist_admin_read on public.movplay_waitlist;
drop policy if exists movplay_waitlist_admin_edit on public.movplay_waitlist;
drop policy if exists movplay_waitlist_admin_del on public.movplay_waitlist;
create policy movplay_waitlist_join on public.movplay_waitlist for insert to anon, authenticated with check (status = 'wait' and agree);
create policy movplay_waitlist_admin_read on public.movplay_waitlist for select to authenticated using (public.movplay_is_admin());
create policy movplay_waitlist_admin_edit on public.movplay_waitlist for update to authenticated using (public.movplay_is_admin()) with check (public.movplay_is_admin());
create policy movplay_waitlist_admin_del on public.movplay_waitlist for delete to authenticated using (public.movplay_is_admin());

notify pgrst, 'reload schema';

-- ── 예비사용자 자동 '가입함' ─────────────────────────────
-- 앱에 로그인하면 내 이메일과 같은 신청서를 '가입함'으로 바꿔요 (내 것만, 대기·초대함일 때만)
create or replace function public.movplay_mark_joined() returns void
language sql security definer set search_path = public as $$
  update public.movplay_waitlist set status = 'joined'
  where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and status in ('wait', 'invited');
$$;
revoke all on function public.movplay_mark_joined() from public, anon;
grant execute on function public.movplay_mark_joined() to authenticated;

-- 이미 가입해서 MoV-play를 쓰고 있는 사람은 지금 한 번에 반영
update public.movplay_waitlist w set status = 'joined'
from auth.users u
where lower(u.email) = lower(w.email) and w.status in ('wait', 'invited')
  and exists (select 1 from public.movplay_docs d where d.owner = u.id);

notify pgrst, 'reload schema';

-- ── 회원 탈퇴: 로그인 계정까지 바로 지우기 (앱의 '회원 탈퇴'가 부름) ─────────
create or replace function public.movplay_delete_me() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.movplay_docs where owner = auth.uid() and col not in ('tourneys', 'rulebooks', 'reads');
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.movplay_delete_me() from public, anon;
grant execute on function public.movplay_delete_me() to authenticated;
notify pgrst, 'reload schema';
