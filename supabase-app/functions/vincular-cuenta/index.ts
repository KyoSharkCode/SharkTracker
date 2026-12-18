// Edge Function: vincula a tu usuario de Discord la cuenta de LoL abierta en el cliente.
//
// La llama la app con tu sesión. La app lee del cliente de League (LCU) el Riot ID
// y el servidor de la cuenta abierta y los manda aquí. Esta función:
//   1. Comprueba la sesión (solo existen usuarios de Discord autorizados: ver el hook
//      hook_antes_de_crear_usuario).
//   2. Busca la cuenta en Riot y saca su PUUID (cifrado para nuestra key) y su ícono.
//   3. Crea el jugador o lo vincula a tu usuario. Una persona puede tener varias cuentas.
//
// Body: { gameName: string, tagLine: string, plataforma: string }  (plataforma: la1, euw1…)
// Respuestas: { estado: 'vinculada', jugador } | { estado: 'de_otra_persona' } | { error }

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RIOT_API_KEY = Deno.env.get('RIOT_API_KEY')!;

const REGIONAL: Record<string, string> = {
  la1: 'americas', la2: 'americas', na1: 'americas', br1: 'americas',
  euw1: 'europe', eun1: 'europe', tr1: 'europe', ru: 'europe', me1: 'europe',
  kr: 'asia', jp1: 'asia',
  oc1: 'sea', ph2: 'sea', sg2: 'sea', th2: 'sea', tw2: 'sea', vn2: 'sea',
};

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function riot(url: string): Promise<any | null> {
  const res = await fetch(url, { headers: { 'X-Riot-Token': RIOT_API_KEY } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Riot respondió ${res.status}`);
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: userData } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user;
    if (!user) return json({ error: 'Tienes que iniciar sesión.' }, 401);

    const cuerpo = await req.json().catch(() => ({}));
    const gameName = String(cuerpo?.gameName ?? '').trim();
    const tagLine = String(cuerpo?.tagLine ?? '').trim().replace(/^#/, '');
    const plataforma = String(cuerpo?.plataforma ?? '').trim().toLowerCase();
    if (!gameName || !tagLine) return json({ error: 'Falta el Riot ID de la cuenta.' }, 400);
    if (!REGIONAL[plataforma]) return json({ error: `Servidor desconocido: ${plataforma || '(vacío)'}` }, 400);

    // Riot ID → PUUID (account-v1 vale desde cualquier ruta regional) → ícono en su servidor.
    const cuenta = await riot(
      `https://${REGIONAL[plataforma]}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/` +
      `${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
    );
    if (!cuenta?.puuid) return json({ error: `Riot no encuentra la cuenta ${gameName}#${tagLine}.` }, 404);
    const invocador = await riot(`https://${plataforma}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${cuenta.puuid}`);
    if (!invocador) return json({ error: `La cuenta ${gameName}#${tagLine} no tiene perfil en ${plataforma.toUpperCase()}.` }, 404);

    const datos = {
      riot_game_name: cuenta.gameName ?? gameName,
      riot_tag_line: cuenta.tagLine ?? tagLine,
      puuid: cuenta.puuid,
      icon_id: invocador.profileIconId ?? null,
      plataforma,
    };

    // ¿Ya existe? Por PUUID, o por Riot ID en ese servidor (jugadores dados de alta sin PUUID).
    const { data: existentes, error: buscErr } = await supabase.from('players')
      .select('id, user_id')
      .or(`puuid.eq.${cuenta.puuid},and(riot_game_name.eq.${JSON.stringify(datos.riot_game_name)},riot_tag_line.eq.${JSON.stringify(datos.riot_tag_line)},plataforma.eq.${plataforma})`)
      .limit(1);
    if (buscErr) throw buscErr;
    const existente = existentes?.[0];

    if (existente?.user_id && existente.user_id !== user.id) return json({ estado: 'de_otra_persona' });

    const { data: jugador, error } = existente
      ? await supabase.from('players').update({ ...datos, user_id: user.id }).eq('id', existente.id)
          .select('id, riot_game_name, riot_tag_line, icon_id, plataforma').single()
      : await supabase.from('players').insert({ ...datos, user_id: user.id })
          .select('id, riot_game_name, riot_tag_line, icon_id, plataforma').single();
    if (error) throw error;

    return json({ estado: 'vinculada', jugador });
  } catch (e) {
    console.error('[vincular-cuenta]', e);
    return json({ error: 'Error inesperado' }, 500);
  }
});
