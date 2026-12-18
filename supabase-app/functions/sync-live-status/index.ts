// Edge Function: quién del grupo está jugando ahora mismo (cualquier servidor).
// Escribe el lobby en live_games. sync-matches lo usa para pedir partidas que Riot
// no lista en el historial, y hay_partidas_recientes() para saber si hay actividad.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const RIOT_API_KEY = Deno.env.get('RIOT_API_KEY')!;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CRON_SECRET = Deno.env.get('CRON_SECRET')!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const DDRAGON_TTL_MS = 60 * 60 * 1000; // revisar si hay parche nuevo como mucho 1 vez por hora

// Mismo mapeo que sync-matches, para nombrar el modo de juego en vivo.
const QUEUE_NAMES: Record<number, string> = {
  490: 'Partida Rápida', 420: 'Solo/Duo', 400: 'Reclutamiento', 440: 'Flex',
  430: 'LoL Classic', 450: 'ARAM', 2400: 'ARAM', 700: 'Clash', 1700: 'Arena', 1710: 'Arena', 1720: 'Arena', 1750: 'Arena',
};

async function getChampionDict(): Promise<Map<number, string>> {
  const { data: cached } = await supabase.from('ddragon_cache').select('version, champions, updated_at').maybeSingle();

  // Si se revisó hace menos de 1 hora, se usa tal cual (el parche cambia
  // cada ~2 semanas: no hace falta preguntarle a Riot cada minuto).
  const fresco = cached?.updated_at && Date.now() - new Date(cached.updated_at).getTime() < DDRAGON_TTL_MS;
  let championsData: Record<string, any>;
  if (cached && fresco) {
    championsData = cached.champions;
  } else {
    const versions: string[] = await fetch('https://ddragon.leagueoflegends.com/api/versions.json').then((r) => r.json());
    const latest = versions[0];
    if (cached && cached.version === latest) {
      championsData = cached.champions;
      await supabase.from('ddragon_cache').update({ updated_at: new Date().toISOString() }).eq('id', true);
    } else {
      const champJson = await fetch(
        `https://ddragon.leagueoflegends.com/cdn/${latest}/data/es_ES/champion.json`
      ).then((r) => r.json());
      // Solo key, id y name: es lo único que se usa y se lee cada minuto
      // (el JSON completo pesaba >100 KB por lectura).
      championsData = Object.fromEntries(Object.entries<any>(champJson.data)
        .map(([k, c]) => [k, { key: c.key, id: c.id, name: c.name }]));
      await supabase.from('ddragon_cache').upsert({
        id: true, version: latest, champions: championsData, updated_at: new Date().toISOString(),
      });
    }
  }

  const dict = new Map<number, string>();
  for (const info of Object.values<any>(championsData)) dict.set(parseInt(info.key), info.id);
  return dict;
}

function extraerRunas(p: any) {
  const perks = p.perks ?? {};
  const perkIds = perks.perkIds ?? [];
  return { principal: perkIds[0] ?? null, secundario: perks.perkSubStyle ?? null };
}

function nombreRiot(p: any): string {
  if (p.riotId) return p.riotId;
  const gameName = p.riotIdGameName ?? p.gameName;
  const tagLine = p.riotIdTagline ?? p.tagLine;
  if (gameName && tagLine) return `${gameName}#${tagLine}`;
  return gameName ?? p.summonerName ?? 'Desconocido';
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== CRON_SECRET) {
    return new Response('Unauthorized', { status: 401 });
  }

  const { data: players, error } = await supabase
    .from('players').select('id, puuid, riot_game_name, plataforma').not('puuid', 'is', null);
  if (error) return new Response(error.message, { status: 500 });

  const log: string[] = [];
  const vistas = new Set<string>();
  let champDict: Map<number, string> | null = null;

  for (const player of players ?? []) {
    try {
      const plataforma: string = player.plataforma ?? 'la1';
      const res = await fetch(
        `https://${plataforma}.api.riotgames.com/lol/spectator/v5/active-games/by-summoner/${player.puuid}`,
        { headers: { 'X-Riot-Token': RIOT_API_KEY } }
      );
      if (res.status === 404) continue; // no está en partida
      if (res.status !== 200) {
        log.push(`${player.riot_game_name}: spectator -> ${res.status}`);
        continue;
      }

      const body = await res.json();
      const gameId = body.gameId as number;
      const clave = `${plataforma}_${gameId}`;
      const queueName = QUEUE_NAMES[body.gameQueueConfigId] ?? 'Modo Destacado';
      log.push(`${player.riot_game_name}: en partida (${queueName}, ${plataforma})`);

      // Un lobby por partida, aunque varios del grupo la compartan.
      if (vistas.has(clave)) continue;
      vistas.add(clave);

      const startedAt = body.gameStartTime ? new Date(body.gameStartTime).toISOString() : null;
      const { data: previa } = await supabase
        .from('live_games').select('started_at').eq('game_id', gameId).maybeSingle();

      // Partida ya guardada y con hora de inicio: solo se renueva updated_at (marca de actividad).
      if (previa && (previa.started_at !== null || startedAt === null)) {
        await supabase.from('live_games').update({ updated_at: new Date().toISOString() }).eq('game_id', gameId);
        continue;
      }

      champDict ??= await getChampionDict();
      const participantes = (body.participants ?? []).map((p: any) => ({
        nombre: nombreRiot(p),
        campeon: champDict!.get(p.championId) ?? 'Desconocido',
        equipo: p.teamId === 100 ? 'blue' : 'red',
        icono_invocador: p.profileIconId,
        hechizos: [p.spell1Id, p.spell2Id],
        runas: extraerRunas(p),
      }));
      const baneos = (body.bannedChampions ?? [])
        .sort((a: any, b: any) => (a.pickTurn ?? 0) - (b.pickTurn ?? 0))
        .map((b: any) => ({
          campeon: (b.championId ?? -1) > -1 ? (champDict!.get(b.championId) ?? 'Desconocido') : null,
          equipo: b.teamId === 100 ? 'blue' : 'red',
        }));

      const { error: lgErr } = await supabase.from('live_games').upsert({
        game_id: gameId,
        plataforma,
        queue_type: queueName,
        started_at: startedAt,
        bans: baneos,
        participants: participantes,
        updated_at: new Date().toISOString(),
      });
      if (lgErr) log.push(`ERROR partida ${clave}: ${lgErr.message}`);
    } catch (e) {
      log.push(`ERROR ${player.riot_game_name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return new Response(JSON.stringify({ ok: true, log }, null, 2), {
    headers: { 'Content-Type': 'application/json' },
  });
});
