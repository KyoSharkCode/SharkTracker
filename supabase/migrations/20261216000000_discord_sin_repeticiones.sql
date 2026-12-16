-- ============================================================
-- Discord: no repetir avisos viejos + fuera el SoloQ Rewind.
--
-- El problema:
--   Cada aviso lleva una clave única (dedupe_key) que vive en
--   discord_outbox, y así nunca se manda dos veces. Pero discord_tick()
--   borra la cola a los 30 días. Los "escáneres" miran todo lo que
--   pasó desde que se activaron los avisos (24/09/2026), así que
--   cuando se borraba la fila de un aviso, en el minuto siguiente
--   se volvía a encolar y se mandaba otra vez. Pasó con:
--     - resultados de los Pickems de Worlds (Play-In de octubre,
--       reenviados el 14–16/12; eliminatorias, reenviadas el 9/12);
--     - el reto "SoloQReto" (terminó el 26/10, reenviado el 25/11);
--     - y se repetiría cada 30 días con canjes y fases suizas.
--
-- La solución (dos defensas):
--   1) discord_sent_keys guarda las claves ya avisadas aunque la
--      cola se limpie. discord_enqueue() no encola una clave que ya
--      esté ahí. Se rellena con lo que hay hoy en la cola, que es todo
--      lo que se reenvió en los últimos 30 días.
--   2) discord_enqueue() descarta los avisos cuyo "timestamp" tenga
--      más de 7 días: nunca se avisa de algo que pasó hace tanto.
--      (Los avisos sin timestamp, como el resumen semanal o la
--      apuesta abierta, ya tienen su propia ventana de tiempo.)
--
-- Además:
--   3) Fuera el SoloQ Rewind: se quita su aviso ("rewind") y se dejan
--      de llenar sus tablas (triggers y funciones). Las tablas
--      rewind_games y rank_daily NO se borran: al final hay un DROP
--      comentado por si se quieren eliminar para siempre.
--
-- Se ejecuta una vez en el SQL Editor de Supabase. Se puede ejecutar
-- más de una vez sin problema.
-- ============================================================

begin;

-- ── 1) Claves ya avisadas (no se borran con la cola) ──
create table if not exists discord_sent_keys (
  dedupe_key text primary key,
  created_at timestamptz not null default now()
);
alter table discord_sent_keys enable row level security;
revoke all on discord_sent_keys from anon, authenticated;
grant select, insert, update, delete on discord_sent_keys to service_role;

insert into discord_sent_keys (dedupe_key, created_at)
select dedupe_key, created_at from discord_outbox
on conflict (dedupe_key) do nothing;


-- ── 2) Encolar: sin claves repetidas ni avisos de hace más de 7 días ──
create or replace function discord_enqueue(p_channel text, p_kind text, p_key text, p_embed jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  e jsonb := jsonb_strip_nulls(p_embed);
  v_ts timestamptz;
begin
  if p_kind <> 'prueba' then
    if not coalesce((select (kinds->>p_kind)::boolean from discord_settings), false) then return; end if;
    if exists (select 1 from discord_sent_keys where dedupe_key = p_key) then return; end if;
    if e ? 'timestamp' then
      begin
        v_ts := (e->>'timestamp')::timestamptz;
      exception when others then v_ts := null;
      end;
      if v_ts is not null and v_ts < now() - interval '7 days' then return; end if;
    end if;
  end if;
  -- Discord rechaza imágenes/cabeceras vacías: fuera las que quedaron sin URL
  if not (e->'image' ? 'url') then e := e - 'image'; end if;
  if not (e->'thumbnail' ? 'url') then e := e - 'thumbnail'; end if;
  if not (e->'author' ? 'name') then e := e - 'author'; end if;
  insert into discord_outbox (channel, kind, dedupe_key, embed)
  values (p_channel, p_kind, p_key, e)
  on conflict (dedupe_key) do nothing;
  if p_kind <> 'prueba' then
    insert into discord_sent_keys (dedupe_key) values (p_key) on conflict (dedupe_key) do nothing;
  end if;
end;
$$;


-- ── 3) Fuera el SoloQ Rewind ──
alter table discord_settings alter column kinds set default
  '{"liga": true, "penta": true, "reto": true, "partida_mes": true, "semana": true, "canje": true, "partida_grupo": true, "partida": false, "pickems": true}'::jsonb;
update discord_settings set kinds = kinds - 'rewind' where singleton;

drop trigger if exists match_participants_rewind on match_participants;
drop trigger if exists rank_snapshots_rewind on rank_snapshots;
drop function if exists rewind_track_game();
drop function if exists rewind_track_rank();
drop function if exists rewind_rank_point(uuid, text, text, integer, integer, timestamptz);


-- ── 4) El minuto de Discord, sin el Rewind ──
create or replace function discord_tick()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform discord_scan();
  if to_regprocedure('public.discord_scan_live()') is not null then perform discord_scan_live(); end if;
  perform discord_scan_pickems();
  perform discord_scan_pickems_swiss();
  perform discord_send();
  delete from discord_outbox where created_at < now() - interval '30 days';
  -- Las claves se guardan un año: con la ventana de 7 días de discord_enqueue
  -- ya no hay nada tan viejo que se pueda volver a encolar.
  delete from discord_sent_keys where created_at < now() - interval '365 days';
end;
$$;

drop function if exists discord_scan_rewind();

revoke execute on function discord_enqueue(text, text, text, jsonb), discord_tick() from public, anon, authenticated;

commit;

-- Comprobación: ya no debería aparecer "rewind" y las claves guardadas
-- deberían ser tantas como filas tiene hoy la cola.
select kinds from discord_settings;
select (select count(*) from discord_sent_keys) as claves, (select count(*) from discord_outbox) as en_cola;

-- Opcional: borrar para siempre los datos del SoloQ Rewind.
-- drop table if exists rewind_games;
-- drop table if exists rank_daily;
