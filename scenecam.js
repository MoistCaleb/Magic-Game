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
export function createSceneCam(resolve, groundAt, blocked = () => false) {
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
        d.normalize(); side.crossVectors(UP, d);
        const dist = (2.8 + A.h * 0.6) * pushK;
        wantPos.copy(a).addScaledVector(d, dist).addScaledVector(side, dist * 0.55).addScaledVector(UP, 0.3);
        wantLook.copy(a).addScaledVector(UP, -0.12);
        return true;
      }
      case 'two': { // both in frame, camera on the viewer's side of the line between them
        const A = S[0] || mote, B = S[1] || mote; head(A, a); head(B, b);
        d.subVectors(b, a).setY(0); const sep = Math.max(1, d.length()); d.normalize();
        side.crossVectors(UP, d); if (side.z < 0) side.negate();
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const dist = (sep * 1.1 + 4.4) * pushK;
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
        head(mote, a); head(T, b);
        d.subVectors(b, a).setY(0); const far = d.length(); d.normalize(); side.crossVectors(UP, d);
        wantPos.copy(a).addScaledVector(d, 0.9).addScaledVector(side, -1.1).addScaledVector(UP, 0.4); // about where his eyes are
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
  function clear(pos, look) {
    const n = pos.distanceTo(look);
    for (let i = 1; i <= 10; i++) { q.lerpVectors(look, pos, i / 10); if (n * i / 10 > 2.2 && blocked(q)) return false; } // not the subject's own building
    return true;
  }
  const SWING = [[0, 0], [0.35, 0], [-0.35, 0], [0.7, 0], [-0.7, 0], [Math.PI, 0], [2.8, 0], [-2.8, 0], [0, 2.5], [0.35, 2.5], [-0.35, 2.5], [0, 6], [1.4, 0], [-1.4, 0], [1.4, 4], [-1.4, 4], [2.4, 4], [-2.4, 4]];
  function unblock() {
    const s = sc.shot; if (!s) return;
    const tryAt = (ang, lift) => {
      q.subVectors(wantPos, wantLook); const c = Math.cos(ang), sn = Math.sin(ang);
      const x = q.x * c + q.z * sn, z = -q.x * sn + q.z * c;
      d.set(wantLook.x + x, wantPos.y + lift, wantLook.z + z);
      return clear(d, wantLook);
    };
    if (s.swing != null && tryAt(s.swing, s.lift)) { wantPos.copy(d); return; }
    for (const [ang, lift] of SWING) if (tryAt(ang, lift)) { s.swing = ang; s.lift = lift; wantPos.copy(d); return; }
  }

  // gPos/gLook: where the gameplay camera would be. Returns true if the scene camera
  // has the shot this frame (then sc.pos / sc.look are the camera).
  sc.update = (dt, gPos, gLook) => {
    sc.t += dt;
    const shooting = sc.on && solve();
    if (shooting) {
      unblock();
      // the dialogue box covers the bottom of the screen: aim low so faces sit in the top half
      if (sc.shot.type !== 'wide') wantLook.y -= wantPos.distanceTo(wantLook) * 0.15;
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
    if (!shooting && sc.pos.distanceToSquared(gPos) < 0.01 && sc.look.distanceToSquared(gLook) < 0.01) { sc.active = false; return false; }
    return true;
  };
  return sc;
}
