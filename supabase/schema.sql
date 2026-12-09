-- Run this once in your Supabase project's SQL Editor.
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  caption text not null default '',
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  inserted_at timestamptz not null default now()
);

alter table public.photos enable row level security;

create policy "Users can read their own photos"
  on public.photos for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own photos"
  on public.photos for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own photos"
  on public.photos for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own photos"
  on public.photos for delete
  to authenticated
  using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'travel-photos',
  'travel-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Users can view their own travel photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'travel-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own travel photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'travel-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update their own travel photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'travel-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'travel-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own travel photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'travel-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
