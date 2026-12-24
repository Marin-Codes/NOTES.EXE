-- ═══════════════════════════════════════════════════════════
-- NOTES.EXE — backend schema
-- Run once in Supabase → SQL Editor (or `supabase db push`).
--
-- Security model: the browser never talks to Supabase directly.
-- It calls /api/* (Vercel functions). Reads go through the anon role
-- and are filtered by RLS; every write uses the service-role key,
-- which only ever lives in server env vars.
-- ═══════════════════════════════════════════════════════════

grant select on public.notes to anon, authenticated;
grant select, insert, update, delete on public.notes to service_role;

-- your failed tries still count toward the 10-uploads-per-hour limit
delete from public.upload_log;

create extension if not exists pg_trgm with schema extensions;

-- ─── notes ──────────────────────────────────────────────────
create table public.notes (
  id                uuid primary key default gen_random_uuid(),
  title             text        not null check (char_length(title) between 3 and 120),
  description       text        not null default '' check (char_length(description) <= 1000),
  subject           text        not null check (subject ~ '^[a-z0-9-]{1,40}$'),
  course            text        not null default '' check (char_length(course) <= 80),
  semester          smallint    not null check (semester between 1 and 8),
  module            smallint    not null check (module between 1 and 10),
  category          text        not null default 'notes'
                    check (category in ('notes','cheat-sheet','important-questions','previous-paper','formula-sheet','summary')),
  tags              text[]      not null default '{}' check (cardinality(tags) <= 10),
  file_name         text        not null check (char_length(file_name) <= 200),
  storage_path      text        not null unique,
  file_type         text        not null
                    check (file_type in ('pdf','doc','docx','ppt','pptx','png','jpg','jpeg','webp','gif')),
  file_size         bigint      not null check (file_size > 0),
  file_hash         text,                                   -- sha256, set once the file is verified
  uploader_alias    text        not null default 'Anonymous' check (char_length(uploader_alias) <= 30),
  upload_date       timestamptz not null default now(),
  download_count    integer     not null default 0,
  visibility        text        not null default 'public'  check (visibility in ('public','private')),
  moderation_status text        not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
  search_text       text        not null default ''         -- maintained by trigger below
);

-- One copy of any file: duplicate uploads fail with unique_violation (23505).
create unique index notes_file_hash_uniq on public.notes (file_hash)
  where file_hash is not null and moderation_status <> 'rejected';

-- Library queries: filter + sort
create index notes_public_idx    on public.notes (upload_date desc)   where moderation_status = 'approved' and visibility = 'public';
create index notes_downloads_idx on public.notes (download_count desc) where moderation_status = 'approved' and visibility = 'public';
create index notes_filter_idx    on public.notes (semester, subject, module, category, file_type);
-- Substring search (ILIKE '%term%')
create index notes_search_trgm   on public.notes using gin (search_text extensions.gin_trgm_ops);

create function public.notes_set_search() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.search_text := lower(concat_ws(' ', new.title, new.description, new.subject, new.course,
                                     array_to_string(new.tags, ' '), new.file_name));
  return new;
end $$;

create trigger notes_search before insert or update on public.notes
  for each row execute function public.notes_set_search();

-- ─── Row Level Security ─────────────────────────────────────
alter table public.notes enable row level security;

-- Public can read approved + public notes. Nothing else: no insert/update/delete
-- policy exists, so anon/authenticated writes are denied. service_role bypasses RLS.
create policy "public reads approved notes" on public.notes
  for select to anon, authenticated
  using (moderation_status = 'approved' and visibility = 'public');

revoke insert, update, delete, truncate on public.notes from anon, authenticated;

-- ─── Subject counts for the explorer (RLS-filtered) ─────────
create view public.note_counts with (security_invoker = true) as
  select subject, count(*)::int as n from public.notes group by subject;
grant select on public.note_counts to anon, authenticated;

-- ─── Rate limiting (service_role only) ──────────────────────
create table public.upload_log (
  id         bigint generated always as identity primary key,
  ip_hash    text        not null,
  created_at timestamptz not null default now()
);
create index upload_log_ip_time on public.upload_log (ip_hash, created_at desc);
alter table public.upload_log enable row level security;       -- no policies = no public access
revoke all on public.upload_log from anon, authenticated;

-- Atomic "take a slot": true if this IP is under p_limit uploads in the last hour.
create function public.take_upload_slot(p_ip_hash text, p_limit int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.upload_log where ip_hash = p_ip_hash and created_at < now() - interval '1 hour';
  select count(*) into n from public.upload_log where ip_hash = p_ip_hash;
  if n >= p_limit then return false; end if;
  insert into public.upload_log (ip_hash) values (p_ip_hash);
  return true;
end $$;
revoke all on function public.take_upload_slot(text, int) from public, anon, authenticated;
grant execute on function public.take_upload_slot(text, int) to service_role;

-- ─── Download counter (service_role only) ───────────────────
-- Increments and returns the file location in one atomic statement,
-- but only for notes the public is allowed to see.
create function public.bump_download(p_id uuid) returns table (path text, name text)
language sql security definer set search_path = '' as $$
  update public.notes set download_count = download_count + 1
  where id = p_id and moderation_status = 'approved' and visibility = 'public'
  returning storage_path, file_name;
$$;
revoke all on function public.bump_download(uuid) from public, anon, authenticated;
grant execute on function public.bump_download(uuid) to service_role;

-- ─── Storage bucket ─────────────────────────────────────────
-- PRIVATE bucket. No storage.objects policies are created on purpose:
-- only the service role (our API) can create signed upload/download URLs.
-- Size/MIME limits here are a hard backstop; keep file_size_limit in sync
-- with MAX_FILE_MB in your env.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notes', 'notes', false, 20971520, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png', 'image/jpeg', 'image/webp', 'image/gif'
])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
