-- Ma Cave, version autonome (sans Recettes & Menus) : foyer + cave, sur un projet Supabase dédié.
-- Assemblé à partir des migrations « cellar » du dépôt recettes ; recipes et week_items sont des tables vides
-- gardées pour que la fonction cellar marche sans changement (pas de menus ni de recettes ici).


-- Rôle serveur (fonctions Edge) : pas d'accès par défaut aux nouvelles tables sur les projets récents.
grant usage on schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant execute on functions to service_role;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ------------------------------------------------------------------ foyer
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  week_start_dow int not null default 1,
  created_at timestamptz not null default now()
);
create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index on public.household_members (user_id);

create or replace function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members m where m.household_id = h and m.user_id = auth.uid())
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

-- Premier passage dans l'app : crée le foyer de l'utilisateur (une seule fois).
create or replace function public.create_household(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select household_id into h from public.household_members where user_id = auth.uid() limit 1;
  if h is not null then return h; end if;
  insert into public.households (name) values (p_name) returning id into h;
  insert into public.household_members (household_id, user_id, display_name) values (h, auth.uid(), p_display_name);
  return h;
end $$;
revoke execute on function public.create_household(text, text) from public, anon;
grant execute on function public.create_household(text, text) to authenticated;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
create policy "members read household" on public.households for select using (public.is_member(id));
create policy "members rename household" on public.households for update using (public.is_member(id));
create policy "members see members" on public.household_members for select using (public.is_member(household_id));
create policy "edit own membership" on public.household_members for update using (user_id = auth.uid());
grant select, update on public.households to authenticated;
grant select, update on public.household_members to authenticated;
grant select on public.households, public.household_members to service_role;

create or replace function public.photo_household_ok(p_name text) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  return public.is_member(((storage.foldername(p_name))[1])::uuid);
exception when invalid_text_representation then
  return false;
end $$;
grant execute on function public.photo_household_ok(text) to authenticated;

-- Tables de Recettes lues par la fonction cellar : vides ici (pas de menus, pas de carnet de recettes).
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  category text not null default 'Plat',
  tags text[] not null default '{}',
  drinks text[] not null default '{}'
);
create table public.week_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  day date,
  meal text,
  free_text text,
  recipe_id uuid references public.recipes(id) on delete set null
);
alter table public.recipes enable row level security;
alter table public.week_items enable row level security;
create policy "members all" on public.recipes for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.week_items for all using (public.is_member(household_id)) with check (public.is_member(household_id));
grant select, insert, update, delete on public.recipes, public.week_items to authenticated, service_role;

-- Notifications : un abonnement par téléphone
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "own subscriptions" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(household_id));
grant select, insert, update, delete on public.push_subscriptions to authenticated, service_role;

-- Quota quotidien d'appels à Claude (version de test : la clé API est payée par quelqu'un d'autre)
create table public.cellar_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  calls int not null default 0,
  web int not null default 0,
  primary key (user_id, day)
);
alter table public.cellar_usage enable row level security;
create policy "own usage" on public.cellar_usage for select using (user_id = auth.uid());
grant select on public.cellar_usage to authenticated;
create or replace function public.cellar_use(p_web boolean) returns table (calls int, web int)
language sql security definer set search_path = '' as $$
  insert into public.cellar_usage as u (user_id, day, calls, web)
  values (auth.uid(), current_date, 1, case when p_web then 1 else 0 end)
  on conflict (user_id, day) do update set calls = u.calls + 1, web = u.web + case when p_web then 1 else 0 end
  returning u.calls, u.web
$$;
revoke execute on function public.cellar_use(boolean) from public, anon;
grant execute on function public.cellar_use(boolean) to authenticated;


-- ================================================================== 20261129000000_cellar
-- Ma Cave (app sœur : https://eriiicoinen.github.io/cave/) : casiers, vins, bouteilles, mouvements.
-- Même foyer, mêmes règles RLS que Recettes. Spécification : dépôt « cave », SPEC.md.

-- Casiers : grilles de rangées × colonnes. Une bouteille occupe une case.
create table public.cellar_racks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  rows int not null check (rows between 1 and 30),
  cols int not null check (cols between 1 and 30),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.cellar_racks (household_id, position);

-- Vin = une cuvée d'un millésime. Les champs devinés par Claude sont listés dans « estimated ».
create table public.cellar_wines (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  producer text,
  cuvee text,
  appellation text,
  region text,
  country text not null default 'France',
  -- mêmes styles que recipes.drinks (Recettes) pour rapprocher accords et cave
  color text not null check (color in ('rouge', 'blanc', 'rosé', 'bulles', 'doux', 'autre')),
  vintage int check (vintage between 1800 and 2200),
  grapes text[] not null default '{}',
  abv numeric(4,1),
  volume_cl int not null default 75 check (volume_cl > 0),
  -- fenêtre de garde, en années : prêt à boire → apogée → à boire avant
  drink_from int,
  peak_from int,
  peak_until int,
  drink_until int,
  serving_temp text,
  decant_minutes int check (decant_minutes >= 0),
  profile text,
  pairings jsonb not null default '[]'::jsonb check (jsonb_typeof(pairings) = 'array'),
  notes text,
  label_url text,
  estimated text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (coalesce(producer, cuvee, appellation) is not null)
);
create index on public.cellar_wines (household_id);
create trigger cellar_wines_touch before update on public.cellar_wines
  for each row execute function public.touch_updated_at();

-- Une ligne par bouteille physique présente en cave (stock = nombre de lignes).
-- rack_id nul = pas encore rangée (ou casier supprimé) : slot_row/slot_col sont alors ignorés.
create table public.cellar_bottles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  wine_id uuid not null references public.cellar_wines(id) on delete cascade,
  rack_id uuid references public.cellar_racks(id) on delete set null,
  slot_row int check (slot_row >= 0),
  slot_col int check (slot_col >= 0),
  added_at timestamptz not null default now(),
  check ((slot_row is null) = (slot_col is null))
);
create index on public.cellar_bottles (household_id);
create index on public.cellar_bottles (wine_id);
create unique index cellar_bottles_slot on public.cellar_bottles (rack_id, slot_row, slot_col) where rack_id is not null;

-- Historique : entrées et sorties. Une sortie « bue » porte aussi la dégustation (note, coup de cœur…).
create table public.cellar_movements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  wine_id uuid not null references public.cellar_wines(id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  reason text check (reason in ('bue', 'offerte', 'cassée', 'bouchonnée', 'autre')),
  quantity int not null default 1 check (quantity > 0),
  at timestamptz not null default now(),
  by_user uuid default auth.uid() references auth.users(id) on delete set null,
  week_item_id uuid references public.week_items(id) on delete set null,
  recipe_id uuid references public.recipes(id) on delete set null,
  dish text,
  rating int check (rating between 1 and 5),
  favorite boolean not null default false,
  rebuy boolean not null default false,
  comment text,
  check ((kind = 'out') = (reason is not null))
);
create index on public.cellar_movements (household_id, at desc);
create index on public.cellar_movements (wine_id);

alter table public.cellar_racks enable row level security;
alter table public.cellar_wines enable row level security;
alter table public.cellar_bottles enable row level security;
alter table public.cellar_movements enable row level security;
create policy "members all" on public.cellar_racks for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.cellar_wines for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.cellar_bottles for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.cellar_movements for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));

grant select, insert, update, delete on
  public.cellar_racks, public.cellar_wines, public.cellar_bottles, public.cellar_movements
to authenticated;

-- Sortir une bouteille : retire la bouteille et enregistre la sortie en une seule fois (droits de l'appelant, RLS).
create or replace function public.cellar_take_out(
  p_bottle uuid, p_reason text default 'bue',
  p_week_item uuid default null, p_recipe uuid default null, p_dish text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare b public.cellar_bottles; m uuid;
begin
  delete from public.cellar_bottles where id = p_bottle returning * into b;
  if b.id is null then raise exception 'Bouteille introuvable'; end if;
  insert into public.cellar_movements (household_id, wine_id, kind, reason, week_item_id, recipe_id, dish)
  values (b.household_id, b.wine_id, 'out', p_reason, p_week_item, p_recipe, p_dish)
  returning id into m;
  return m;
end $$;
revoke execute on function public.cellar_take_out(uuid, text, uuid, uuid, text) from public, anon;
grant execute on function public.cellar_take_out(uuid, text, uuid, uuid, text) to authenticated;

alter publication supabase_realtime add table
  public.cellar_racks, public.cellar_wines, public.cellar_bottles, public.cellar_movements;

-- Photos d'étiquettes : même principe que recipe-photos (1er dossier du chemin = id du foyer).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cellar-labels', 'cellar-labels', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "members read labels" on storage.objects for select to authenticated
  using (bucket_id = 'cellar-labels' and public.photo_household_ok(name));
create policy "members add labels" on storage.objects for insert to authenticated
  with check (bucket_id = 'cellar-labels' and public.photo_household_ok(name));
create policy "members delete labels" on storage.objects for delete to authenticated
  using (bucket_id = 'cellar-labels' and public.photo_household_ok(name));

-- ================================================================== 20261129000100_cellar_more
-- Ma Cave : liste d'envies (vins à acheter, goûtés ailleurs, à racheter) et bouteilles réservées.

create table public.cellar_wishlist (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  color text check (color in ('rouge', 'blanc', 'rosé', 'bulles', 'doux', 'autre')),
  -- envie : ajout à la main · ailleurs : goûté au restaurant / chez des amis · racheter : bouteille finie
  -- équilibre / conseil : proposé par l'analyse de la cave
  source text not null default 'envie' check (source in ('envie', 'ailleurs', 'racheter', 'équilibre', 'conseil')),
  why text,
  rating int check (rating between 1 and 5),
  comment text,
  where_tasted text,
  label_url text,
  wine_id uuid references public.cellar_wines(id) on delete set null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.cellar_wishlist (household_id, created_at desc);
alter table public.cellar_wishlist enable row level security;
create policy "members all" on public.cellar_wishlist for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
grant select, insert, update, delete on public.cellar_wishlist to authenticated;
alter publication supabase_realtime add table public.cellar_wishlist;

-- Bouteille gardée pour une occasion (« 40 ans de Julie », « à offrir ») : exclue des suggestions.
alter table public.cellar_bottles add column reserved_for text;

-- Annuler une sortie : remet la bouteille à sa place et efface la sortie (droits de l'appelant).
create or replace function public.cellar_undo_out(
  p_movement uuid, p_bottle uuid, p_rack uuid, p_row int, p_col int, p_reserved text default null
) returns void
language plpgsql security invoker set search_path = '' as $$
declare m public.cellar_movements;
begin
  delete from public.cellar_movements where id = p_movement and kind = 'out' returning * into m;
  if m.id is null then raise exception 'Sortie introuvable'; end if;
  insert into public.cellar_bottles (id, household_id, wine_id, rack_id, slot_row, slot_col, reserved_for)
  values (p_bottle, m.household_id, m.wine_id, p_rack,
    case when p_rack is null then null else p_row end, case when p_rack is null then null else p_col end, p_reserved);
end $$;
revoke execute on function public.cellar_undo_out(uuid, uuid, uuid, int, int, text) from public, anon;
grant execute on function public.cellar_undo_out(uuid, uuid, uuid, int, int, text) to authenticated;

-- ================================================================== 20261129000200_cellar_push_plans
-- Ma Cave : notifications et bouteilles prévues pour les repas.

-- 1) Abonnements push : chaque app (Recettes, Ma Cave) a son propre service worker, donc ses propres abonnements.
alter table public.push_subscriptions add column app text not null default 'recettes' check (app in ('recettes', 'cave'));

-- 2) Bouteille prévue pour un repas (« pour ce soir », plan des vins de la semaine) : sert aux rappels de service.
create table public.cellar_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  day date not null,
  meal text not null default 'soir' check (meal in ('midi', 'soir')),
  wine_id uuid not null references public.cellar_wines(id) on delete cascade,
  week_item_id uuid references public.week_items(id) on delete set null,
  dish text,
  why text,
  created_at timestamptz not null default now(),
  unique (household_id, day, meal)
);
alter table public.cellar_plans enable row level security;
create policy "members all" on public.cellar_plans for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
grant select, insert, update, delete on public.cellar_plans to authenticated, service_role;
alter publication supabase_realtime add table public.cellar_plans;

-- 3) Rappels Ma Cave : le matin (note de la veille, alerte de garde le 1er du mois) et en fin d'après-midi (service).
-- Heures UTC : 7 h ≈ 8-9 h et 15 h ≈ 16-17 h à Paris. La clé est lue dans le coffre (même clé que les rappels Recettes).
select cron.schedule('cave-rappels-matin', '0 7 * * *', $$
  select net.http_post(
    url := 'https://oovpuvdpgtabebvxtnqv.supabase.co/functions/v1/cellar-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_key')),
    body := '{"slot":"matin"}'::jsonb)
$$);
select cron.schedule('cave-rappels-soir', '0 15 * * *', $$
  select net.http_post(
    url := 'https://oovpuvdpgtabebvxtnqv.supabase.co/functions/v1/cellar-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_key')),
    body := '{"slot":"soir"}'::jsonb)
$$);

-- ================================================================== 20261201000000_cellar_price
-- Ma Cave : prix d'une bouteille, en euros. Estimé par Claude au scan (le champ figure alors dans « estimated »),
-- ou lu sur une facture, ou corrigé à la main.
alter table public.cellar_wines
  add column price_eur numeric(8,2) check (price_eur >= 0);

-- ================================================================== 20261205000000_cellar_tasting
-- Ma Cave : fiche de dégustation détaillée sur une sortie « bue » (arômes, structure en bouche, note sur 100, photo).
alter table public.cellar_movements
  add column score int check (score between 50 and 100),
  add column aromas text[] not null default '{}',
  add column structure jsonb,
  add column photo_url text;

-- ================================================================== 20261206000000_cellar_prefs_alerts
-- Ma Cave : budget, profil de goût, recommandations, et alertes prix sur la liste d'envies.

-- 1) Préférences du foyer (une ligne par foyer)
create table public.cellar_prefs (
  household_id uuid primary key references public.households(id) on delete cascade,
  budget_eur numeric(8,2) check (budget_eur >= 0),          -- budget vin de l'année
  taste jsonb,                                               -- profil de goût calculé par Claude
  taste_at timestamptz,
  taste_count int not null default 0,                        -- nombre de dégustations prises en compte
  recos jsonb,                                               -- vins à découvrir
  recos_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.cellar_prefs enable row level security;
create policy "members all" on public.cellar_prefs for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
grant select, insert, update, delete on public.cellar_prefs to authenticated, service_role;

-- 2) Alertes prix : prix cible et dernier prix vu sur internet
alter table public.cellar_wishlist
  add column target_price numeric(8,2) check (target_price >= 0),
  add column last_price numeric(8,2),
  add column last_price_at timestamptz,
  add column last_price_note text,
  add column last_price_url text,
  add column alert_sent_at timestamptz,   -- dernière notification « prix sous la cible »
  add column alert_sent_price numeric(8,2);

-- 3) Vérification des prix chaque lundi à 6 h UTC (≈ 7-8 h à Paris), notification si un prix passe sous la cible.
select cron.schedule('cave-alertes-prix', '0 6 * * 1', $$
  select net.http_post(
    url := 'https://oovpuvdpgtabebvxtnqv.supabase.co/functions/v1/cellar-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_key')),
    body := '{"slot":"prix"}'::jsonb,
    timeout_milliseconds := 300000)
$$);
