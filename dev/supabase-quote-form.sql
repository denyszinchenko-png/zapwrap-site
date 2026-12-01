-- Zap Wrap Naples: storage for website quote requests.
-- Run once in the Supabase SQL editor of the project, then paste the project
-- URL and the publishable (anon) key into CONFIG at the top of quote-form.js.
--
-- Security model: the browser holds a public key, so the only thing it may do
-- is INSERT. There is no SELECT policy anywhere, so no visitor can read back a
-- request or a photo. The studio reads everything through the dashboard or a
-- service-role key, which never leaves the server side.

create extension if not exists pgcrypto;

create table if not exists public.quote_requests (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  car           text not null check (length(car) between 2 and 200),
  service       text check (length(service) <= 200),
  service_key   text check (length(service_key) <= 60),
  finish        text check (length(finish) <= 200),
  paint         text check (length(paint) <= 60),
  notes         text check (length(notes) <= 2000),
  name          text check (length(name) <= 120),
  contact       text not null check (length(contact) between 3 and 200),
  preferred_contact text check (preferred_contact is null or length(preferred_contact) <= 20),
  photos        text[] not null default '{}' check (array_length(photos, 1) is null or array_length(photos, 1) <= 5),
  photo_prefix  text check (length(photo_prefix) <= 80),
  page          text check (length(page) <= 200),
  lang          text check (length(lang) <= 8),
  campaign      jsonb not null default '{}'::jsonb,
  handled       boolean not null default false
);

comment on table public.quote_requests is 'Quote requests sent from zapwrapnaples.com. Insert-only for anon.';

alter table public.quote_requests enable row level security;

-- Insert-only for the public key. No select, no update, no delete policy:
-- anything not granted by a policy is denied under RLS.
drop policy if exists "site visitors can file a request" on public.quote_requests;
create policy "site visitors can file a request"
  on public.quote_requests
  for insert
  to anon
  with check (true);

-- Data API access: RLS decides which rows, the grant decides whether the table
-- is reachable at all. Both are required.
grant usage on schema public to anon;
grant insert on table public.quote_requests to anon;

-- ---------------------------------------------------------------------------
-- Storage: private bucket for the photos that come with a request.
-- Create the bucket in the dashboard (Storage > New bucket, name quote-photos,
-- public OFF, file size limit 10 MB, allowed MIME image/jpeg,image/png,image/webp)
-- or with the statement below, then apply the policy.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quote-photos', 'quote-photos', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

-- INSERT only: upload is allowed, overwriting someone else's file is not
-- (an upsert would additionally need SELECT and UPDATE, which we deliberately
-- do not grant).
drop policy if exists "site visitors can upload request photos" on storage.objects;
create policy "site visitors can upload request photos"
  on storage.objects
  for insert
  to anon
  with check (bucket_id = 'quote-photos');

-- ---------------------------------------------------------------------------
-- Reading the requests (studio side, service role only):
--   select created_at, car, service, finish, paint, name, contact, notes, photos
--   from public.quote_requests
--   where not handled
--   order by created_at desc;
-- Photo links are signed on demand from the dashboard; the bucket stays private.
-- ---------------------------------------------------------------------------
