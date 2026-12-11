// The spell book: a pause screen you can open any time out of dialogue, in a fight too.
// Each remembered spell shows its rune, with a pen that draws the cleanest path round and
// round, a green dot where to start, and what the spell does. Spells Mote hasn't remembered
// yet are blank pages. The last page explains combos: two runes in one stroke.

const P = (pts) => 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L');
const star = (() => { const o = []; for (let k = 0; k <= 5; k++) { const a = -Math.PI / 2 + k * 4 * Math.PI / 5; o.push([50 + Math.cos(a) * 38, 54 + Math.sin(a) * 38]); } return P(o); })();
const spiral = (() => { const o = []; for (let t = 0; t <= Math.PI * 4.2; t += 0.15) { const r = 4 + t * 2.9; o.push([50 + Math.cos(t) * r, 50 + Math.sin(t) * r]); } return P(o); })();

// the paths the pen follows: the cleanest way to draw each rune (viewBox 0..100)
export const BOOK_PATHS = {
  bolt: 'M18 82 L82 18',
  fireball: 'M50 14 L86 80 L14 80 Z',
  earth: 'M14 80 L50 18 L86 80',
  nova: 'M86 50 A36 36 0 1 1 14 50 A36 36 0 1 1 86 50',
  chain: 'M16 18 L84 18 L16 82 L84 82',
  meteor: star,
  ult: spiral,
};
const ORDER = ['bolt', 'fireball', 'earth', 'nova', 'chain', 'meteor', 'ult'];
const ABOUT = {
  bolt: 'Swipe from where you are to where it should go. Cheap, quick, and it goes through things.',
  fireball: 'A ball of fire that finds the nearest enemy and bursts. Scorches the ground.',
  earth: 'Rock bursts up out of the ground in a line toward the nearest enemy, and slows whatever it hits.',
  nova: 'A ring of cold all round you. Freezes enemies solid, and frozen things break more easily. Freezes water too.',
  chain: 'Lightning that jumps from one enemy to the next.',
  meteor: 'Stars fall where the enemies are. Very expensive. Very loud.',
  ult: 'Fills up as you fight. Pulls everything in, and then lets go.',
};
const RIDES = { // what each spell's element does when it's the first rune of a combo
  bolt: 'arcane: blasts the enemies around each hit', fireball: 'fire: sets them burning', earth: 'stone: slows and staggers',
  nova: 'frost: freezes them', chain: 'storm: arcs to two more', meteor: 'starfall: a starburst on each hit',
};
const COMBO_PATH = 'M30 34 L48 68 L12 68 L30 34 L90 34'; // a triangle, then straight on into a line: a searing bolt

export function createSpellBook(ctx) {
  const { SPELLS, knows, state } = ctx;
  const css = document.createElement('style');
  css.textContent = `
  #sbtn { position: absolute; right: max(14px, env(safe-area-inset-right)); top: calc(max(12px, env(safe-area-inset-top)) + 84px); pointer-events: auto; padding: 6px 12px; border-radius: 10px;
    font-size: 11px; font-weight: 900; letter-spacing: .18em; background: rgba(20,10,40,.5); border: 1px solid rgba(255,255,255,.2); }
  #book { position: fixed; inset: 0; z-index: 7; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(6,3,13,.6); }
  #book.hidden { display: none; }
  .btabs { display: flex; gap: 8px; margin-top: 8px; } .btabs span { font-size: 11px; letter-spacing: .2em; padding: 4px 10px; border-radius: 9px; background: rgba(255,255,255,.4); border: 1px solid #d8c6a0; color: #8a6a3a; cursor: pointer; }
  @media (min-height: 700px) and (min-width: 900px) { .btabs { display: none; } }
  .bbox { width: min(100%, 860px); max-height: 100%; overflow: auto; padding: 14px 18px 18px; border-radius: 18px; background: linear-gradient(180deg, #f6ecd8, #e9dcc0); color: #3a2a1e;
    border: 3px solid #1a0f2e; box-shadow: 0 10px 40px rgba(0,0,0,.6); font-family: Georgia, 'Times New Roman', serif; }
  .bhead { font-weight: 900; letter-spacing: .3em; font-size: 15px; display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #c8b48e; padding-bottom: 8px; }
  .bhead .bsub { font-size: 11px; letter-spacing: .12em; opacity: .65; font-weight: 400; font-style: italic; }
  .bclose { margin-left: auto; font-size: 20px; padding: 0 6px; cursor: pointer; }
  .bgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-top: 10px; }
  .bcard { display: flex; gap: 10px; padding: 8px; border-radius: 12px; background: rgba(255,255,255,.35); border: 1px solid #d8c6a0; }
  .bcard.unknown { opacity: .45; } .bcard.unknown svg { filter: grayscale(1); }
  .bcard svg { width: 74px; height: 74px; flex: none; border-radius: 10px; background: #241634; }
  .bcard b { display: block; font-size: 12px; letter-spacing: .14em; } .bcard i { display: block; font-size: 11px; color: #8a6a3a; margin: 2px 0 3px; font-style: normal; letter-spacing: .05em; }
  .bcard p { margin: 0; font-size: 11.5px; line-height: 1.3; }
  .bcombo { margin-top: 12px; display: flex; gap: 14px; align-items: center; padding: 10px; border-radius: 12px; background: rgba(255,255,255,.35); border: 1px solid #d8c6a0; }
  .bcombo svg { width: 120px; height: 90px; flex: none; border-radius: 10px; background: #241634; }
  .bcombo h4 { margin: 0 0 4px; font-size: 12px; letter-spacing: .25em; color: #8a6a3a; } .bcombo p { margin: 0 0 4px; font-size: 12px; line-height: 1.35; }
  .bcombo ul { margin: 4px 0 0; padding-left: 16px; font-size: 11.5px; columns: 2; }
  @media (max-width: 560px) { .bcombo ul { columns: 1; } }
  .pen { fill: none; stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 100; animation: bdraw 2.6s linear infinite; }
  .ghost { fill: none; stroke: rgba(255,255,255,.14); stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; }
  @keyframes bdraw { 0% { stroke-dashoffset: 100; } 72% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: 0; } }`;
  document.head.appendChild(css);

  function rune(d, color, vb = '0 0 100 100', unknown = false) {
    if (unknown) return `<svg viewBox="${vb}"><text x="50" y="62" text-anchor="middle" font-size="34" fill="#6a5a7a">?</text></svg>`;
    const s = d.match(/-?[\d.]+/g).slice(0, 2);
    return `<svg viewBox="${vb}"><path class="ghost" d="${d}"/><path class="pen" pathLength="100" d="${d}" stroke="${color}" style="filter:drop-shadow(0 0 3px ${color})"/>
      <circle cx="${s[0]}" cy="${s[1]}" r="5" fill="#7dffa0"/>
      <circle r="4.5" fill="#fff"><animateMotion dur="2.6s" repeatCount="indefinite" path="${d}" keyPoints="0;1;1" keyTimes="0;0.72;1" calcMode="linear"/></circle></svg>`;
  }
  const how = (k) => ({ bolt: 'a straight line', fireball: 'a triangle', earth: 'a mountain', nova: 'a circle', chain: 'a zigzag', meteor: 'a five-point star', ult: 'a spiral' })[k];

  const btn = document.createElement('div'); btn.id = 'sbtn'; btn.textContent = 'SPELLS';
  document.getElementById('hud').appendChild(btn);
  const book = document.createElement('div'); book.id = 'book'; book.className = 'hidden';
  document.body.appendChild(book);
  let prevMode = null;
  function open() {
    if (state.mode !== 'play') return;
    prevMode = state.mode; state.mode = 'book'; ctx.stopInput();
    render(); book.classList.remove('hidden');
  }
  function close() { book.classList.add('hidden'); if (state.mode === 'book') state.mode = prevMode || 'play'; }
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); open(); });
  book.addEventListener('pointerdown', e => {
    if (e.target.closest('.bclose') || e.target === book) return close();
    const go = e.target.closest('[data-go]'); if (go) book.querySelector(go.dataset.go)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); // on a phone the combos are a long way down
  });
  addEventListener('keydown', e => { if ((e.code === 'KeyB' || (e.code === 'Escape' && state.mode === 'book')) && !e.repeat) book.classList.contains('hidden') ? open() : close(); });

  function render() {
    const known = ORDER.filter(k => knows(k));
    const cards = ORDER.map(k => {
      const s = SPELLS[k], kn = knows(k);
      return `<div class="bcard${kn ? '' : ' unknown'}">${rune(BOOK_PATHS[k], s.color, undefined, !kn)}<div>
        <b>${kn ? s.label : '? ? ?'}</b><i>${kn ? `draw ${how(k)} · ${s.ult ? 'charges as you fight' : s.cost + ' mana'}${s.solo ? ' · cannot combo' : ''}` : 'not remembered yet'}</i>
        <p>${kn ? ABOUT[k] : 'A blank page. Your hand hasn\'t remembered this one yet.'}</p></div></div>`;
    }).join('');
    const rides = known.filter(k => RIDES[k] && !SPELLS[k].solo).map(k => `<li><b style="display:inline;color:${SPELLS[k].glow}">${SPELLS[k].label.split(' ').pop()}</b> first, ${RIDES[k]}</li>`).join('');
    book.innerHTML = `<div class="bbox"><div class="bhead">SPELL BOOK <span class="bsub">${known.length} of ${ORDER.length} remembered</span><span class="bclose">✕</span></div>
      <div class="btabs"><span data-go=".bgrid">RUNES</span><span data-go=".bcombo">COMBOS ↓</span></div>
      <div class="bgrid">${cards}</div>
      <div class="bcombo">${rune(COMBO_PATH, '#ffb347', '0 0 100 100')}<div><h4>COMBOS</h4>
        <p>Draw one rune and carry straight on into a second one without lifting your finger. The second spell is cast, and the first rune's element rides on it, for extra damage. Any two different spells will combine, and the order matters.</p>
        <p style="opacity:.75">Above: a triangle, then straight on into a line. A searing bolt.</p>
        ${rides ? `<ul>${rides}</ul>` : ''}</div></div></div>`;
  }
  return { open, close, get isOpen() { return !book.classList.contains('hidden'); } };
}
