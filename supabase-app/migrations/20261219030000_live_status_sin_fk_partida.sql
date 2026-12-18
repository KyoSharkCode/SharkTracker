-- sync-live-status guarda el estado del jugador antes que el lobby de la partida: con esta
-- referencia, la primera corrida de cada partida fallaba y el "en partida" salía 1 min tarde.
alter table public.live_status drop constraint live_status_game_id_fkey;
