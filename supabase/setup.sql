create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 24),
  storage_path text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint community_posts_storage_path_matches_owner
    check (storage_path = owner_id::text || '/' || id::text || '.jpg')
);

create index if not exists community_posts_created_at_idx
  on public.community_posts (created_at desc);

alter table public.community_posts enable row level security;

grant select on public.community_posts to anon, authenticated;
grant insert, delete on public.community_posts to authenticated;

drop policy if exists "Anyone can view community posts" on public.community_posts;
create policy "Anyone can view community posts"
  on public.community_posts for select
  to anon, authenticated
  using (true);

drop policy if exists "Anonymous users can publish their own posts" on public.community_posts;
create policy "Anonymous users can publish their own posts"
  on public.community_posts for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select auth.jwt() ->> 'is_anonymous') = 'true'
    and created_at <= now()
  );

drop policy if exists "Anonymous users can delete their own posts" on public.community_posts;
create policy "Anonymous users can delete their own posts"
  on public.community_posts for delete
  to authenticated
  using (
    owner_id = (select auth.uid())
    and (select auth.jwt() ->> 'is_anonymous') = 'true'
  );

drop policy if exists "Anonymous users can upload their own album photos" on storage.objects;
create policy "Anonymous users can upload their own album photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'community-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and storage.extension(name) = 'jpg'
    and (select auth.jwt() ->> 'is_anonymous') = 'true'
  );

drop policy if exists "Anonymous users can delete their own album photos" on storage.objects;
create policy "Anonymous users can delete their own album photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'community-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and (select auth.jwt() ->> 'is_anonymous') = 'true'
  );

do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'community_posts'
  ) then
    alter publication supabase_realtime add table public.community_posts;
  end if;
end;
$$;
