-- Schéma e-shopu. Částky jsou v haléřích (integer), měna CZK.
create extension if not exists pgcrypto;

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 160),
  short_description text not null default '',
  description_md text not null default '',
  contents_info text not null default '',
  delivery_info text not null default 'Po potvrzení platby získáš přístup ke stažení v zákaznickém účtu.',
  license_info text not null default '',
  price integer not null check (price >= 0),
  sale_price integer check (sale_price is null or (sale_price >= 0 and sale_price < price)),
  sale_ends_at timestamptz,
  category text,
  tags text[] not null default '{}',
  cover_path text,
  gallery text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_featured boolean not null default false,
  is_new boolean not null default false,
  sort_order integer not null default 0,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_files (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  size_bytes bigint not null,
  content_type text,
  created_at timestamptz not null default now()
);

create table public.site_content (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  email text not null,
  status text not null default 'pending' check (status in ('pending','paid','failed','canceled','refunded')),
  total_amount integer not null check (total_amount >= 0),
  currency text not null default 'CZK',
  provider text not null default 'stripe',
  provider_session_id text unique,
  provider_payment_id text,
  checkout_url text,
  idempotency_key text unique,
  terms_accepted_at timestamptz not null,
  digital_waiver_at timestamptz not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index on public.orders (email);
create index on public.orders (provider_payment_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_amount integer not null
);

-- Opakované webhooky: unikátní (provider, event_id) zaručuje idempotenci.
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  type text not null,
  order_id uuid references public.orders(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- Kdo smí stahovat který produkt (nákup, ruční přidělení, import z Payhipu).
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  product_id uuid not null references public.products(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  source text not null default 'purchase' check (source in ('purchase','manual','import')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (email, product_id)
);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();
create trigger content_touch before update on public.site_content for each row execute function public.touch_updated_at();

-- ===== RLS =====
alter table public.admins enable row level security;
alter table public.products enable row level security;
alter table public.product_files enable row level security;
alter table public.site_content enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_events enable row level security;
alter table public.entitlements enable row level security;

create policy admins_self on public.admins for select to authenticated using (user_id = auth.uid());

create policy products_public_read on public.products for select to anon, authenticated using (status = 'published');
create policy products_admin_all on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy files_admin_all on public.product_files for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy content_public_read on public.site_content for select to anon, authenticated using (true);
create policy content_admin_write on public.site_content for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Objednávky a platební události: čtení jen admin; zápis jen service role (obchází RLS).
create policy orders_admin_read on public.orders for select to authenticated using (public.is_admin());
create policy items_admin_read on public.order_items for select to authenticated using (public.is_admin());
create policy events_admin_read on public.payment_events for select to authenticated using (public.is_admin());

create policy ent_own_read on public.entitlements for select to authenticated
  using (revoked_at is null and email = lower(auth.jwt() ->> 'email'));
create policy ent_admin_all on public.entitlements for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ===== Storage =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
 ('product-images','product-images', true, 5242880, array['image/jpeg','image/png','image/webp']),
 ('product-files','product-files', false, 104857600, array['application/pdf','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/zip','application/epub+zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

create policy images_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'product-images' and public.is_admin()) with check (bucket_id = 'product-images' and public.is_admin());
create policy files_admin_rw on storage.objects for all to authenticated
  using (bucket_id = 'product-files' and public.is_admin()) with check (bucket_id = 'product-files' and public.is_admin());
-- product-images je veřejný (čtení přes veřejnou URL). product-files nemá žádnou veřejnou ani zákaznickou politiku.

-- Zákazník vidí i později archivované produkty, které vlastní (aby je našel v účtu).
create policy products_owner_read on public.products for select to authenticated
  using (exists (select 1 from public.entitlements e
                 where e.product_id = products.id and e.revoked_at is null
                   and e.email = lower(auth.jwt() ->> 'email')));
