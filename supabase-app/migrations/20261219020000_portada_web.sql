-- Portada de la web (decisión de Kyo, 18/12/2026): vuelven las secciones del ranking
-- (insignias de las últimas 10 y de la semana, primera victoria del día, partida del mes,
-- Rey de la Temporada, historial de logros, estado en partida y rivalidades).
-- Tablas, funciones de cálculo y lectura pública copiadas del proyecto viejo, sin la parte de
-- tienda, misiones, retos ni Discord (no dependían de ellas).

-- ── Tablas ──
create table public.live_status (
  player_id uuid not null,
  in_game boolean default false not null,
  game_id bigint,
  champion text,
  team text,
  runes jsonb,
  summoner_spells integer[],
  updated_at timestamp with time zone default now() not null
);
create table public.events (
  id bigint generated always as identity not null,
  type text not null,
  category text,
  icon text,
  player_id uuid,
  previous_player_id uuid,
  detail text,
  occurred_at timestamp with time zone default now() not null
);
create table public.weekly_badges (
  category text not null,
  player_id uuid,
  value numeric,
  detail text,
  updated_at timestamp with time zone default now() not null,
  player_ids uuid[] default '{}'::uuid[] not null,
  champion text
);
create table public.daily_first_win_state (
  singleton boolean default true not null,
  day_start timestamp with time zone,
  player_id uuid,
  won_at timestamp with time zone,
  champion text,
  kills integer,
  deaths integer,
  assists integer,
  summoner_spells integer[],
  team text,
  duration_seconds integer
);
create table public.best_matches (
  player_id uuid not null,
  period text not null,
  match_id text not null,
  score numeric not null,
  champion text,
  role text,
  win boolean,
  kills integer,
  deaths integer,
  assists integer,
  cs integer,
  damage integer,
  vision integer,
  kp numeric,
  lp_change integer,
  duration_seconds integer,
  ended_at timestamp with time zone not null,
  updated_at timestamp with time zone default now() not null
);
create table public.season_king_state (
  singleton boolean default true not null,
  current_top1 uuid,
  last_checked_at timestamp with time zone default now() not null
);
create table public.season_king_progress (
  player_id uuid not null,
  dias_en_top1 numeric default 0 not null
);
create table public.ranking_positions (
  player_id uuid not null,
  "position" integer not null,
  updated_at timestamp with time zone default now() not null
);

-- ── Restricciones e índices ──
alter table public.season_king_progress add constraint season_king_progress_pkey PRIMARY KEY (player_id);
alter table public.events add constraint events_pkey PRIMARY KEY (id);
alter table public.best_matches add constraint best_matches_pkey PRIMARY KEY (player_id, period);
alter table public.season_king_state add constraint season_king_state_pkey PRIMARY KEY (singleton);
alter table public.live_status add constraint live_status_pkey PRIMARY KEY (player_id);
alter table public.ranking_positions add constraint ranking_positions_pkey PRIMARY KEY (player_id);
alter table public.weekly_badges add constraint weekly_badges_pkey PRIMARY KEY (category);
alter table public.daily_first_win_state add constraint daily_first_win_state_pkey PRIMARY KEY (singleton);
alter table public.weekly_badges add constraint weekly_badges_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id);
alter table public.live_status add constraint live_status_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.live_games(game_id) ON DELETE SET NULL;
alter table public.live_status add constraint live_status_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE;
alter table public.events add constraint events_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id);
alter table public.events add constraint events_previous_player_id_fkey FOREIGN KEY (previous_player_id) REFERENCES public.players(id);
alter table public.season_king_progress add constraint season_king_progress_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE;
alter table public.season_king_state add constraint season_king_state_current_top1_fkey FOREIGN KEY (current_top1) REFERENCES public.players(id);
alter table public.ranking_positions add constraint ranking_positions_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE;
alter table public.daily_first_win_state add constraint daily_first_win_state_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id);
alter table public.best_matches add constraint best_matches_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE;
alter table public.daily_first_win_state add constraint daily_first_win_singleton CHECK (singleton);
alter table public.season_king_state add constraint season_king_state_es_singleton CHECK (singleton);
CREATE INDEX best_matches_period_idx ON public.best_matches USING btree (period, score DESC);
CREATE INDEX events_occurred_at_idx ON public.events USING btree (occurred_at DESC);

-- ── Funciones de cálculo (iguales a las del proyecto viejo) ──
create or replace function public.match_score(p_role text, p_win boolean, p_k integer, p_d integer, p_a integer, p_cs integer, p_dmg integer, p_vision integer, p_dur integer, p_kp numeric, p_pentas integer)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare
  r text := case upper(coalesce(p_role, ''))
              when 'TOP' then 'TOP' when 'JUNGLE' then 'JUNGLE' when 'MIDDLE' then 'MID' when 'MID' then 'MID'
              when 'BOTTOM' then 'ADC' when 'ADC' then 'ADC' when 'UTILITY' then 'SUPPORT' when 'SUPPORT' then 'SUPPORT'
              else '' end;
  b_dpm numeric := case r when 'TOP' then 650 when 'JUNGLE' then 500 when 'MID' then 700 when 'ADC' then 750 when 'SUPPORT' then 300 else 600 end;
  b_cs  numeric := case r when 'TOP' then 7.0 when 'JUNGLE' then 5.8 when 'MID' then 7.5 when 'ADC' then 8.0 when 'SUPPORT' then 1.2 else 6.5 end;
  b_vis numeric := case r when 'TOP' then 0.7 when 'JUNGLE' then 1.0 when 'MID' then 0.8 when 'ADC' then 0.7 when 'SUPPORT' then 2.0 else 0.9 end;
  w_cs  numeric := case when r = 'SUPPORT' then 5 else 10 end;
  w_vis numeric := case when r = 'SUPPORT' then 15 else 10 end;
  mins  numeric := greatest(coalesce(p_dur, 0), 60) / 60.0;
  kda_n numeric := least((coalesce(p_k, 0) + coalesce(p_a, 0))::numeric / greatest(coalesce(p_d, 0), 1) / 8.0, 1);
  dpm_n numeric := least(coalesce(p_dmg, 0) / mins / (b_dpm * 1.5), 1);
  cs_n  numeric := least(coalesce(p_cs, 0) / mins / (b_cs * 1.25), 1);
  vis_n numeric := least(coalesce(p_vision, 0) / mins / (b_vis * 1.5), 1);
  kp_n  numeric := case when p_kp is null then null else least(p_kp / 0.8, 1) end;
  pts   numeric; tot numeric;
begin
  pts := 25 * kda_n + 20 * dpm_n + w_cs * cs_n + w_vis * vis_n + 15 * (case when p_win then 1 else 0 end);
  tot := 25 + 20 + w_cs + w_vis + 15;
  if kp_n is not null then pts := pts + 20 * kp_n; tot := tot + 20; end if;
  pts := pts * 100 / tot
       + 5 * coalesce(p_pentas, 0)
       + case when p_win and coalesce(p_d, 0) = 0 then 3 else 0 end;
  return round(least(pts, 100), 1);
end;
$function$;
create or replace function public.consider_best_match(p match_participants)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m matches;
  v_score numeric;
  v_kp numeric;
  v_period text;
begin
  select * into m from matches where match_id = p.match_id;
  if not found or m.queue_id <> 420 or coalesce(m.duration_seconds, 0) < 900 then return; end if;   -- solo SoloQ de 15+ min
  v_kp := nullif(p.extra_stats->>'kp', '')::numeric;
  v_score := match_score(p.role, p.win, p.kills, p.deaths, p.assists, p.cs, p.damage_to_champions,
                         p.vision_score, m.duration_seconds, v_kp, coalesce((p.extra_stats->>'pentakills')::int, 0));
  v_period := to_char(m.ended_at at time zone 'Europe/Madrid', 'YYYY-MM');
  insert into best_matches as b (player_id, period, match_id, score, champion, role, win, kills, deaths, assists,
                                 cs, damage, vision, kp, lp_change, duration_seconds, ended_at, updated_at)
  values (p.player_id, v_period, p.match_id, v_score, p.champion, p.role, p.win, p.kills, p.deaths, p.assists,
          p.cs, p.damage_to_champions, p.vision_score, v_kp, p.lp_change, m.duration_seconds, m.ended_at, now())
  on conflict (player_id, period) do update set
    match_id = excluded.match_id, score = excluded.score, champion = excluded.champion, role = excluded.role,
    win = excluded.win, kills = excluded.kills, deaths = excluded.deaths, assists = excluded.assists,
    cs = excluded.cs, damage = excluded.damage, vision = excluded.vision, kp = excluded.kp,
    lp_change = excluded.lp_change, duration_seconds = excluded.duration_seconds, ended_at = excluded.ended_at,
    updated_at = now()
  where excluded.score > b.score or excluded.match_id = b.match_id;
end;
$function$;
create or replace function public.track_best_match()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform consider_best_match(new);
  return new;
end;
$function$;
create or replace function public.compute_recent_badges()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_prev_players uuid[];
  v_madrid_now timestamp;
  v_day_start timestamptz;
begin
  drop table if exists _recent_stats;
  create temporary table _recent_stats as
  select player_id, kills, vision_score
  from (
    select mp.player_id, mp.kills, mp.vision_score,
      row_number() over (partition by mp.player_id order by m.ended_at desc) as rn
    from match_participants mp
    join matches m on m.match_id = mp.match_id
    where m.queue_id = 420
  ) ranked
  where rn <= 10;

  drop table if exists _recent_badge_results;
  create temporary table _recent_badge_results (
    category text primary key, player_ids uuid[], valor numeric, detail text
  );

  -- Top Asesino — total de kills en sus últimas 10 (empate inclusivo)
  insert into _recent_badge_results
  select 'top_asesino', array_agg(player_id order by player_id), valor,
    valor || ' kills en sus últimas 10 partidas'
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, sum(kills) as valor from _recent_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- Top Observador — mejor promedio de visión en sus últimas 10
  insert into _recent_badge_results
  select 'top_observador', array_agg(player_id order by player_id), valor,
    valor || ' de visión en promedio'
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, round(avg(vision_score), 1) as valor from _recent_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- Sin Rendirse — partidas de SoloQ jugadas HOY (día = 6AM España)
  v_madrid_now := now() at time zone 'Europe/Madrid';
  if extract(hour from v_madrid_now) >= 6 then
    v_day_start := (date_trunc('day', v_madrid_now) + interval '6 hours') at time zone 'Europe/Madrid';
  else
    v_day_start := (date_trunc('day', v_madrid_now) - interval '1 day' + interval '6 hours') at time zone 'Europe/Madrid';
  end if;

  insert into _recent_badge_results
  select 'sin_rendirse', array_agg(player_id order by player_id), valor,
    valor || ' partida' || (case when valor <> 1 then 's' else '' end) || ' hoy'
  from (
    select player_id, valor, max(valor) over () as mx
    from (
      select mp.player_id, count(*) as valor
      from match_participants mp
      join matches m on m.match_id = mp.match_id
      where m.queue_id = 420 and m.ended_at >= v_day_start
      group by mp.player_id
    ) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- "Sin Rendirse" es día-dependiente (issue 1 de KNOWN_ISSUES.md): si
  -- hoy todavía nadie jugó, se borra si lo guardado es de antes del
  -- corte de hoy, para no mostrar el dato de ayer como si fuera de hoy.
  if not exists (select 1 from _recent_badge_results where category = 'sin_rendirse') then
    delete from weekly_badges
    where category = 'sin_rendirse' and updated_at < v_day_start;
  end if;

  for r in select * from _recent_badge_results loop
    select player_ids into v_prev_players from weekly_badges where category = r.category;
    if v_prev_players is distinct from r.player_ids then
      insert into events (type, category, player_id, previous_player_id, detail)
      values ('badge_reciente', r.category, r.player_ids[1],
              case when v_prev_players is not null and array_length(v_prev_players, 1) > 0
                   then v_prev_players[1] else null end, r.detail);
    end if;
    insert into weekly_badges (category, player_id, player_ids, value, detail, updated_at)
    values (r.category, r.player_ids[1], r.player_ids, r.valor, r.detail, now())
    on conflict (category) do update
      set player_id = excluded.player_id, player_ids = excluded.player_ids,
          value = excluded.value, detail = excluded.detail, updated_at = now();
  end loop;

  -- Primera Victoria del Día — mismo reset de siempre si cambió el día
  -- y todavía nadie ganó en la ventana nueva.
  update daily_first_win_state
  set day_start = null, player_id = null, won_at = null,
      champion = null, kills = null, deaths = null, assists = null,
      summoner_spells = null, team = null, duration_seconds = null
  where singleton = true
    and day_start is not null
    and day_start <> v_day_start;
end;
$function$;
create or replace function public.compute_weekly_badges()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_prev_players uuid[];
begin
  drop table if exists _weekly_stats;
  create temporary table _weekly_stats as
  select
    mp.player_id, mp.champion, mp.win, mp.kills, mp.deaths, mp.assists, mp.cs,
    m.duration_seconds,
    coalesce((mp.extra_stats->>'primera_sangre')::boolean, false) as primera_sangre,
    coalesce((mp.extra_stats->>'pentakills')::int, 0) as pentakills,
    coalesce((mp.extra_stats->>'objetivos_robados')::int, 0) as objetivos_robados,
    coalesce((mp.extra_stats->>'estructuras_destruidas')::int, 0) as estructuras_destruidas,
    coalesce((mp.extra_stats->>'tiempo_cc')::numeric, 0) as tiempo_cc,
    coalesce((mp.extra_stats->>'damage_taken_pct')::numeric, 0) as damage_taken_pct,
    coalesce(mp.extra_stats->'duo_con', '[]'::jsonb) as duo_con
  from match_participants mp
  join matches m on m.match_id = mp.match_id
  where m.queue_id = 420 and m.ended_at >= now() - interval '7 days';

  drop table if exists _badge_results;
  create temporary table _badge_results (
    category text primary key, player_ids uuid[], valor numeric, detail text, champion text
  );

  -- OTP del Torneo — mismo campeón más veces repetido esta semana (el
  -- viejo NUNCA mostró empate acá, se mantiene un solo ganador). Se
  -- guarda el campeón aparte (issue 5 de KNOWN_ISSUES2.md) para que el
  -- frontend pueda mostrar su ícono, no solo el nombre en texto.
  insert into _badge_results
  select 'otp_del_torneo', array[player_id], veces, veces || ' partidas con ' || champion, champion
  from (
    select distinct on (player_id) player_id, champion, count(*) as veces
    from _weekly_stats group by player_id, champion
    order by player_id, count(*) desc
  ) x
  where veces > 0 order by veces desc limit 1;

  -- Maestro del Champion Pool — más campeones DISTINTOS ganados esta semana
  insert into _badge_results
  select 'champion_pool', array_agg(player_id order by player_id), valor,
    valor || ' campeones distintos ganados', null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, count(distinct champion) filter (where win) as valor
          from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- El Escalador — subida de elo_score en SoloQ en 7 días
  insert into _badge_results
  select 'escalador', array_agg(player_id order by player_id), delta, 'Mejor jugador de la semana', null
  from (
    select player_id, delta, max(delta) over () as mx
    from (
      select l.player_id, (l.elo_now - b.elo_before) as delta
      from (
        select distinct on (player_id) player_id, elo_score as elo_now
        from rank_snapshots where queue_type = 'RANKED_SOLO_5x5'
        order by player_id, recorded_at desc
      ) l
      join (
        select distinct on (player_id) player_id, elo_score as elo_before
        from rank_snapshots
        where queue_type = 'RANKED_SOLO_5x5' and recorded_at <= now() - interval '7 days'
        order by player_id, recorded_at desc
      ) b on b.player_id = l.player_id
    ) d
    where delta > 0
  ) y
  where delta = mx
  group by delta;

  -- Horas en la Grieta — minutos totales jugados esta semana (sin empate en el viejo)
  insert into _badge_results
  select 'horas_en_la_grieta', array[player_id], valor,
    valor || ' minutos jugados esta semana', null
  from (select player_id, round(sum(duration_seconds) / 60.0, 1) as valor
        from _weekly_stats group by player_id) x
  where valor > 0 order by valor desc limit 1;

  -- Agresivo
  insert into _badge_results
  select 'agresivo', array_agg(player_id order by player_id), valor,
    valor || ' primera' || (case when valor <> 1 then 's' else '' end) || ' sangre', null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, count(*) filter (where primera_sangre) as valor
          from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- KDA Player
  insert into _badge_results
  select 'kda_player', array_agg(player_id order by player_id), score,
    case when bool_or(perfecto) then 'KDA Perfecto' else score || ' KDA' end, null
  from (
    select player_id, score, perfecto, max(score) over () as mx
    from (
      select player_id, (sum(deaths) = 0) as perfecto,
        case when sum(deaths) = 0 then 999
             else round((sum(kills) + sum(assists))::numeric / sum(deaths), 2) end as score
      from _weekly_stats group by player_id
    ) x
  ) y
  where score = mx
  group by score;

  -- Pentakills
  insert into _badge_results
  select 'pentakills', array_agg(player_id order by player_id), valor,
    valor || ' pentakill' || (case when valor <> 1 then 's' else '' end), null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, sum(pentakills) as valor from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- Dúo Dinámico (sin empate en el viejo)
  insert into _badge_results
  select 'duo_dinamico', array[player_id], veces,
    'con ' || partner || ' (' || veces || ' partida' || (case when veces <> 1 then 's' else '' end) || ' juntos)', null
  from (
    select distinct on (player_id) player_id, partner, veces
    from (
      select player_id, partner, count(*) as veces
      from (select player_id, jsonb_array_elements_text(duo_con) as partner from _weekly_stats) p
      group by player_id, partner
    ) c order by player_id, veces desc
  ) best
  order by veces desc limit 1;

  -- El Farmeador — mejor CS/min de UNA partida en los últimos 7 días (sin
  -- empate en el viejo). El campeón ya está en esa misma fila (es la
  -- partida puntual con mejor CS/min), se guarda aparte para el ícono.
  insert into _badge_results
  select 'farmeador', array[player_id], cs_min, cs_min || ' CS/min con ' || champion, champion
  from (
    select player_id, champion, round(cs / greatest(duration_seconds / 60.0, 1), 1) as cs_min
    from _weekly_stats
  ) x where cs_min > 0 order by cs_min desc limit 1;

  -- El Defensor (sin empate en el viejo). El valor sigue siendo el
  -- PROMEDIO de la semana (no se toca esa lógica), pero para el ícono
  -- (issue 5) se toma el campeón de su partida individual con mayor
  -- daño absorbido — es una aproximación razonable, no necesariamente
  -- "el" campeón responsable del promedio exacto.
  insert into _badge_results
  select 'defensor', array[player_id], pct, pct || '% del daño de su equipo, en promedio esta semana',
    (select ws.champion from _weekly_stats ws
     where ws.player_id = x.player_id and ws.damage_taken_pct > 0
     order by ws.damage_taken_pct desc limit 1)
  from (
    select player_id, round(avg(damage_taken_pct), 1) as pct
    from _weekly_stats where damage_taken_pct > 0 group by player_id
  ) x where pct > 0 order by pct desc limit 1;

  -- El Ladrón
  insert into _badge_results
  select 'ladron', array_agg(player_id order by player_id), valor,
    valor || ' objetivo' || (case when valor <> 1 then 's' else '' end) || ' robado' || (case when valor <> 1 then 's' else '' end), null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, sum(objetivos_robados) as valor from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- El Destructor
  insert into _badge_results
  select 'destructor', array_agg(player_id order by player_id), valor,
    valor || ' estructura' || (case when valor <> 1 then 's' else '' end) || ' destruida' || (case when valor <> 1 then 's' else '' end), null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, sum(estructuras_destruidas) as valor from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- Stop
  insert into _badge_results
  select 'stop', array_agg(player_id order by player_id), valor, round(valor) || 's de CC aplicado', null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, sum(tiempo_cc) as valor from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  -- El Tortuga — MENOS partidas jugadas esta semana (empate inclusivo en el mínimo)
  insert into _badge_results
  select 'tortuga', array_agg(player_id order by player_id), valor,
    valor || ' partida' || (case when valor <> 1 then 's' else '' end) || ' esta semana', null
  from (
    select player_id, valor, min(valor) over () as mn
    from (select player_id, count(*) as valor from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mn
  group by valor;

  -- El Asistente
  insert into _badge_results
  select 'asistente', array_agg(player_id order by player_id), valor, valor || ' asistencias esta semana', null
  from (
    select player_id, valor, max(valor) over () as mx
    from (select player_id, sum(assists) as valor from _weekly_stats group by player_id) x
    where valor > 0
  ) y
  where valor = mx
  group by valor;

  for r in select * from _badge_results loop
    select player_ids into v_prev_players from weekly_badges where category = r.category;
    if v_prev_players is distinct from r.player_ids then
      insert into events (type, category, player_id, previous_player_id, detail)
      values ('badge_semanal', r.category, r.player_ids[1],
              case when v_prev_players is not null and array_length(v_prev_players, 1) > 0
                   then v_prev_players[1] else null end, r.detail);
    end if;
    insert into weekly_badges (category, player_id, player_ids, value, detail, champion, updated_at)
    values (r.category, r.player_ids[1], r.player_ids, r.valor, r.detail, r.champion, now())
    on conflict (category) do update
      set player_id = excluded.player_id, player_ids = excluded.player_ids,
          value = excluded.value, detail = excluded.detail, champion = excluded.champion, updated_at = now();
  end loop;
end;
$function$;
create or replace function public.compute_season_king()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current_top1 uuid;
  v_prev_top1 uuid;
  v_last_checked timestamptz;
  v_elapsed_days numeric;
  v_king_player uuid;
  v_king_days numeric;
  v_prev_king uuid;
begin
  select player_id into v_current_top1
  from (
    select distinct on (player_id) player_id, elo_score
    from rank_snapshots where queue_type = 'RANKED_SOLO_5x5'
    order by player_id, recorded_at desc
  ) latest
  order by elo_score desc limit 1;

  select current_top1, last_checked_at into v_prev_top1, v_last_checked
  from season_king_state limit 1;

  -- El tiempo transcurrido desde la última corrida se le atribuye a
  -- quien tenía el #1 ANTES de este chequeo, no al nuevo.
  if v_prev_top1 is not null then
    v_elapsed_days := greatest(extract(epoch from (now() - v_last_checked)) / 86400.0, 0);
    insert into season_king_progress (player_id, dias_en_top1)
    values (v_prev_top1, v_elapsed_days)
    on conflict (player_id) do update
      set dias_en_top1 = season_king_progress.dias_en_top1 + v_elapsed_days;
  end if;

  update season_king_state set current_top1 = v_current_top1, last_checked_at = now();

  select player_id, dias_en_top1 into v_king_player, v_king_days
  from season_king_progress order by dias_en_top1 desc limit 1;

  if v_king_player is not null then
    select player_id into v_prev_king from weekly_badges where category = 'rey_temporada';
    if v_prev_king is distinct from v_king_player then
      insert into events (type, category, player_id, previous_player_id, detail)
      values ('rey_temporada', 'rey_temporada', v_king_player, v_prev_king,
              round(v_king_days, 1) || ' días acumulados en el Top 1');
    end if;
    insert into weekly_badges (category, player_id, value, detail, updated_at)
    values ('rey_temporada', v_king_player, v_king_days,
            round(v_king_days, 1) || ' días acumulados en el Top 1', now())
    on conflict (category) do update
      set player_id = excluded.player_id, value = excluded.value,
          detail = excluded.detail, updated_at = now();
  end if;
end;
$function$;

create trigger match_participants_best after insert or update on public.match_participants
  for each row execute function public.track_best_match();

-- Actividad: alguien en partida (live_status) o una partida vista hace poco (live_games).
create or replace function public.hay_partidas_recientes()
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.live_status where in_game or updated_at > now() - interval '30 minutes')
      or exists (select 1 from public.live_games where updated_at > now() - interval '30 minutes');
$$;

-- Historial de 30 días: también los logros.
create or replace function public.cleanup_old_history()
returns void language plpgsql security definer set search_path = 'public' as $$
begin
  delete from rank_snapshots rs
   where rs.recorded_at < now() - interval '30 days'
     and exists (select 1 from rank_snapshots newer
                  where newer.player_id = rs.player_id and newer.queue_type = rs.queue_type
                    and newer.recorded_at > rs.recorded_at);
  delete from matches    where ended_at    < now() - interval '30 days';
  delete from events     where occurred_at < now() - interval '30 days';
  delete from live_games where updated_at  < now() - interval '1 day';
end;
$$;

-- Tarea de cada minuto: vuelven las insignias y el Rey de la Temporada (cada 3 min).
create or replace function public.tareas_programadas()
returns void language plpgsql security definer set search_path = '' as $$
declare
  minuto int := extract(minute from now())::int;
  activo boolean := public.hay_partidas_recientes();
begin
  begin perform public.llamar_edge_function('sync-live-status');
  exception when others then raise warning 'tareas_programadas: sync-live-status: %', sqlerrm; end;

  if activo or minuto % 15 = 0 then
    begin perform public.llamar_edge_function('sync-riot-data');
    exception when others then raise warning 'tareas_programadas: sync-riot-data: %', sqlerrm; end;
  end if;

  if minuto % 3 = 0 then
    if activo or minuto % 15 = 0 then
      begin perform public.llamar_edge_function('sync-matches');
      exception when others then raise warning 'tareas_programadas: sync-matches: %', sqlerrm; end;
    end if;
    begin
      perform public.compute_recent_badges();
      perform public.compute_weekly_badges();
      perform public.compute_season_king();
    exception when others then raise warning 'tareas_programadas: insignias: %', sqlerrm; end;
  end if;

  if minuto % 10 = 0 then
    begin perform public.llamar_edge_function('referencias-elo');
    exception when others then raise warning 'tareas_programadas: referencias-elo: %', sqlerrm; end;
  end if;
end;
$$;

-- ── Seguridad ──
alter table public.live_status           enable row level security;
alter table public.events                enable row level security;
alter table public.weekly_badges         enable row level security;
alter table public.daily_first_win_state enable row level security;
alter table public.best_matches          enable row level security;
alter table public.season_king_state     enable row level security;
alter table public.season_king_progress  enable row level security;
alter table public.ranking_positions     enable row level security;

-- La web (sin login) lee lo que enseña la portada, como antes. La app sigue leyendo con sesión.
-- De players solo las columnas públicas (sin user_id ni puuid).
create policy "lectura web" on public.players            for select to anon using (true);
create policy "lectura web" on public.rank_snapshots     for select to anon using (true);
create policy "lectura web" on public.matches            for select to anon using (true);
create policy "lectura web" on public.match_participants for select to anon using (true);
create policy "lectura web" on public.live_games         for select to anon using (true);
create policy "lectura publica" on public.live_status           for select to anon, authenticated using (true);
create policy "lectura publica" on public.events                for select to anon, authenticated using (true);
create policy "lectura publica" on public.weekly_badges         for select to anon, authenticated using (true);
create policy "lectura publica" on public.daily_first_win_state for select to anon, authenticated using (true);
create policy "lectura publica" on public.best_matches          for select to anon, authenticated using (true);
create policy "lectura publica" on public.season_king_state     for select to anon, authenticated using (true);
create policy "lectura publica" on public.season_king_progress  for select to anon, authenticated using (true);

revoke all on public.live_status, public.events, public.weekly_badges, public.daily_first_win_state,
  public.best_matches, public.season_king_state, public.season_king_progress, public.ranking_positions
  from anon, authenticated;
grant select on public.live_status, public.events, public.weekly_badges, public.daily_first_win_state,
  public.best_matches, public.season_king_state, public.season_king_progress to anon, authenticated;
grant select on public.rank_snapshots, public.matches, public.match_participants, public.live_games, public.rank_latest to anon;
grant select (id, riot_game_name, riot_tag_line, icon_id, plataforma, primary_role, top_roles, top_recent_champions,
  favorite_champion, favorite_skin, record_lp_score, record_lp_label, created_at) on public.players to anon;

revoke execute on function public.compute_recent_badges(), public.compute_weekly_badges(), public.compute_season_king(),
  public.consider_best_match(public.match_participants), public.track_best_match() from public, anon, authenticated;

-- Realtime: la portada se redibuja al instante cuando cambian estas tablas.
alter publication supabase_realtime add table public.players, public.rank_snapshots, public.live_status,
  public.weekly_badges, public.events, public.matches, public.match_participants, public.best_matches,
  public.daily_first_win_state;

-- La función ranking_publico() deja de hacer falta (la portada lee las tablas públicas).
drop function public.ranking_publico();

-- Filas únicas de estado (sync-matches y compute_season_king las actualizan, no las crean).
insert into public.daily_first_win_state (singleton) values (true) on conflict do nothing;
insert into public.season_king_state (singleton) values (true) on conflict do nothing;
