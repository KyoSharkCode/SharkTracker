-- Tareas programadas del proyecto nuevo (pg_cron).
-- tareas_programadas() reparte el trabajo cada minuto: quién está en partida,
-- rangos, historial de partidas y referencias por elo (ver la función).
select cron.schedule('tareas-programadas', '* * * * *', $$select public.tareas_programadas()$$);
select cron.schedule('meta-tier-cada-6h', '17 */6 * * *', $$select public.llamar_edge_function('meta-tier')$$);
select cron.schedule('cleanup-old-history', '0 5 * * *', $$select public.cleanup_old_history()$$);
select cron.schedule('limpiar-cache-carga', '23 * * * *', $$select public.limpiar_cache_carga()$$);
select cron.schedule('limpiar-referencias-elo', '17 4 * * *', $$select public.limpiar_referencias_elo()$$);
select cron.schedule('limpiar-historial-cron', '41 3 * * *', $$delete from cron.job_run_details where start_time < now() - interval '7 days'$$);
