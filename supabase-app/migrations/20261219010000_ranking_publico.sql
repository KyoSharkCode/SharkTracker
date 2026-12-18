-- Ranking público para la web (sharktracker.lol), sin login.
-- Las tablas siguen cerradas (solo se leen con sesión); esta función devuelve solo lo
-- que enseña el ranking: Riot ID, servidor, ícono, campeón favorito (fondo del podio),
-- rol principal, rango de SoloQ y Flex, las últimas 5 de SoloQ y si está en partida.
-- No devuelve PUUID, usuarios ni nada de Discord.
create function public.ranking_publico()
returns table (
  riot_game_name text, riot_tag_line text, plataforma text, icon_id integer,
  favorite_champion text, favorite_skin integer, primary_role text,
  tier text, division text, lp integer, wins integer, losses integer, elo_score integer,
  flex_tier text, flex_division text, flex_lp integer,
  ultimas text[], ultima_partida timestamptz,
  en_partida boolean, campeon_en_partida text, cola_en_partida text,
  sonar timestamptz
)
language sql stable security definer set search_path = '' as $$
  with vivas as (
    select lg.queue_type, x->>'nombre' as nombre, x->>'campeon' as campeon
      from public.live_games lg, jsonb_array_elements(coalesce(lg.participants, '[]'::jsonb)) x
     where lg.updated_at > now() - interval '3 minutes'
  )
  select p.riot_game_name, p.riot_tag_line, p.plataforma, p.icon_id,
         p.favorite_champion, p.favorite_skin, p.primary_role,
         s.tier, s.division, s.lp, s.wins, s.losses, s.elo_score,
         f.tier, f.division, f.lp,
         coalesce((
           select array_agg(case when u.win then 'V' else 'D' end order by u.ended_at desc)
             from (select mp.win, m.ended_at
                     from public.match_participants mp join public.matches m on m.match_id = mp.match_id
                    where mp.player_id = p.id and m.queue_id = 420 and m.duration_seconds >= 300
                    order by m.ended_at desc limit 5) u
         ), '{}'),
         (select max(m.ended_at) from public.match_participants mp join public.matches m on m.match_id = mp.match_id
           where mp.player_id = p.id),
         v.nombre is not null, v.campeon, v.queue_type,
         (select max(d.end_time) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
           where j.jobname = 'tareas-programadas' and d.status = 'succeeded')
    from public.players p
    left join lateral (select * from public.rank_latest r where r.player_id = p.id and r.queue_type = 'RANKED_SOLO_5x5') s on true
    left join lateral (select * from public.rank_latest r where r.player_id = p.id and r.queue_type = 'RANKED_FLEX_SR') f on true
    left join lateral (select * from vivas where lower(vivas.nombre) = lower(p.riot_game_name || '#' || p.riot_tag_line) limit 1) v on true
   where p.puuid is not null;
$$;

revoke execute on function public.ranking_publico() from public;
grant execute on function public.ranking_publico() to anon, authenticated;
