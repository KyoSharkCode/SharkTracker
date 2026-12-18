// Partida del mes: la mejor partida de SoloQ del grupo en el mes actual (tabla best_matches,
// la calcula track_best_match en la base). renderMatchOfMonth devuelve { reload } para Realtime.
import { loadCatalogs, champImg, champName, splashUrl, esc, iconOr1, ICON_ONERROR } from './lol-data.js';

const CSS = `
/* Partida del mes (index) */
.mm-card{position:relative; overflow:hidden; display:flex; align-items:center; gap:16px; text-decoration:none; color:inherit; background:var(--panel,rgba(10,37,51,.7));
  border:1px solid rgba(255,181,71,.35); border-radius:var(--radius,16px); padding:16px 20px; margin-bottom:0; flex-wrap:wrap; row-gap:6px; transition:border-color .15s, box-shadow .15s;}
.mm-bg{position:absolute; inset:0; background-size:cover; background-position:center 20%; opacity:.22;}
.mm-bg::after{content:''; position:absolute; inset:0; background:linear-gradient(90deg, rgba(5,24,35,.97) 35%, rgba(5,24,35,.55));}
.mm-badge{position:relative; z-index:1; flex-basis:100%; color:#FFC86B; font-size:13px; font-weight:700;}
.mm-card > *:not(.mm-bg):not(.mm-badge){position:relative;}
.mm-av{width:52px; height:52px; border-radius:12px; overflow:hidden; border:2px solid var(--gold,#FFB547); flex-shrink:0; background:#0B2836;}
.mm-av img, .mm-ch img{width:100%; height:100%; object-fit:cover; display:block;}
.mm-ch{width:40px; height:40px; border-radius:9px; overflow:hidden; border:1px solid var(--gold,#FFB547); flex-shrink:0; background:#0B2836;}
.mm-txt{min-width:0; flex:1;}
.mm-txt b{display:block; font-size:17px; font-weight:800;}
.mm-meta{display:flex; gap:10px; flex-wrap:wrap; font-size:13px; color:var(--text-dim,#A7D3CF); font-weight:600; margin-top:2px;}
.mm-pts{margin-left:auto; text-align:right; flex-shrink:0;}
.mm-pts b{display:block; font-family:'Red Hat Mono',ui-monospace,monospace; font-size:24px; font-weight:600; line-height:1; color:var(--gold,#FFB547);}
.mm-pts small{font-size:12px; font-weight:600; color:var(--text-faint,#7FAFAD);}
.mm-card.pending{border-color:var(--border,#154152); box-shadow:none; opacity:.8;}
.mm-card.pending .mm-badge{color:var(--text-faint,#7FAFAD);}
.mm-card.pending .mm-av{border-color:var(--border,#154152); display:flex; align-items:center; justify-content:center; font-size:22px;}
@media (max-width:620px){
  .mm-card{flex-wrap:wrap; gap:12px;}
  .mm-pts{margin-left:0;}
}
`;
function injectCss() {
  if (document.getElementById('mm-style')) return;
  const st = document.createElement('style'); st.id = 'mm-style'; st.textContent = CSS; document.head.appendChild(st);
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const shortDate = (iso) => iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' }) : '…';
const currentPeriod = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const HIDE = `this.style.visibility='hidden'`;
const catalogs = loadCatalogs();   // una sola vez: versión de Data Dragon + nombres en español

export function renderMatchOfMonth(el, { supabase }) {
  injectCss();
  async function load() {
    const period = currentPeriod();
    const [{ data: best }, { data: players }] = await Promise.all([
      supabase.from('best_matches').select('*').eq('period', period).order('score', { ascending: false }).limit(1),
      supabase.from('players').select('id, riot_game_name, icon_id'),
    ]);
    await catalogs;
    const m = best?.[0];
    const p = m ? (players ?? []).find(x => x.id === m.player_id) : null;
    const mes = MONTHS[Number(period.slice(5, 7)) - 1];
    const badge = `<div class="mm-badge">Partida del mes · ${mes.charAt(0).toUpperCase() + mes.slice(1)}</div>`;
    if (!m || !p) {
      el.innerHTML = `<div class="mm-card pending">${badge}<div class="mm-av"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/></svg></div>
        <div class="mm-txt" style="font-size:13px;color:var(--text-faint,#7FAFAD);font-weight:600;">Todavía no hay partidas de SoloQ este mes.</div></div>`;
      return;
    }
    el.innerHTML = `<div class="mm-card">
      <div class="mm-bg" style="background-image:url('${splashUrl(m.champion, 0)}')"></div>${badge}
      <div class="mm-av"><img src="${iconOr1(p.icon_id)}" alt="" onerror="${ICON_ONERROR()}"></div>
      <div class="mm-ch"><img src="${champImg(m.champion)}" alt="" onerror="${HIDE}"></div>
      <div class="mm-txt"><b>${esc(p.riot_game_name)}</b>
        <div class="mm-meta"><span>${esc(champName(m.champion))}</span><span>${m.kills}/${m.deaths}/${m.assists} KDA</span>
          <span>${m.win ? 'Victoria' : 'Derrota'}</span><span>${shortDate(m.ended_at)}</span></div></div>
      <div class="mm-pts"><b>${Math.round(m.score)}</b><small>de 100 pts</small></div>
    </div>`;
  }
  load();
  return { reload: load };
}
