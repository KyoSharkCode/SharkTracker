-- Servidor de cada partida en vivo y de cada pantalla de carga (LAN, EUW…).
-- sync-matches lo usa para formar el match_id (LA1_…, EUW1_…).
alter table public.live_games     add column plataforma text default 'la1' not null;
alter table public.carga_partidas add column plataforma text default 'la1' not null;
