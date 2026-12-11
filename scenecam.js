import * as THREE from 'three';

// The scene camera. Scripts give each line a shot ("close maple", "two maple mote",
// "look statue", "wide square", "back mote", "follow bun", "group a b c", plus "push" to
// creep in over the line, "hold" to keep the last shot, "cut" to jump instead of easing).
// Shots are solved again every frame from where people actually are, so a two-shot keeps
// framing two people who are walking and "follow" simply works.
//
// resolve(id) -> { p: Vector3 at the feet, h: head height, yaw } or null.
// Ids can also be "x,z" for a spot on the ground.

const UP = new THREE.Vector3(0, 1, 0);

// blocked(point) -> true if the point is inside a building; the camera swings round to a clear angle.
// crowd() -> ids of everyone else who might be standing about (bystanders get kept out of shots too)
export function createSceneCam(resolve, groundAt, blocked = () => false, crowd = () => []) {
  const sc = { on: false, active: false, shot: null, partner: null, t: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3();
  let cut = false, speed = 2.6;

  function subj(id) {
    if (!id) return null;
    if (/^-?[\d.]+,-?[\d.]+$/.test(id)) { const [x, z] = id.split(',').map(Number); return { p: new THREE.Vector3(x, groundAt(x, z), z), h: 1, yaw: 0 }; }
    return resolve(id);
  }
  const head = (s, out) => out.copy(s.p).addScaledVector(UP, s.h);
  const fwd = (yaw, out) => out.set(Math.sin(yaw), 0, Math.cos(yaw));

  sc.set = (spec) => {
    if (!spec) return;
    const w = spec.trim().split(/\s+/);
    cut = w.includes('cut'); speed = w.includes('slow') ? 1.1 : 2.6;
    const push = w.includes('push');
    const words = w.filter(x => !['push', 'cut', 'slow'].includes(x));
    const type = words[0];
    if (type === 'hold') return;
    if (type === 'push' || (!type && push)) { if (sc.shot) { sc.shot.push = true; sc.shot.t0 = sc.t; } return; }
    sc.shot = { type, ids: words.slice(1), push, t0: sc.t };
  };
  sc.start = (partner) => { sc.on = true; sc.partner = partner; sc.shot = null; };
  sc.stop = () => { sc.on = false; sc.shot = null; };

  // work out where the camera wants to be for the current shot
  function solve() {
    const s = sc.shot; if (!s) return false;
    const pushK = s.push ? 1 - 0.38 * Math.min(1, (sc.t - s.t0) / 4.5) : 1;
    const S = s.ids.map(subj);
    const mote = resolve('mote');
    switch (s.type) {
      case 'close': { // face on, slightly off-axis, toward whoever they're talking to
        const A = S[0] || mote; head(A, a);
        const other = (s.ids[0] === 'mote' || !s.ids[0]) ? subj(sc.partner) : mote;
        if (other && other !== A) d.subVectors(other.p, A.p).setY(0); else fwd(A.yaw, d);
        if (d.lengthSq() < 1e-4) fwd(A.yaw, d);
        d.normalize();
        { // in front of their face, leaning toward whoever they're talking to
          const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw);
          if (fx * d.x + fz * d.z < 0.3) { d.x = d.x * 0.35 + fx; d.z = d.z * 0.35 + fz; d.normalize(); }
        }
        side.crossVectors(UP, d);
        // their point of view: the lens sits between them, just in front of whoever's listening, so the
        // listener (Mote's big head, usually) is behind it and the speaker looks straight down it
        // (the game hides Mote when the lens is right up against him, so standing in his spot is fine)
        if (A === mote) { // Mote himself: a little further off and to the side, clear of his staff
          const dm = Math.max(3.1, (2.7 + A.h * 0.45) * pushK); // never so close the game hides him
          wantPos.copy(a).addScaledVector(d, dm * 0.8).addScaledVector(side, -dm * 0.6).addScaledVector(UP, 0.1);
        } else {
          const dist = (1.9 + A.h * 0.3 + Math.max(0, A.h - 1.9) * 2.2 + Math.max(0, 0.8 - A.h) * 1.5) * pushK; // big things (a toad, a fire) need room
          wantPos.copy(a).addScaledVector(d, dist).addScaledVector(side, dist * 0.2).addScaledVector(UP, A.h < 0.8 ? 1.4 - A.h : -0.15); // small things: from above, looking down // eye level: under a hat brim, not on top of it
        }
        wantLook.copy(a).addScaledVector(UP, -0.12);
        return true;
      }
      case 'two': { // both in frame, camera on the viewer's side of the line between them
        const A = S[0] || mote, B = S[1] || mote; head(A, a); head(B, b);
        d.subVectors(b, a).setY(0); const sep = Math.max(1, d.length()); d.normalize();
        side.crossVectors(UP, d); if (side.z < 0) side.negate();
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const dist = (Math.min(sep, 6) * 1.1 + 4.4) * pushK;
        wantPos.copy(mid).addScaledVector(side, dist).addScaledVector(UP, 0.7 + dist * 0.12);
        wantLook.copy(mid).addScaledVector(UP, -0.25);
        return true;
      }
      case 'group': case 'wide': { // from above and in front, the way the game looks, closer or further
        const list = S.length ? S : [mote];
        const c = new THREE.Vector3(); for (const x of list) c.add(x.p); c.multiplyScalar(1 / list.length);
        let r = 0; for (const x of list) r = Math.max(r, x.p.distanceTo(c));
        const dist = (s.type === 'wide' ? r * 1.4 + 18 : r * 1.5 + 5) * pushK;
        wantPos.set(c.x, c.y + dist * 0.62, c.z + dist * 0.78);
        wantLook.copy(c).addScaledVector(UP, s.type === 'wide' ? 0 : 0.9);
        return true;
      }
      case 'look': { // over Mote's shoulder at something
        const T = S[0]; if (!T) return false;
        // whoever is nearer the thing lends their eyes: Mote, or the person showing it to him (so Fen's hat isn't the shot)
        let E = mote; const P = sc.partner && sc.partner !== 'mote' && subj(sc.partner);
        if (P && sc.partner !== s.ids[0] && P.p.distanceTo(T.p) < mote.p.distanceTo(T.p) - 0.5) E = P;
        head(E, a); head(T, b);
        d.subVectors(b, a).setY(0); const far = d.length(); if (far < 0.3) fwd(E.yaw, d); d.normalize(); side.crossVectors(UP, d);
        if (T.flat && far < 4.5) { // a notice board: square on to its face, with Mote at the edge of it
          fwd(T.yaw, d); head(mote, a); side.crossVectors(UP, d); // the side with the notes on
          const sm = Math.sign((a.x - b.x) * side.x + (a.z - b.z) * side.z) || 1;
          wantPos.copy(b).addScaledVector(d, 4.4).addScaledVector(side, sm * 1.6).addScaledVector(UP, 0.5);
          wantLook.copy(b).addScaledVector(UP, -0.5).addScaledVector(side, sm * 0.5); return true;
        }
        const big = Math.max(0, T.h - 2); // a windmill, a statue: stand well back so it fits
        if (far < 3.4 + big * 1.5) { // standing right at it: step back behind them and look past
          const back = Math.max(far + 3.2, 4 + big * 2.4); // off to one side of them, so it isn't the back of their hat
          wantPos.copy(b).addScaledVector(d, -back * (big ? 1 : 0.7)).addScaledVector(side, -1.5 - big * 0.4 - (big ? 0 : back * 0.7)).addScaledVector(UP, 1.4 - big * 0.5);
          wantLook.copy(b).addScaledVector(UP, -big * 0.55); return true;
        }
        if (far > 20) a.y += Math.min((far - 20) * 0.12, 4); // a view from a hill: up over the rim and the near trees
        if (far > 40) b.lerpVectors(a, b, 40 / far); // and no further than the fog lets anyone see
        if (E === mote) wantPos.copy(a).addScaledVector(d, -1.2).addScaledVector(side, -2.0).addScaledVector(UP, 0.4); // over his shoulder, wide enough that he stays in the shot
        else wantPos.copy(a).addScaledVector(d, 1.6).addScaledVector(side, -0.5).addScaledVector(UP, 0.6); // past the brim of someone else's hat
        wantLook.copy(b).addScaledVector(d, -Math.min(far * 0.3, 2)).addScaledVector(UP, Math.min(far * 0.12, 1.5));
        return true;
      }
      case 'back': { // behind someone, looking where they look
        const A = S[0] || mote; head(A, a); fwd(A.yaw, d);
        wantPos.copy(a).addScaledVector(d, -3.4 * pushK).addScaledVector(UP, 1.3);
        wantLook.copy(a).addScaledVector(d, 6);
        return true;
      }
      case 'up': { // low beside Mote, looking up at something rising (lanterns, the statue's hand)
        const T = S[0]; if (!T) return false;
        head(mote, a); head(T, b);
        d.subVectors(b, a).setY(0); if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize(); side.crossVectors(UP, d);
        wantPos.copy(a).addScaledVector(d, 1.4).addScaledVector(side, 2.6 * pushK).addScaledVector(UP, -0.7); // in front of the crowd and off to one side, so it's sky behind
        wantLook.copy(b);
        return true;
      }
      case 'low': { // through Mote's eyes, down at something small looking up at him (Mote hides when the lens is this close)
        const A = S[0] || mote; head(A, a); head(mote, b);
        d.subVectors(a, b).setY(0); if (d.lengthSq() < 1e-4) fwd(mote.yaw, d); d.normalize(); side.crossVectors(UP, d);
        wantPos.copy(b).addScaledVector(d, -0.5 + 0.6 * (1 - pushK)).addScaledVector(side, 0.25).addScaledVector(UP, -0.1);
        wantLook.copy(a).addScaledVector(UP, -0.1);
        return true;
      }
      case 'follow': {
        const A = S[0] || mote; head(A, a);
        const dist = 6.5 * pushK;
        wantPos.set(a.x, a.y + dist * 0.55, a.z + dist * 0.8);
        wantLook.copy(a);
        return true;
      }
    }
    return false;
  }

  // is the line from the subject to the lens clear of buildings?
  const q = new THREE.Vector3();
  // ...and of people who aren't in the shot (Mote's big head, a cat wandering through)
  const seg = new THREE.Vector3(), rel = new THREE.Vector3(), hp = new THREE.Vector3();
  let blockers = [];
  let faces = []; // people in the shot whose faces we'd like to see
  function gatherBlockers() {
    const s = sc.shot; blockers = []; faces = [];
    if (!s) return;
    const byMote = s.type === 'look' || s.type === 'low' || s.type === 'back' || s.type === 'up'; // those sit by Mote on purpose
    if (s.type === 'low') return;
    const inShot = new Set(s.ids.length ? s.ids : ['mote']);
    if (inShot.has('cat')) inShot.add('whiskers');
    const seen = new Set();
    const add = (id) => {
      if (!id || seen.has(id) || inShot.has(id) || (byMote && id === 'mote') || (id === 'cat' && inShot.has('whiskers'))) return; seen.add(id);
      const o = resolve(id); if (!o || !o.h) return;
      if (o.p.distanceToSquared(wantLook) > 14 * 14) return; // too far off to matter
      if (id === 'mote') o.vanish = true; // the game hides Mote when the lens is right up against him
      blockers.push(o);
    };
    for (const id of ['mote', 'whiskers', sc.partner, ...crowd()]) add(id);
    if (s.type === 'two' || s.type === 'close' || s.type === 'group') for (const id of inShot) { const o = resolve(id); if (o && o.h >= 0.8 && o.yaw != null) faces.push(o); }
    const ppl = new Set(['mote', 'whiskers', 'cat', ...crowd()]);
    nearSkip = (s.type === 'close' || s.type === 'two') && [...inShot].every(id => ppl.has(id)) ? 1.0 : 2.2;
  }
  // how much of the shot is the backs of people's heads (and, in a two-shot, one of them hiding the other)
  const va = new THREE.Vector3(), vb = new THREE.Vector3();
  function backsIn(pos) {
    let bad = 0;
    if (sc.shot.type === 'two' && faces.length === 2) {
      va.copy(faces[0].p).addScaledVector(UP, faces[0].h * 0.7).sub(pos); vb.copy(faces[1].p).addScaledVector(UP, faces[1].h * 0.7).sub(pos);
      const ang = va.angleTo(vb); if (ang < 0.18 && Math.abs(va.length() - vb.length()) > 0.8) bad += (0.18 - ang) / 0.18 * 2;
    }
    for (const o of faces) {
      const dx = pos.x - o.p.x, dz = pos.z - o.p.z, L = Math.hypot(dx, dz); if (L < 1e-3) continue;
      const dot = (Math.sin(o.yaw) * dx + Math.cos(o.yaw) * dz) / L;
      if (dot < 0.05) bad += (0.05 - dot) * 1.2;
    }
    return bad;
  }
  const fv = new THREE.Vector3();
  function peopleIn(pos, look) {
    seg.subVectors(look, pos); const ds = seg.length(); if (ds < 1e-3) return 0; seg.multiplyScalar(1 / ds);
    const close = sc.shot.type === 'close';
    let bad = 0;
    for (const o of blockers) {
      if (o.vanish && pos.distanceTo(hp.set(o.p.x, o.p.y + 1.6, o.p.z)) < 2.2) continue;
      for (const f of [0.4, 0.85]) { // body and that enormous head
        hp.copy(o.p).addScaledVector(UP, o.h * f);
        rel.subVectors(hp, pos); const dv = rel.length();
        const r = o.r || 0.3 + o.h * 0.25; if (dv < r * 1.1) { bad += 4; continue; } // the lens is inside them
        const rad = Math.atan(r / dv);
        if (close) { // a close-up: nobody between the lens and the face; someone beside them is just company
          if (dv > ds + 2.5) continue;
          const ang = Math.acos(Math.max(-1, Math.min(1, rel.dot(seg) / dv))) - rad;
          if (dv < ds - 0.4) { if (ang < 0.68) bad += (0.68 - ang) / 0.68 * 1.5; }
          else if (ang < 0.12) bad += (0.12 - ang) / 0.12 * 0.4; // right behind their head
          continue;
        }
        // wider shots: bystanders may stand about; they mustn't cover a face, or loom huge in the foreground
        const targets = faces.length ? faces : [{ p: look, h: 0 }];
        for (const t of targets) {
          fv.copy(t.p).addScaledVector(UP, t.h * 0.75).sub(pos); const dt = fv.length();
          if (dv > dt - 1.0) continue; // behind them, or standing beside them (that's just company)
          const ang = rel.angleTo(fv) - rad;
          if (ang < 0.12) bad += 1.5 * (0.12 - ang) / 0.12 + 0.5;
        }
        if (dv < ds * 0.8) { const ang = rel.angleTo(seg) - rad; if (ang < 0.62) bad += (0.62 - ang) / 0.62 * 0.8; }
      }
    }
    return bad;
  }
  const qq = new THREE.Vector3(), fh = new THREE.Vector3();
  let nearSkip = 2.2; // how close to the subject a wall may be without counting: its own building, if it's a place; a person has none
  const lk2 = new THREE.Vector3();
  function wallsClear(pos, look, skip = nearSkip) {
    let n = pos.distanceTo(look);
    if (n > 14 && sc.shot && sc.shot.type === 'look') { // a long view from a hill: only the near part has to be clear; roofs in the distance are the view
      look = lk2.subVectors(look, pos).multiplyScalar(12 / n).add(pos); n = 12; skip = 0; }
    for (let i = 1; i <= 10; i++) { qq.lerpVectors(look, pos, i / 10); if (n * i / 10 > skip && blocked(qq)) return false; } // not the subject's own building
    if (skip !== 1.05 && sc.shot && sc.shot.type === 'two') for (const o of faces) { // a lamp post in front of one of them is as bad as a wall
      fh.copy(o.p).addScaledVector(UP, o.h * 0.8); if (!wallsClear(pos, fh, 1.05)) return false;
    }
    return true;
  }
  const SWING = [[0, 0], [0.35, 0], [-0.35, 0], [0.7, 0], [-0.7, 0], [1.0, 0], [-1.0, 0], [0.7, 1.5], [-0.7, 1.5], [1.3, 0], [-1.3, 0], [1.7, 0], [-1.7, 0], [1.2, 1.5], [-1.2, 1.5], [1.57, 2.5], [-1.57, 2.5], [2.1, 0], [-2.1, 0], [0, 2.5], [0.35, 2.5], [-0.35, 2.5], [Math.PI, 0], [2.8, 0], [-2.8, 0], [0, 6], [1.4, 4], [-1.4, 4], [2.4, 4], [-2.4, 4]];
  const moteInShot = () => { const s = sc.shot; if (!s || s.type === 'low') return false;
    return s.type === 'look' || s.type === 'back' || s.type === 'up' || s.type === 'follow' || !s.ids.length || s.ids.includes('mote'); };
  const MOTE_CLEAR = 2.45; // the game hides Mote inside 2.3 m of his head
  const best = new THREE.Vector3(), pivot = new THREE.Vector3();
  function unblock() {
    const s = sc.shot; if (!s) return;
    gatherBlockers();
    // swing round the subject; but for a long look at something far off, swing round a point just ahead of the lens (not 100 m away)
    pivot.copy(wantLook);
    if (s.type === 'look') { const L = wantPos.distanceTo(wantLook); if (L > 6) pivot.lerpVectors(wantPos, wantLook, 5 / L); }
    const tryAt = (ang, lift) => {
      q.subVectors(wantPos, pivot); const c = Math.cos(ang), sn = Math.sin(ang);
      const x = q.x * c + q.z * sn, z = -q.x * sn + q.z * c;
      d.set(pivot.x + x, wantPos.y + lift, pivot.z + z);
      return wallsClear(d, wantLook) ? peopleIn(d, wantLook) + backsIn(d) : Infinity;
    };
    // keep the angle it found while it still works, so the camera doesn't hunt about
    const keep = s.swing != null ? tryAt(s.swing, s.lift) : Infinity;
    if (keep === 0) { wantPos.copy(d); return; }
    const keepPos = keep < Infinity ? d.clone() : null;
    let low = Infinity, bA = 0, bL = 0;
    for (const [ang, lift] of SWING) {
      if (s.type === 'close' && Math.abs(ang) > 1.35) continue; // round the back of someone isn't a close-up
      const v = tryAt(ang, lift) + Math.abs(ang) * 0.02 + lift * 0.01; // the straighter shot wins a tie
      if (v < low) { low = v; bA = ang; bL = lift; best.copy(d); }
      if (v < 0.06) break;
    }
    if (keepPos && keep <= low + 0.08) { wantPos.copy(keepPos); return; } // not enough better to be worth moving for
    if (s.type === 'two' && low > 1.2 && !s.fellBack) { // nowhere to stand for both of them: just the one who's talking
      const who = s.ids.find(id => id !== 'mote' && id !== 'whiskers' && id !== 'cat') || s.ids[0];
      const W = who && resolve(who);
      if (W && (crowd().includes(who) || who === 'whiskers')) { // a person (a thing in the dirt doesn't get a close-up)
        s.type = 'close'; s.ids = [who]; s.swing = null; s.fellBack = true; return; }
    }
    if (s.type === 'close' && low > 0.35 && s.ids[0] && s.ids[0] !== 'mote' && !s.fellBack) { // too crowded for a close-up: take them both in instead
      s.type = 'two'; s.ids = [s.ids[0], sc.partner && sc.partner !== s.ids[0] ? sc.partner : 'mote']; s.swing = null; s.fellBack = true; return;
    }
    if (low === Infinity && s.type === 'close') { // walled in on the near side: anywhere at all that's clear
      for (const [ang, lift] of SWING) { const v = tryAt(ang, lift); if (v < low) { low = v; bA = ang; bL = lift; best.copy(d); } }
    }
    if (low < Infinity) { s.swing = bA; s.lift = bL; wantPos.copy(best); return; }
    // nowhere clear at all (the subject is indoors, or in a hole): behind Mote and over his shoulder, which is always outdoors
    const m = resolve('mote');
    if (m) {
      d.subVectors(m.p, wantLook).setY(0); if (d.lengthSq() < 1e-4) fwd(m.yaw + Math.PI, d); d.normalize(); side.crossVectors(UP, d);
      wantPos.copy(m.p).addScaledVector(d, 2.6).addScaledVector(side, 1.0).addScaledVector(UP, m.h + 1.2);
    }
  }

  // gPos/gLook: where the gameplay camera would be. Returns true if the scene camera
  // has the shot this frame (then sc.pos / sc.look are the camera).
  sc.update = (dt, gPos, gLook) => {
    sc.t += dt;
    const shooting = sc.on && solve();
    if (shooting) {
      unblock();
      // the dialogue box covers the bottom of the screen: aim low so faces sit in the top half
      if (sc.shot.type !== 'wide') wantLook.y -= Math.min(wantPos.distanceTo(wantLook) * 0.15, 2.5);
    }
    if (!shooting) { wantPos.copy(gPos); wantLook.copy(gLook); }
    if (!sc.active) {
      if (!shooting) return false;
      sc.active = true; sc.pos.copy(gPos); sc.look.copy(gLook); // ease out of the game camera
    }
    // keep the lens above the ground
    const gy = groundAt(wantPos.x, wantPos.z) + 0.45; if (wantPos.y < gy) wantPos.y = gy;
    const k = cut ? 1 : 1 - Math.exp(-dt * (shooting ? speed : 4));
    cut = false;
    sc.pos.lerp(wantPos, k); sc.look.lerp(wantLook, k);
    if (shooting && moteInShot()) { // when he's meant to be in it, never so near Mote that the game has to hide him (on the way between shots, too)
      // (a close-up of somebody else is from his side of the table: there the game hiding him is the point)
      const m = resolve('mote');
      if (m) { const hx = sc.pos.x - m.p.x, hy = sc.pos.y - (m.p.y + 1.6), hz = sc.pos.z - m.p.z, r = Math.hypot(hx, hy, hz);
        if (r < MOTE_CLEAR) { const hr = Math.hypot(hx, hz) || 1e-3, need = Math.sqrt(Math.max(0, MOTE_CLEAR * MOTE_CLEAR - hy * hy)) + 0.01; sc.pos.x = m.p.x + hx / hr * need; sc.pos.z = m.p.z + hz / hr * need; } }
    }
    if (!shooting && sc.pos.distanceToSquared(gPos) < 0.01 && sc.look.distanceToSquared(gLook) < 0.01) { sc.active = false; return false; }
    return true;
  };
  return sc;
}
