-- Tables, integrity rules and access rules for the QR flower message card.
-- Staff can only read cards here. Card writes arrive in later phases as functions,
-- so every status change goes through one audited path.

create schema if not exists private;
revoke all on schema private from public;

create type public.occasion as enum
  ('birthday', 'anniversary', 'valentines', 'thank_you', 'congratulations', 'other');

-- "Deactivated" is cards.deactivated_at, so reactivating returns a card to its earlier status.
create type public.card_status as enum
  ('draft', 'pending_review', 'approved', 'ready_to_print', 'printed', 'completed');

create type public.review_state as enum
  ('draft', 'pending', 'approved', 'rejected', 'superseded');

-- 128 random bits, URL-safe.
create function private.new_public_slug() returns text
language sql volatile set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_')
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  order_reference text not null check (char_length(btrim(order_reference)) between 1 and 64),
  customer_contact text check (char_length(customer_contact) <= 200),
  status public.card_status not null default 'draft',
  public_slug text not null unique default private.new_public_slug(),
  form_token_hash text unique,
  edit_token_hash text unique,
  live_version_id uuid,
  scan_count bigint not null default 0,
  last_scanned_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deactivated_at timestamptz
);

create unique index cards_order_reference_key on public.cards (lower(btrim(order_reference)));
create index cards_status_updated_idx on public.cards (status, updated_at desc);
create index cards_created_by_idx on public.cards (created_by);

create table public.card_versions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards (id) on delete cascade,
  version_no integer not null check (version_no > 0),
  review_state public.review_state not null default 'draft',
  recipient_name text check (char_length(recipient_name) <= 80),
  sender_name text check (char_length(sender_name) <= 80),
  message text check (char_length(message) <= 500),
  occasion public.occasion,
  occasion_date date,
  template_id text,
  font_id text,
  consent_at timestamptz,
  submitted_at timestamptz,
  submitted_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  rejection_note text check (char_length(rejection_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (card_id, version_no),
  unique (id, card_id),
  constraint submitted_versions_are_complete check (
    review_state = 'draft' or (
      recipient_name is not null and btrim(recipient_name) <> ''
      and message is not null and btrim(message, E' \t\r\n') <> ''
      and occasion is not null
      and template_id is not null
      and font_id is not null
      and consent_at is not null
      and submitted_at is not null
    )
  ),
  constraint approved_versions_have_a_time check (review_state <> 'approved' or approved_at is not null)
);

create unique index one_open_version_per_card on public.card_versions (card_id)
  where review_state in ('draft', 'pending');
create unique index one_approved_version_per_card on public.card_versions (card_id)
  where review_state = 'approved';
create index card_versions_submitted_by_idx on public.card_versions (submitted_by);
create index card_versions_approved_by_idx on public.card_versions (approved_by);

-- The live version must belong to the same card.
alter table public.cards add constraint cards_live_version_fkey
  foreign key (live_version_id, id) references public.card_versions (id, card_id);

create table public.message_suggestions (
  id uuid primary key default gen_random_uuid(),
  occasion public.occasion not null,
  body text not null check (char_length(body) between 1 and 500),
  sort_order smallint not null,
  unique (occasion, sort_order)
);

create table public.brand_settings (
  id boolean primary key default true check (id),
  brand_name text not null check (char_length(btrim(brand_name)) between 1 and 80),
  cta_label text not null default 'Order your flowers' check (char_length(btrim(cta_label)) between 1 and 40),
  cta_url text check (cta_url ~ '^https://' and char_length(cta_url) <= 300),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- A scan must not look like an edit, so the counters do not move updated_at.
create trigger cards_touch before update of
  order_reference, customer_contact, status, form_token_hash, edit_token_hash, live_version_id, deactivated_at
  on public.cards for each row execute function private.touch_updated_at();
create trigger card_versions_touch before update on public.card_versions
  for each row execute function private.touch_updated_at();
create trigger brand_settings_touch before update on public.brand_settings
  for each row execute function private.touch_updated_at();

-- Printed QR codes contain the slug, so it can never change.
create function private.keep_public_slug() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.public_slug is distinct from old.public_slug then
    raise exception 'public_slug cannot change';
  end if;
  return new;
end
$$;
create trigger cards_keep_public_slug before update on public.cards
  for each row execute function private.keep_public_slug();

-- Staff means "has a profile row". An Auth user alone gets nothing.
create function private.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()))
$$;
revoke all on function private.is_staff() from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.new_public_slug() to service_role;

alter table public.profiles enable row level security;
alter table public.cards enable row level security;
alter table public.card_versions enable row level security;
alter table public.message_suggestions enable row level security;
alter table public.brand_settings enable row level security;

revoke all on public.profiles, public.cards, public.card_versions,
  public.message_suggestions, public.brand_settings from anon, authenticated;
grant select on public.profiles, public.cards, public.card_versions,
  public.message_suggestions, public.brand_settings to authenticated;
grant update (brand_name, cta_label, cta_url, updated_by) on public.brand_settings to authenticated;
grant select, insert, update, delete on public.profiles, public.cards, public.card_versions,
  public.message_suggestions, public.brand_settings to service_role;

create policy "staff read profiles" on public.profiles
  for select to authenticated using ((select private.is_staff()));
create policy "staff read cards" on public.cards
  for select to authenticated using ((select private.is_staff()));
create policy "staff read versions" on public.card_versions
  for select to authenticated using ((select private.is_staff()));
create policy "staff read suggestions" on public.message_suggestions
  for select to authenticated using ((select private.is_staff()));
create policy "staff read brand settings" on public.brand_settings
  for select to authenticated using ((select private.is_staff()));
create policy "staff update brand settings" on public.brand_settings
  for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()) and updated_by = (select auth.uid()));

insert into public.brand_settings (brand_name) values ('Flowerista');

insert into public.message_suggestions (occasion, sort_order, body) values
  ('birthday', 1, 'Happy birthday! Wishing you a year filled with love, laughter, and beautiful surprises.'),
  ('birthday', 2, 'Another year of wonderful you. I hope today is as bright and lovely as these flowers.'),
  ('birthday', 3, 'Happy birthday to someone who makes every day better. Enjoy every moment of your day!'),
  ('anniversary', 1, 'Happy anniversary, my love. I would choose you again, every single time.'),
  ('anniversary', 2, 'Thank you for another year of love, patience, and laughter. Here is to many more.'),
  ('anniversary', 3, 'Happy anniversary to a beautiful couple. May your love keep growing every year.'),
  ('valentines', 1, 'Happy Valentine''s Day! You are my favorite person, today and every day.'),
  ('valentines', 2, 'These flowers are lovely, but they still cannot compare to you.'),
  ('valentines', 3, 'Thank you for making my heart feel at home. Happy Valentine''s Day, my love.'),
  ('thank_you', 1, 'Thank you for your kindness. It meant more to me than words can say.'),
  ('thank_you', 2, 'A small thank you for the big difference you have made.'),
  ('thank_you', 3, 'I am so grateful for you. Thank you for always being there.'),
  ('congratulations', 1, 'Congratulations! Your hard work paid off, and I am so proud of you.'),
  ('congratulations', 2, 'You did it! Wishing you even more success in everything ahead.'),
  ('congratulations', 3, 'Congratulations on this new chapter. May it bring you so much joy.'),
  ('other', 1, 'Just a little something to make you smile today.'),
  ('other', 2, 'Thinking of you and sending you all my love.'),
  ('other', 3, 'I hope these flowers brighten your day as much as you brighten mine.');
