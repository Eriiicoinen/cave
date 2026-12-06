-- Recettes & Menus sur le projet d'Alexandre : complément de la version autonome de Ma Cave.
-- Ajoute ce qui manque par rapport au schéma du dépôt recettes (état au 06/12/2026, jusqu'à 20261123000000_drinks).
-- La cave et le foyer existants ne sont pas modifiés ; recipes et week_items (vides) sont complétées sur place,
-- car les tables de la cave y font référence.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- unaccent n'est pas IMMUTABLE : wrapper pour pouvoir l'indexer
create or replace function public.f_norm(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

-- ------------------------------------------------------------------ foyer
alter table public.households alter column week_start_dow type smallint;
alter table public.households add constraint households_week_start_dow_check check (week_start_dow between 0 and 6);
alter table public.households add column people smallint not null default 2 check (people between 1 and 20);

create policy "leave household" on public.household_members for delete using (user_id = auth.uid());
grant delete on public.household_members to authenticated;

-- ------------------------------------------------------------------ rayons, ingrédients
create table public.aisles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  position int not null default 0
);
create index on public.aisles (household_id, position);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  default_unit text,
  aisle_id uuid references public.aisles(id) on delete set null,
  is_staple boolean not null default false,
  created_at timestamptz not null default now(),
  pack_size numeric check (pack_size > 0),
  pack_label text,
  pack_unit text
);
create unique index ingredients_name_uq on public.ingredients (household_id, public.f_norm(name));
create index ingredients_name_trgm on public.ingredients using gin (public.f_norm(name) extensions.gin_trgm_ops);

-- Rayons par défaut pour les foyers existants (Recettes les crée avec le foyer)
insert into public.aisles (household_id, name, position)
select h.id, a.name, a.pos
  from public.households h,
       unnest(array['Fruits & légumes','Boucherie / poisson','Crèmerie','Épicerie','Boulangerie',
                    'Surgelés','Boissons','Hygiène / maison','Autre']) with ordinality as a(name, pos)
 where not exists (select 1 from public.aisles x where x.household_id = h.id);

-- ------------------------------------------------------------------ recettes (table existante, vide)
alter table public.recipes
  add column seasons text[] not null default '{}',
  add column rating smallint check (rating between 1 and 5),
  add column servings smallint not null default 4 check (servings > 0),
  add column prep_minutes int,
  add column cook_minutes int,
  add column steps text[] not null default '{}',
  add column notes text,
  add column is_favorite boolean not null default false,
  add column source_kind text not null default 'manual' check (source_kind in ('manual','url','claude','text','photo')),
  add column source_url text,
  add column photo_url text,
  add column created_by uuid references auth.users(id) on delete set null,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now(),
  add column yield_unit text,
  add column is_simple boolean not null default false,
  add constraint recipes_category_check
    check (category in ('Entrée','Plat','Accompagnement','Soupe','Salade','Dessert','Autre'));
-- Accords : liste d'objets { name, style, why } (jsonb) au lieu de text[]
alter table public.recipes alter column drinks drop default;
alter table public.recipes alter column drinks type jsonb using '[]'::jsonb;
alter table public.recipes alter column drinks set default '[]'::jsonb;
alter table public.recipes add constraint recipes_drinks_check check (jsonb_typeof(drinks) = 'array');
create index on public.recipes (household_id);
create index recipes_name_trgm on public.recipes using gin (public.f_norm(name) extensions.gin_trgm_ops);

drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  quantity numeric,
  unit text,
  note text,
  position int not null default 0
);
create index on public.recipe_ingredients (recipe_id);
create index on public.recipe_ingredients (ingredient_id);

-- ------------------------------------------------------------------ semaine (table existante, vide)
alter table public.week_items
  add column week_start date not null,
  add column servings smallint check (servings > 0),
  add column position int not null default 0,
  add column created_at timestamptz not null default now(),
  add column leftover_of uuid references public.week_items(id) on delete cascade,
  add column reviewed_at timestamptz,
  add column cook_id uuid references auth.users(id) on delete set null,
  add constraint week_items_meal_check check (meal in ('midi','soir')),
  add constraint week_items_check check (recipe_id is not null or free_text is not null),
  add constraint week_items_check1 check ((day is null) = (meal is null));
alter table public.week_items drop constraint week_items_recipe_id_fkey;
alter table public.week_items add constraint week_items_recipe_id_fkey
  foreign key (recipe_id) references public.recipes(id) on delete cascade;
create index on public.week_items (household_id, week_start);
create index on public.week_items (leftover_of);

create view public.recipe_stats with (security_invoker = true) as
  select recipe_id, max(day) as last_cooked, count(*)::int as times_cooked
  from public.week_items
  where recipe_id is not null and day is not null and day <= current_date
  group by recipe_id;

-- ------------------------------------------------------------------ courses
create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  label text not null,
  aisle_id uuid references public.aisles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index recurring_items_label_uq on public.recurring_items (household_id, public.f_norm(label));

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  week_start date not null,
  origin text not null constraint shopping_items_origin_check check (origin in ('menu', 'manual', 'recurring')),
  ingredient_id uuid references public.ingredients(id) on delete cascade,
  label text not null,
  quantity numeric,
  unit text,
  aisle_id uuid references public.aisles(id) on delete set null,
  sources text[] not null default '{}',
  is_staple boolean not null default false,
  hidden boolean not null default false,
  checked boolean not null default false,
  checked_by uuid references auth.users(id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  recurring_id uuid references public.recurring_items(id) on delete cascade
);
create index on public.shopping_items (household_id, week_start);
create unique index shopping_items_recurring_uq on public.shopping_items (week_start, recurring_id) where recurring_id is not null;

create table public.store_products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  item_key text not null,
  url text not null check (url ~ '^https://'),
  title text,
  updated_at timestamptz not null default now(),
  unique (household_id, item_key)
);

create table public.periods (
  household_id uuid not null references public.households(id) on delete cascade,
  start date not null,
  days smallint not null check (days between 1 and 28),
  primary key (household_id, start)
);

-- ------------------------------------------------------------------ connecteur Claude
create table public.connector_tokens (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Claude',
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index on public.connector_tokens (household_id);

-- ------------------------------------------------------------------ RLS et droits
alter table public.aisles enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recurring_items enable row level security;
alter table public.shopping_items enable row level security;
alter table public.store_products enable row level security;
alter table public.periods enable row level security;
alter table public.connector_tokens enable row level security;

create policy "members all" on public.aisles for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.ingredients for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.recipe_ingredients for all
  using (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_member(r.household_id)))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_member(r.household_id)));
create policy "members all" on public.recurring_items for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.shopping_items for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all" on public.store_products for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members read" on public.periods for select using (public.is_member(household_id));
create policy "members see tokens" on public.connector_tokens for select using (public.is_member(household_id));
create policy "members revoke tokens" on public.connector_tokens for delete using (public.is_member(household_id));

grant select, insert, update, delete on
  public.aisles, public.ingredients, public.recipe_ingredients, public.recurring_items,
  public.shopping_items, public.store_products
to authenticated;
grant select on public.periods, public.recipe_stats to authenticated;
grant select, delete on public.connector_tokens to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

-- ------------------------------------------------------------------ foyer : rayons à la création, rejoindre
create or replace function public.create_household(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select household_id into h from public.household_members where user_id = auth.uid() limit 1;
  if h is not null then return h; end if;
  insert into public.households (name) values (p_name) returning id into h;
  insert into public.household_members (household_id, user_id, display_name) values (h, auth.uid(), p_display_name);
  insert into public.aisles (household_id, name, position)
  select h, a.name, a.pos from unnest(array[
    'Fruits & légumes','Boucherie / poisson','Crèmerie','Épicerie','Boulangerie',
    'Surgelés','Boissons','Hygiène / maison','Autre']) with ordinality as a(name, pos);
  return h;
end $$;

create or replace function public.join_household(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into h from public.households where invite_code = upper(trim(p_code));
  if h is null then raise exception 'Code d''invitation inconnu'; end if;
  insert into public.household_members (household_id, user_id, display_name)
  values (h, auth.uid(), p_display_name) on conflict do nothing;
  return h;
end $$;
revoke execute on function public.join_household(text, text) from anon, public;
grant execute on function public.join_household(text, text) to authenticated;

-- ------------------------------------------------------------------ recherche
create or replace function public.search_recipes(p_household uuid, p_query text)
returns setof public.recipes
language sql stable set search_path = '' as $$
  with q as (select public.f_norm(p_query) as t)
  select r.* from public.recipes r, q
  where r.household_id = p_household
    and (
      q.t = ''
      or strpos(public.f_norm(r.name), q.t) > 0
      or extensions.word_similarity(q.t, public.f_norm(r.name)) > 0.4
      or strpos(public.f_norm(array_to_string(r.tags, ' ')), q.t) > 0
      or strpos(public.f_norm(r.notes), q.t) > 0
      or exists (
        select 1 from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
        where ri.recipe_id = r.id
          and (strpos(public.f_norm(i.name), q.t) > 0
               or extensions.word_similarity(q.t, public.f_norm(i.name)) > 0.5))
    )
  order by
    (strpos(public.f_norm(r.name), q.t) > 0) desc,
    extensions.word_similarity(q.t, public.f_norm(r.name)) desc,
    r.name
$$;
grant execute on function public.f_norm(text), public.search_recipes(uuid, text) to authenticated;

create or replace function public.replace_recipe_ingredients(p_recipe uuid, p_lines jsonb)
returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.recipes r where r.id = p_recipe and public.is_member(r.household_id)) then
    raise exception 'Recette introuvable';
  end if;
  delete from public.recipe_ingredients where recipe_id = p_recipe;
  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit, note, position)
  select p_recipe, (l->>'ingredient_id')::uuid, (l->>'quantity')::numeric, nullif(l->>'unit', ''),
         nullif(l->>'note', ''), (l->>'position')::int
  from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) as l;
end $$;
revoke execute on function public.replace_recipe_ingredients(uuid, jsonb) from anon, public;
grant execute on function public.replace_recipe_ingredients(uuid, jsonb) to authenticated, service_role;

create or replace function public.review_meal(p_item uuid, p_rating int, p_note text)
returns void language plpgsql set search_path = '' as $$
declare
  v_recipe uuid;
  v_day date;
begin
  select w.recipe_id, w.day into v_recipe, v_day from public.week_items w
   where w.id = p_item and public.is_member(w.household_id);
  if not found then raise exception 'Repas introuvable'; end if;
  if p_rating is not null and (p_rating < 1 or p_rating > 5) then raise exception 'Note invalide'; end if;
  if v_recipe is not null and (p_rating is not null or nullif(trim(p_note), '') is not null) then
    update public.recipes r set
      rating = coalesce(p_rating, r.rating),
      notes = case when nullif(trim(p_note), '') is null then r.notes
                   else concat_ws(E'\n', nullif(r.notes, ''), to_char(coalesce(v_day, current_date), 'DD/MM/YYYY') || ' : ' || trim(p_note)) end
     where r.id = v_recipe;
  end if;
  update public.week_items set reviewed_at = now() where id = p_item;
end $$;
revoke execute on function public.review_meal(uuid, int, text) from anon, public;
grant execute on function public.review_meal(uuid, int, text) to authenticated;

create or replace function public.create_connector_token(p_label text default 'Claude') returns text
language plpgsql security definer set search_path = '' as $$
declare
  h uuid;
  t text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select household_id into h from public.household_members where user_id = auth.uid() order by joined_at limit 1;
  if h is null then raise exception 'Aucun foyer'; end if;
  t := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.connector_tokens (household_id, user_id, label, token_hash)
  values (h, auth.uid(), coalesce(nullif(trim(p_label), ''), 'Claude'), encode(extensions.digest(t, 'sha256'), 'hex'));
  return t;
end $$;
revoke execute on function public.create_connector_token(text) from anon, public;
grant execute on function public.create_connector_token(text) to authenticated;

-- ------------------------------------------------------------------ périodes
create or replace function public.period_start(p_day date, p_dow int) returns date
language sql immutable set search_path = '' as $$
  select p_day - ((extract(dow from p_day)::int - p_dow + 7) % 7)
$$;
grant execute on function public.period_start(date, int) to authenticated, service_role;

create or replace function public.period_of(p_household uuid, p_day date, out p_start date, out p_days int)
language plpgsql stable set search_path = '' as $$
declare
  v_dow int;
  v_lo date;
  v_hi date;
  v_b0 date;
  v_edges date[];
  v_bounds date[];
  i int;
begin
  select p.start, p.days into p_start, p_days from public.periods p
   where p.household_id = p_household and p.start <= p_day and p_day < p.start + p.days;
  if found then return; end if;

  select week_start_dow into v_dow from public.households where id = p_household;
  select max(p.start + p.days) into v_lo from public.periods p where p.household_id = p_household and p.start + p.days <= p_day;
  select min(p.start) into v_hi from public.periods p where p.household_id = p_household and p.start > p_day;

  v_b0 := public.period_start(p_day, coalesce(v_dow, 1));
  select array_agg(b order by b) into v_bounds
    from generate_series(v_b0 - 21, v_b0 + 21, interval '7 days') g(t), lateral (select t::date as b) x
   where (v_lo is null or x.b > v_lo) and (v_hi is null or x.b < v_hi);
  v_bounds := coalesce(v_bounds, '{}');
  if v_lo is not null and array_length(v_bounds, 1) > 0 and v_bounds[1] - v_lo < 4 then v_bounds := v_bounds[2:]; end if;
  if v_hi is not null and array_length(v_bounds, 1) > 0 and v_hi - v_bounds[array_length(v_bounds, 1)] < 4 then
    v_bounds := v_bounds[1:array_length(v_bounds, 1) - 1];
  end if;

  v_edges := v_bounds;
  if v_lo is not null then v_edges := array_prepend(v_lo, v_edges); end if;
  if v_hi is not null then v_edges := array_append(v_edges, v_hi); end if;

  p_start := null;
  for i in 1 .. coalesce(array_length(v_edges, 1), 0) loop
    if v_edges[i] <= p_day then p_start := v_edges[i]; end if;
  end loop;
  if p_start is null then p_start := v_b0; end if;
  p_days := 7;
  for i in 1 .. coalesce(array_length(v_edges, 1), 0) loop
    if v_edges[i] > p_start then p_days := v_edges[i] - p_start; exit; end if;
  end loop;
end $$;
grant execute on function public.period_of(uuid, date) to authenticated, service_role;

create or replace function public.rekey_periods(p_household uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.week_items w
     set week_start = (public.period_of(p_household, coalesce(w.day, w.week_start))).p_start
   where w.household_id = p_household;
  delete from public.shopping_items where household_id = p_household and origin = 'menu';
  delete from public.shopping_items s
   using public.shopping_items t
   where s.household_id = p_household and t.household_id = p_household
     and s.recurring_id is not null and s.recurring_id = t.recurring_id
     and (public.period_of(p_household, s.week_start)).p_start = (public.period_of(p_household, t.week_start)).p_start
     and (s.checked, s.id::text) < (t.checked, t.id::text);
  update public.shopping_items s
     set week_start = (public.period_of(p_household, s.week_start)).p_start
   where s.household_id = p_household;
end $$;
revoke execute on function public.rekey_periods(uuid) from anon, public, authenticated;

create or replace function public.set_period(p_household uuid, p_start date, p_days int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_household) then raise exception 'forbidden'; end if;
  if p_start is null or p_days is null or p_days < 1 or p_days > 28 then raise exception 'Période invalide (1 à 28 jours)'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_household::text || 'periods', 0));
  delete from public.periods where household_id = p_household and start < p_start + p_days and p_start < start + days;
  insert into public.periods (household_id, start, days) values (p_household, p_start, p_days);
  perform public.rekey_periods(p_household);
end $$;

create or replace function public.clear_period(p_household uuid, p_day date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_household) then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_household::text || 'periods', 0));
  delete from public.periods where household_id = p_household and start <= p_day and p_day < start + days;
  perform public.rekey_periods(p_household);
end $$;

create or replace function public.set_week_start(p_household uuid, p_dow int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_household) then raise exception 'forbidden'; end if;
  if p_dow is null or p_dow < 0 or p_dow > 6 then raise exception 'Jour invalide'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_household::text || 'periods', 0));
  update public.households set week_start_dow = p_dow where id = p_household;
  perform public.rekey_periods(p_household);
end $$;
revoke execute on function public.set_period(uuid, date, int) from anon, public;
revoke execute on function public.clear_period(uuid, date) from anon, public;
revoke execute on function public.set_week_start(uuid, int) from anon, public;
grant execute on function public.set_period(uuid, date, int) to authenticated;
grant execute on function public.clear_period(uuid, date) to authenticated;
grant execute on function public.set_week_start(uuid, int) to authenticated;

-- ------------------------------------------------------------------ liste de courses générée depuis le menu
create or replace function public.shopping_desired(p_household uuid, p_week date)
returns table (ingredient_id uuid, ukey text, q numeric, sources text[], name text, aisle_id uuid, is_staple boolean)
language sql stable set search_path = '' as $$
  with lines as (
    select ri.ingredient_id,
      case when ri.unit in ('g', 'kg') then 'g'
           when ri.unit in ('ml', 'cl', 'dl', 'l') then 'ml'
           else coalesce(ri.unit, '') end as ukey,
      ri.quantity
        * case ri.unit when 'kg' then 1000 when 'cl' then 10 when 'dl' then 100 when 'l' then 1000 else 1 end
        * (coalesce(w.servings, r.servings)::numeric / r.servings) as q,
      r.name as recipe_name
    from public.week_items w
    join public.recipes r on r.id = w.recipe_id
    join public.recipe_ingredients ri on ri.recipe_id = r.id
    where w.household_id = p_household and w.week_start = p_week
  )
  select l.ingredient_id, l.ukey, round(sum(l.q), 2), array_agg(distinct l.recipe_name order by l.recipe_name),
         i.name, i.aisle_id, i.is_staple
  from lines l join public.ingredients i on i.id = l.ingredient_id
  group by l.ingredient_id, l.ukey, i.name, i.aisle_id, i.is_staple
$$;

create or replace function public.sync_shopping_list(p_household uuid, p_week date, p_carry_manual boolean default false)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_missing jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_member(p_household) then
    raise exception 'forbidden';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_household::text || p_week::text, 0));

  if p_carry_manual then
    update public.shopping_items set week_start = p_week
    where household_id = p_household and origin = 'manual' and not checked and week_start < p_week;
  end if;

  update public.shopping_items s
     set quantity = d.q, sources = d.sources, label = d.name, aisle_id = d.aisle_id, is_staple = d.is_staple
    from public.shopping_desired(p_household, p_week) d
   where s.household_id = p_household and s.week_start = p_week and s.origin = 'menu'
     and s.ingredient_id = d.ingredient_id and coalesce(s.unit, '') = d.ukey
     and (s.quantity is distinct from d.q or s.sources is distinct from d.sources or s.label <> d.name
          or s.aisle_id is distinct from d.aisle_id or s.is_staple <> d.is_staple);

  insert into public.shopping_items (household_id, week_start, origin, ingredient_id, label, quantity, unit, aisle_id, sources, is_staple)
  select p_household, p_week, 'menu', d.ingredient_id, d.name, d.q, nullif(d.ukey, ''), d.aisle_id, d.sources, d.is_staple
    from public.shopping_desired(p_household, p_week) d
   where not exists (
     select 1 from public.shopping_items s
      where s.household_id = p_household and s.week_start = p_week and s.origin = 'menu'
        and s.ingredient_id = d.ingredient_id and coalesce(s.unit, '') = d.ukey);

  delete from public.shopping_items s
   where s.household_id = p_household and s.week_start = p_week and s.origin = 'menu'
     and not exists (
       select 1 from public.shopping_desired(p_household, p_week) d
        where d.ingredient_id = s.ingredient_id and d.ukey = coalesce(s.unit, ''));

  if p_week >= (public.period_of(p_household, (now() at time zone 'Europe/Paris')::date)).p_start then
    insert into public.shopping_items (household_id, week_start, origin, label, aisle_id, recurring_id)
    select p_household, p_week, 'recurring', r.label, r.aisle_id, r.id
      from public.recurring_items r
     where r.household_id = p_household
       and not exists (select 1 from public.shopping_items s where s.week_start = p_week and s.recurring_id = r.id)
    on conflict do nothing;
  end if;

  select jsonb_agg(distinct r.name) into v_missing
    from public.week_items w join public.recipes r on r.id = w.recipe_id
   where w.household_id = p_household and w.week_start = p_week
     and not exists (select 1 from public.recipe_ingredients ri where ri.recipe_id = r.id);

  return jsonb_build_object('missing', coalesce(v_missing, '[]'::jsonb));
end $$;
revoke execute on function public.shopping_desired(uuid, date) from anon, public;
revoke execute on function public.sync_shopping_list(uuid, date, boolean) from anon, public;
grant execute on function public.shopping_desired(uuid, date) to authenticated, service_role;
grant execute on function public.sync_shopping_list(uuid, date, boolean) to authenticated, service_role;

grant execute on all functions in schema public to service_role;

-- ------------------------------------------------------------------ photos des plats
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "members read photos" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-photos' and public.photo_household_ok(name));
create policy "members add photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-photos' and public.photo_household_ok(name));
create policy "members delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos' and public.photo_household_ok(name));

-- ------------------------------------------------------------------ temps réel
alter publication supabase_realtime add table
  public.recipes, public.recipe_ingredients, public.ingredients, public.aisles,
  public.week_items, public.shopping_items, public.household_members,
  public.recurring_items, public.store_products, public.periods;

-- ------------------------------------------------------------------ rappel du dimanche (Recettes)
-- Heure UTC (17 h ≈ 18-19 h à Paris) ; la fonction n'envoie que le jour réglé. Clé lue dans le coffre.
select cron.schedule('recettes-rappel-dimanche', '0 17 * * *', $$
  select net.http_post(
    url := 'https://qdoqpkfcqeprulmbquzh.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_key')),
    body := '{}'::jsonb)
$$);
