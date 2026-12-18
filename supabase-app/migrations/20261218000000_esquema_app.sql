-- SharkTracker (solo app): esquema inicial del proyecto nuevo.
-- Sustituye a las 43 migraciones del proyecto viejo (supabase/migrations/).
-- Solo contiene lo que usa la app de escritorio. Ver docs/migracion-solo-app.md.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- ───────────────────────── Tablas ─────────────────────────

create table public.admins (
  user_id uuid not null
);

create table public.carga_partidas (
  game_id bigint not null,
  datos jsonb,
  completo boolean default false not null,
  bloqueo timestamp with time zone,
  updated_at timestamp with time zone default now() not null
);

create table public.carga_rangos (
  puuid text not null,
  datos jsonb not null,
  updated_at timestamp with time zone default now() not null
);

create table public.coach_uso (
  user_id uuid not null,
  dia date not null,
  llamadas integer default 0 not null,
  consejos integer default 0 not null,
  tokens_entrada bigint default 0 not null,
  tokens_salida bigint default 0 not null,
  usd numeric(12,6) default 0 not null
);

create table public.ddragon_cache (
  id boolean default true not null,
  version text not null,
  champions jsonb not null,
  updated_at timestamp with time zone default now() not null
);

create table public.elo_referencias (
  tier text not null,
  rol text not null,
  dia date not null,
  muestras integer default 0 not null,
  minutos numeric default 0 not null,
  cs bigint default 0 not null,
  oro bigint default 0 not null,
  vision bigint default 0 not null,
  kp numeric default 0 not null
);

create table public.elo_referencias_partidas (
  match_id text not null,
  dia date not null
);

create table public.live_games (
  game_id bigint not null,
  queue_type text,
  started_at timestamp with time zone,
  bans jsonb,
  participants jsonb,
  updated_at timestamp with time zone default now() not null
);

create table public.match_participants (
  id bigint generated always as identity not null,
  match_id text not null,
  player_id uuid not null,
  champion text not null,
  team text not null,
  win boolean not null,
  kills integer,
  deaths integer,
  assists integer,
  cs integer,
  gold integer,
  damage_to_champions integer,
  damage_taken integer,
  vision_score integer,
  role text,
  lp_change integer,
  keystone_perk integer,
  secondary_style integer,
  summoner_spells integer[],
  extra_stats jsonb,
  ai_advice text
);

create table public.matches (
  match_id text not null,
  queue_id integer not null,
  queue_type text,
  game_mode text,
  patch text,
  duration_seconds integer not null,
  ended_at timestamp with time zone not null,
  teams jsonb,
  created_at timestamp with time zone default now() not null
);

create table public.meta_campeon (
  champion_id integer not null,
  posicion text not null,
  elo text not null,
  parche text,
  datos jsonb not null,
  actualizado timestamp with time zone default now() not null
);

create table public.meta_estado (
  id smallint default 1 not null,
  parche text,
  actualizado timestamp with time zone,
  error text
);

create table public.meta_tier (
  posicion text not null,
  champion_id integer not null,
  campeon text not null,
  tier smallint,
  rank smallint,
  rank_prev smallint,
  rank_prev_patch smallint,
  partidas integer,
  victorias integer,
  pick_rate numeric,
  ban_rate numeric,
  role_rate numeric,
  kda numeric,
  is_rip boolean default false not null,
  actualizado timestamp with time zone default now() not null
);

create table public.player_masteries (
  player_id uuid not null,
  rank smallint not null,
  champion text not null,
  level integer not null,
  points integer not null,
  updated_at timestamp with time zone default now() not null
);

create table public.players (
  id uuid default gen_random_uuid() not null,
  riot_game_name text not null,
  riot_tag_line text not null,
  puuid text,
  icon_id integer,
  user_id uuid,
  created_at timestamp with time zone default now() not null,
  record_lp_score integer,
  record_lp_label text,
  primary_role text,
  top_roles jsonb,
  top_recent_champions jsonb,
  favorite_champion text,
  favorite_skin integer default 0,
  plataforma text default 'la1' not null
);

create table public.rank_snapshots (
  id bigint generated always as identity not null,
  player_id uuid not null,
  queue_type text not null,
  tier text,
  division text,
  lp integer default 0 not null,
  wins integer default 0 not null,
  losses integer default 0 not null,
  elo_score integer,
  recorded_at timestamp with time zone default now() not null
);

-- Lista de cuentas de Discord que pueden iniciar sesión (la lee el hook de abajo).
create table public.discord_autorizados (
  discord_id text primary key check (discord_id ~ '^[0-9]{15,22}$'),
  nombre text,
  created_at timestamp with time zone default now() not null
);

-- ─────────────────────── Restricciones ───────────────────────

alter table public.admins                   add primary key (user_id);
alter table public.carga_partidas           add primary key (game_id);
alter table public.carga_rangos             add primary key (puuid);
alter table public.coach_uso                add primary key (user_id, dia);
alter table public.ddragon_cache            add primary key (id);
alter table public.elo_referencias          add primary key (tier, rol, dia);
alter table public.elo_referencias_partidas add primary key (match_id);
alter table public.live_games               add primary key (game_id);
alter table public.match_participants       add primary key (id);
alter table public.matches                  add primary key (match_id);
alter table public.meta_campeon             add primary key (champion_id, posicion, elo);
alter table public.meta_estado              add primary key (id);
alter table public.meta_tier                add primary key (posicion, champion_id);
alter table public.player_masteries         add primary key (player_id, rank);
alter table public.players                  add primary key (id);
alter table public.rank_snapshots           add primary key (id);

alter table public.match_participants add constraint match_participants_match_id_player_id_key unique (match_id, player_id);
-- Una persona (user_id) puede tener varias cuentas; el Riot ID es único por servidor.
alter table public.players add constraint players_puuid_key unique (puuid);
alter table public.players add constraint players_riot_id_plataforma_key unique (riot_game_name, riot_tag_line, plataforma);
alter table public.players add constraint players_plataforma_check
  check (plataforma in ('la1','la2','na1','br1','euw1','eun1','tr1','ru','kr','jp1','oc1','ph2','sg2','th2','tw2','vn2','me1'));

alter table public.admins             add constraint admins_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.coach_uso          add constraint coach_uso_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.match_participants add constraint match_participants_player_id_fkey foreign key (player_id) references public.players(id) on delete cascade;
alter table public.match_participants add constraint match_participants_match_id_fkey foreign key (match_id) references public.matches(match_id) on delete cascade;
alter table public.player_masteries   add constraint player_masteries_player_id_fkey foreign key (player_id) references public.players(id) on delete cascade;
alter table public.players            add constraint players_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;
alter table public.rank_snapshots     add constraint rank_snapshots_player_id_fkey foreign key (player_id) references public.players(id) on delete cascade;

alter table public.ddragon_cache    add constraint ddragon_cache_es_singleton check (id);
alter table public.meta_estado      add constraint meta_estado_id_check check (id = 1);
alter table public.player_masteries add constraint player_masteries_rank_check check (rank >= 1 and rank <= 3);

create index match_participants_player_idx on public.match_participants using btree (player_id, match_id);
create index matches_queue_ended_idx       on public.matches using btree (queue_id, ended_at desc);
create index rank_snapshots_player_queue_idx on public.rank_snapshots using btree (player_id, queue_type, recorded_at desc);
create index players_user_id_idx           on public.players using btree (user_id);

-- ───────────────────────── Vistas ─────────────────────────

create view public.rank_latest with (security_invoker = true) as
  select distinct on (player_id, queue_type)
         id, player_id, queue_type, tier, division, lp, wins, losses, elo_score, recorded_at
    from public.rank_snapshots
   order by player_id, queue_type, recorded_at desc;

create view public.elo_referencias_promedio with (security_invoker = true) as
  select tier, rol,
         sum(muestras)::integer as muestras,
         round(sum(cs)     / nullif(sum(minutos), 0), 2) as cs_min,
         round(sum(oro)    / nullif(sum(minutos), 0), 0) as oro_min,
         round(sum(vision) / nullif(sum(minutos), 0), 3) as vision_min,
         round(sum(kp)     / nullif(sum(muestras), 0)::numeric, 3) as kp
    from public.elo_referencias
   where dia > current_date - 14
   group by tier, rol;

-- ──────────────────────── Funciones ────────────────────────

create function public.ddragon_champions_slim(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_object_agg(k, jsonb_build_object('key', v->'key', 'id', v->'id', 'name', v->'name')),
    '{}'::jsonb)
  from jsonb_each(coalesce(p, '{}'::jsonb)) as e(k, v)
  where jsonb_typeof(v) = 'object';
$$;

create function public.ddragon_cache_slim_trg()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.champions := public.ddragon_champions_slim(new.champions);
  return new;
end;
$$;

create trigger ddragon_cache_slim before insert or update of champions on public.ddragon_cache
  for each row execute function public.ddragon_cache_slim_trg();

create function public.coach_registrar_uso(p_user uuid, p_consejo boolean, p_entrada integer, p_salida integer, p_usd numeric)
returns void language sql security definer set search_path = 'public' as $$
  insert into coach_uso (user_id, dia, llamadas, consejos, tokens_entrada, tokens_salida, usd)
  values (p_user, (now() at time zone 'utc')::date, 1, case when p_consejo then 1 else 0 end,
          greatest(p_entrada, 0), greatest(p_salida, 0), greatest(p_usd, 0))
  on conflict (user_id, dia) do update set
    llamadas       = coach_uso.llamadas + 1,
    consejos       = coach_uso.consejos + excluded.consejos,
    tokens_entrada = coach_uso.tokens_entrada + excluded.tokens_entrada,
    tokens_salida  = coach_uso.tokens_salida + excluded.tokens_salida,
    usd            = coach_uso.usd + excluded.usd;
$$;

create function public.registrar_partida_referencia(p_match_id text, p_dia date, p_filas jsonb)
returns boolean language plpgsql security definer set search_path = 'public' as $$
declare
  nuevas integer;
begin
  insert into elo_referencias_partidas (match_id, dia) values (p_match_id, p_dia)
  on conflict (match_id) do nothing;
  get diagnostics nuevas = row_count;
  if nuevas = 0 then return false; end if;

  insert into elo_referencias as r (tier, rol, dia, muestras, minutos, cs, oro, vision, kp)
  select f.tier, f.rol, p_dia, count(*), sum(f.minutos), sum(f.cs), sum(f.oro), sum(f.vision), sum(f.kp)
    from jsonb_to_recordset(p_filas) as f(tier text, rol text, minutos numeric, cs integer, oro integer, vision integer, kp numeric)
   group by f.tier, f.rol
  on conflict (tier, rol, dia) do update set
    muestras = r.muestras + excluded.muestras,
    minutos  = r.minutos  + excluded.minutos,
    cs       = r.cs       + excluded.cs,
    oro      = r.oro      + excluded.oro,
    vision   = r.vision   + excluded.vision,
    kp       = r.kp       + excluded.kp;
  return true;
end;
$$;

create function public.limpiar_cache_carga()
returns void language sql security definer set search_path = 'public' as $$
  delete from carga_partidas where updated_at < now() - interval '1 hour';
  delete from carga_rangos   where updated_at < now() - interval '1 hour';
$$;

create function public.limpiar_referencias_elo()
returns void language sql security definer set search_path = 'public' as $$
  delete from elo_referencias          where dia <= current_date - 14;
  delete from elo_referencias_partidas where dia <= current_date - 14;
$$;

-- Historial de 30 días: se conserva siempre el último rango de cada cuenta y cola.
create function public.cleanup_old_history()
returns void language plpgsql security definer set search_path = 'public' as $$
begin
  delete from rank_snapshots rs
   where rs.recorded_at < now() - interval '30 days'
     and exists (select 1 from rank_snapshots newer
                  where newer.player_id = rs.player_id and newer.queue_type = rs.queue_type
                    and newer.recorded_at > rs.recorded_at);
  delete from matches    where ended_at   < now() - interval '30 days';
  delete from live_games where updated_at < now() - interval '1 day';
end;
$$;

-- Hay actividad si alguien del grupo está o estuvo en partida en los últimos 30 minutos.
create function public.hay_partidas_recientes()
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.live_games where updated_at > now() - interval '30 minutes');
$$;

create function public.llamar_edge_function(nombre text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://fglgafhqugsmdijwsbur.supabase.co/functions/v1/' || nombre,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET')
    ),
    body := '{}'::jsonb
  );
end;
$$;

-- Tarea única que corre cada minuto y reparte el trabajo.
create function public.tareas_programadas()
returns void language plpgsql security definer set search_path = '' as $$
declare
  minuto int := extract(minute from now())::int;
  activo boolean := public.hay_partidas_recientes();
begin
  -- Cada minuto: quién está en partida.
  begin perform public.llamar_edge_function('sync-live-status');
  exception when others then raise warning 'tareas_programadas: sync-live-status: %', sqlerrm; end;

  -- Rango y LP: cada minuto con actividad; si no, cada 15 min.
  if activo or minuto % 15 = 0 then
    begin perform public.llamar_edge_function('sync-riot-data');
    exception when others then raise warning 'tareas_programadas: sync-riot-data: %', sqlerrm; end;
  end if;

  -- Historial de partidas: cada 3 min con actividad; si no, cada 15.
  if minuto % 3 = 0 and (activo or minuto % 15 = 0) then
    begin perform public.llamar_edge_function('sync-matches');
    exception when others then raise warning 'tareas_programadas: sync-matches: %', sqlerrm; end;
  end if;

  -- Referencias por elo: cada 10 min.
  if minuto % 10 = 0 then
    begin perform public.llamar_edge_function('referencias-elo');
    exception when others then raise warning 'tareas_programadas: referencias-elo: %', sqlerrm; end;
  end if;
end;
$$;

-- Auth Hook «Before User Created»: solo se crean cuentas de Discord autorizadas.
create function public.hook_antes_de_crear_usuario(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u jsonb := event->'user';
  ids text[];
begin
  ids := array_remove(array[
    u->'user_metadata'->>'provider_id',
    u->'user_metadata'->>'sub'
  ] || coalesce((
    select array_agg(coalesce(i->>'provider_id', i->'identity_data'->>'sub'))
      from jsonb_array_elements(coalesce(u->'identities', '[]'::jsonb)) as i
     where i->>'provider' = 'discord'
  ), '{}'), null);

  if coalesce(u->'app_metadata'->>'provider', '') = 'discord'
     and exists (select 1 from public.discord_autorizados a where a.discord_id = any (ids)) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Esta cuenta de Discord no está autorizada en SharkTracker. Pídele acceso a la administradora.'
  ));
end;
$$;

-- ─────────────────── Seguridad (RLS y permisos) ───────────────────

alter table public.admins                   enable row level security;
alter table public.carga_partidas           enable row level security;
alter table public.carga_rangos             enable row level security;
alter table public.coach_uso                enable row level security;
alter table public.ddragon_cache            enable row level security;
alter table public.discord_autorizados      enable row level security;
alter table public.elo_referencias          enable row level security;
alter table public.elo_referencias_partidas enable row level security;
alter table public.live_games               enable row level security;
alter table public.match_participants       enable row level security;
alter table public.matches                  enable row level security;
alter table public.meta_campeon             enable row level security;
alter table public.meta_estado              enable row level security;
alter table public.meta_tier                enable row level security;
alter table public.player_masteries         enable row level security;
alter table public.players                  enable row level security;
alter table public.rank_snapshots           enable row level security;

-- Solo lectura y solo con sesión: únicamente entran cuentas autorizadas.
create policy "lectura con sesion" on public.players            for select to authenticated using (true);
create policy "lectura con sesion" on public.rank_snapshots     for select to authenticated using (true);
create policy "lectura con sesion" on public.matches            for select to authenticated using (true);
create policy "lectura con sesion" on public.match_participants for select to authenticated using (true);
create policy "lectura con sesion" on public.player_masteries   for select to authenticated using (true);
create policy "lectura con sesion" on public.live_games         for select to authenticated using (true);
create policy "lectura con sesion" on public.elo_referencias    for select to authenticated using (true);
create policy "lectura con sesion" on public.meta_campeon       for select to authenticated using (true);
create policy "lectura con sesion" on public.meta_estado        for select to authenticated using (true);
create policy "lectura con sesion" on public.meta_tier          for select to authenticated using (true);
create policy "ver si soy admin"   on public.admins             for select to authenticated using ((select auth.uid()) = user_id);
create policy "cada quien ve su uso" on public.coach_uso        for select to authenticated using ((select auth.uid()) = user_id);

revoke all on all tables in schema public from anon, authenticated;
grant select on public.players, public.rank_snapshots, public.matches, public.match_participants,
  public.player_masteries, public.live_games, public.elo_referencias, public.meta_campeon,
  public.meta_estado, public.meta_tier, public.admins, public.coach_uso,
  public.rank_latest, public.elo_referencias_promedio to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.coach_registrar_uso(uuid, boolean, integer, integer, numeric) to service_role;
grant execute on function public.registrar_partida_referencia(text, date, jsonb) to service_role;
grant execute on function public.limpiar_cache_carga() to service_role;
grant execute on function public.limpiar_referencias_elo() to service_role;
grant execute on function public.cleanup_old_history() to service_role;
grant execute on function public.hook_antes_de_crear_usuario(jsonb) to supabase_auth_admin;
