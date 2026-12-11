import * as THREE from 'three';
import { bakeStatic, collideBoxes } from './characters.js';

// House interiors, the Pokémon way: step through the door and you're in a room of its
// own, seen from a steep fixed camera. The joke that stops being a joke: every inside is
// far too big for its outside. The rooms go back and back into the dark.
//
// Each room is its own little scene, floor at y = 0, front door at z = +D/2 (the bottom
// of the screen), stretching away from the camera toward -z.

const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

export function createInteriors(K) {
  const rooms = {};
  const wood = K.toon(0x5a3b2c, 0.1), ink = K.basic(0x241640);

  function shell(o) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(o.dark); scene.fog = new THREE.FogExp2(o.dark, o.fog ?? 0.042);
    scene.add(new THREE.HemisphereLight(0xfff0e0, 0x4a3a5a, 1.35));
    const sun = new THREE.DirectionalLight(0xffe2c0, 1.6); sun.position.set(4, 12, 9); scene.add(sun);
    const g = new THREE.Group(); scene.add(g);
    const { W, D, H } = o, wallM = K.toon(o.wall, 0.15), lowM = K.toon(o.wainscot, 0.12);
    // floor: planks (or tiles) running back into the distance
    if (o.tiles) {
      const a = K.toon(o.floor[0], 0.12), b = K.toon(o.floor[1], 0.12), s = 1.5;
      for (let x = -W / 2 + s / 2, i = 0; x < W / 2; x += s, i++) for (let z = -D / 2 + s / 2, j = 0; z < D / 2; z += s, j++) g.add(K.box(s, 0.1, s, (i + j) % 2 ? a : b, x, -0.05, z, 0));
    } else {
      const a = K.toon(o.floor[0], 0.12), b = K.toon(o.floor[1], 0.12), s = 0.75;
      for (let x = -W / 2 + s / 2, i = 0; x < W / 2; x += s, i++) g.add(K.box(s - 0.03, 0.1, D, i % 2 ? a : b, x, -0.05, 0, 0));
    }
    // walls: sides and back, a darker band along the bottom; the front is only a low lip
    for (const s of [-1, 1]) {
      g.add(K.box(0.3, H, D, wallM, s * (W / 2 + 0.15), H / 2, 0, 0.04));
      g.add(K.box(0.06, 1.1, D, lowM, s * (W / 2 - 0.03), 0.55, 0, 0));
      g.add(K.box(0.08, 0.1, D, wood, s * (W / 2 - 0.04), 1.12, 0, 0));
    }
    g.add(K.box(W + 0.6, H, 0.3, wallM, 0, H / 2, -D / 2 - 0.15, 0.04));
    g.add(K.box(W + 0.6, 0.1, 0.08, wood, 0, 1.12, -D / 2 + 0.04, 0));
    for (const s of [-1, 1]) g.add(K.box((W - 1.8) / 2, 0.7, 0.3, wallM, s * (W / 2 - (W - 1.8) / 4), 0.35, D / 2 + 0.15, 0.04));
    // the way out: a doormat, and daylight in the doorway
    g.add(K.box(1.5, 0.04, 0.9, K.toon(0xc0504d, 0.2), 0, 0.02, D / 2 - 0.45, 0));
    for (const s of [-1, 1]) g.add(K.box(0.16, 2.4, 0.3, wood, s * 0.9, 1.2, D / 2 + 0.15, 0.04));
    const day = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.7), glow(1.6, 1.3, 1.6)); day.position.set(0, 0.36, D / 2 + 0.31); day.rotation.y = Math.PI; g.add(day);
    // windows down the side walls, lit from an outside that shouldn't be there
    const pane = glow(2.2, 1.5, 0.8);
    for (let z = D / 2 - 3; z > -D / 2 + 2; z -= o.winEvery ?? 5) for (const s of [-1, 1]) {
      if (o.noWin?.(z)) continue;
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), pane); w.position.set(s * (W / 2 - 0.01), 2.3, z); w.rotation.y = -s * Math.PI / 2; g.add(w);
      g.add(K.box(0.1, 0.08, 1.3, wood, s * (W / 2 - 0.05), 1.66, z, 0));
      g.add(K.box(0.1, 1.3, 0.08, wood, s * (W / 2 - 0.05), 2.3, z, 0));
    }
    const room = { id: o.id, scene, g, W, D, H, colliders: [], spots: {}, spawn: new THREE.Vector3(0, 0, D / 2 - 1.7), dark: o.dark };
    room.solid = (x, z, hw, hd) => room.colliders.push({ x, z, rot: 0, hw, hd });
    return room;
  }
  const finish = (room) => { bakeStatic(room.scene, [room.g]); return room; };

  // a run of bookshelves against a wall, full of books, from z0 back to z1
  function shelves(room, side, z0, z1) {
    const { g, W } = room, x = side * (W / 2 - 0.45), cols = [0xc0504d, 0x4a6a9a, 0x7fb069, 0xd9a066, 0x8a6bc0, 0x5a3b2c];
    const bookM = cols.map(c => K.toon(c, 0.15));
    for (let z = z0; z > z1; z -= 2.6) {
      g.add(K.box(0.7, 3.2, 2.4, wood, x, 1.6, z - 1.2, 0.04));
      for (let row = 0; row < 4; row++) {
        g.add(K.box(0.6, 0.06, 2.3, K.toon(0x7a5236, 0.1), x - side * 0.02, 0.35 + row * 0.75, z - 1.2, 0));
        let bz = z - 0.1;
        while (bz > z - 2.3) { const t = 0.1 + ((bz * 37 + row * 11) % 1 + 1) % 1 * 0.08, h = 0.45 + ((bz * 13 + row) % 1 + 1) % 1 * 0.2; g.add(K.box(0.45, h, t, bookM[Math.abs(Math.floor(bz * 7 + row * 3)) % bookM.length], x - side * 0.05, 0.38 + row * 0.75 + h / 2, bz - t / 2, 0)); bz -= t + 0.015; }
      }
      room.solid(x, z - 1.2, 0.45, 1.25);
    }
  }
  function lamp(room, x, z, h = 2.6) {
    room.g.add(K.box(0.08, h, 0.08, wood, x, h / 2, z, 0.03));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glow(2.6, 1.7, 0.7)); b.position.set(x, h + 0.1, z); room.g.add(b);
    room.solid(x, z, 0.2, 0.2);
  }
  function door(room, z, label) { // a front door, standing against the back wall, as if the hall came out the other side
    const g = room.g;
    g.add(K.box(1.4, 2.4, 0.16, K.toon(0x5a3fa0, 0.15), 0, 1.2, z, 0.05));
    for (const s of [-1, 1]) g.add(K.box(0.18, 2.6, 0.24, wood, s * 0.8, 1.3, z, 0.04));
    g.add(K.box(1.8, 0.2, 0.26, wood, 0, 2.6, z, 0.04));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), K.toon(0xffd84a, 0.4)); knob.position.set(0.45, 1.15, z + 0.1); g.add(knob);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), glow(2.2, 1.5, 0.8)); win.position.set(0, 1.85, z + 0.09); g.add(win);
    room.g.add(K.box(1.5, 0.04, 0.9, K.toon(0xc0504d, 0.2), 0, 0.02, z + 0.6, 0));
    room.spots[label] = new THREE.Vector3(0, 0, z + 0.9);
  }

  // ---- Mote's cottage: 5 by 4 outside. Inside, a hall of shelves that goes back and back,
  // and at the very end, his own front door again.
  {
    const r = shell({ id: 'mote', W: 9, D: 36, H: 4.2, wall: 0xd9d0ff, wainscot: 0x8a7cc0, floor: [0x9a6a4a, 0x8a5a3a], dark: 0x140f22, noWin: (z) => z < 8 });
    const g = r.g, D = r.D;
    // the bed, a desk, the cat's cushion, a long runner down the middle
    const bz = D / 2 - 4.5;
    g.add(K.box(1.8, 0.5, 2.6, wood, -3.2, 0.25, bz, 0.05));
    g.add(K.box(1.7, 0.22, 2.0, K.toon(0x4f55e0, 0.15), -3.2, 0.6, bz + 0.25, 0.04));
    g.add(K.box(1.2, 0.22, 0.5, K.toon(0xfff4dc, 0.3), -3.2, 0.62, bz - 0.95, 0.04));
    g.add(K.box(0.2, 1.2, 0.2, wood, -3.2, 0.6, bz - 1.3, 0.03));
    r.solid(-3.2, bz, 0.95, 1.35); r.spots.bed = new THREE.Vector3(-2.1, 0, bz);
    g.add(K.box(2.0, 0.12, 1.0, wood, 3.1, 1.0, bz, 0.05));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(K.box(0.1, 1.0, 0.1, wood, 3.1 + sx * 0.9, 0.5, bz + sz * 0.4, 0.03));
    g.add(K.box(0.9, 0.04, 0.7, K.toon(0xfff4dc, 0.3), 3.0, 1.08, bz, 0.02));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 10), K.toon(0x241640, 0.1)); pot.position.set(3.7, 1.15, bz - 0.2); g.add(pot);
    r.solid(3.1, bz, 1.05, 0.55); r.spots.desk = new THREE.Vector3(2.4, 0, bz + 0.9);
    const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.18, 14), K.toon(0x7fb069, 0.2)); cush.position.set(-1.6, 0.09, bz + 2.1); g.add(cush);
    r.spots.catbed = new THREE.Vector3(-1.2, 0, bz + 2.4);
    r.catSpot = new THREE.Vector3(0.7, 0, bz - 1.0); r.wake = new THREE.Vector3(-1.6, 0, bz + 0.3); // where Whiskers waits, and where Mote gets up
    g.add(K.box(2.2, 0.03, D - 6, K.toon(0x8a3a5a, 0.18), 0, 0.02, -1, 0));
    shelves(r, -1, D / 2 - 8, -D / 2 + 2); shelves(r, 1, D / 2 - 8, -D / 2 + 2);
    for (let z = D / 2 - 9; z > -D / 2 + 3; z -= 7) lamp(r, (Math.round(z) % 2 ? 1.5 : -1.5), z);
    door(r, -D / 2 + 0.1, 'farDoor');
    rooms.mote = finish(r);
  }

  // ---- Maple's cottage: a kitchen with two cups, a hall of portraits with no faces, and
  // stairs at the far end climbing out of a cottage that has no upstairs.
  {
    const r = shell({ id: 'maple', W: 8, D: 24, H: 4, wall: 0xfff0d8, wainscot: 0xd36f7a, floor: [0xa07850, 0x926a44], dark: 0x1a1018 });
    const g = r.g, D = r.D, tz = D / 2 - 5;
    g.add(K.box(2.2, 0.12, 1.4, wood, 0, 0.9, tz, 0.05));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(K.box(0.1, 0.9, 0.1, wood, sx * 1.0, 0.45, tz + sz * 0.6, 0.03));
    for (const sx of [-1, 1]) { g.add(K.box(0.6, 0.08, 0.6, wood, sx * 1.6, 0.55, tz, 0.03)); g.add(K.box(0.08, 0.9, 0.6, wood, sx * 1.9, 1.0, tz, 0.03)); }
    const cupM = K.toon(0xffffff, 0.3);
    for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 10), cupM); c.position.set(sx * 0.55, 1.04, tz); g.add(K.ink(c)); }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), K.toon(0x7fb069, 0.2)); pot.position.set(0, 1.15, tz - 0.25); g.add(K.ink(pot));
    r.solid(0, tz, 2.0, 0.75); r.spots.table = new THREE.Vector3(0, 0, tz + 1.4);
    // the hearth
    g.add(K.box(2.0, 1.6, 0.7, K.toon(0x8d86a0, 0.12), -3.6, 0.8, tz - 1, 0.05));
    const fire = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.6), glow(3, 1.4, 0.4)); fire.position.set(-3.24, 0.5, tz - 1); fire.rotation.y = Math.PI / 2; g.add(fire);
    r.solid(-3.6, tz - 1, 0.5, 1.0);
    // portraits, left and right, all the way back. Their faces are painted over.
    const frames = [0xc0504d, 0x4a6a9a, 0x7fb069, 0x8a6bc0].map(c => K.toon(c, 0.2)), face = K.toon(0xffd6c2, 0.25);
    for (let z = D / 2 - 9, i = 0; z > -D / 2 + 6; z -= 2.2, i++) for (const s of [-1, 1]) {
      const x = s * (r.W / 2 - 0.08);
      g.add(K.box(0.08, 1.2, 0.95, wood, x, 2.3, z, 0.03));
      g.add(K.box(0.1, 1.0, 0.75, frames[(i + (s > 0 ? 1 : 0)) % 4], x - s * 0.02, 2.3, z, 0));
      const f = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), face); f.position.set(x - s * 0.08, 2.42, z); f.rotation.y = -s * Math.PI / 2; g.add(f);
    }
    r.spots.portraits = new THREE.Vector3(-2.6, 0, D / 2 - 12);
    // the stairs: up out of the back of the room, higher than the walls, into the dark
    const stepM = K.toon(0x7a5236, 0.12);
    for (let i = 0; i < 14; i++) g.add(K.box(3, 0.32, 0.7, stepM, 0, 0.16 + i * 0.32, -D / 2 + 6 - i * 0.62 + 4, 0.03));
    for (const s of [-1, 1]) g.add(K.limb(new THREE.Vector3(s * 1.6, 1.0, -D / 2 + 10), new THREE.Vector3(s * 1.6, 5.4, -D / 2 + 2), 0.05, wood));
    r.solid(0, -D / 2 + 5.8, 1.6, 4.4); r.spots.stairs = new THREE.Vector3(0, 0, -D / 2 + 11);
    for (let z = D / 2 - 10; z > -D / 2 + 9; z -= 6) lamp(r, (Math.round(z / 6) % 2 ? 2.4 : -2.4), z, 2.2);
    rooms.maple = finish(r);
  }

  // ---- Hettie's bakery: aisles of bread on racks going back further than the street does,
  // and at the end an oven big enough to walk into. It ticks.
  {
    const r = shell({ id: 'bakery', W: 13, D: 32, H: 4.5, wall: 0xffe2b8, wainscot: 0x4a90c0, floor: [0xd9c3a0, 0xb89c78], tiles: true, dark: 0x1c120c, fog: 0.038 });
    const g = r.g, D = r.D, cz = D / 2 - 4;
    g.add(K.box(5, 1.1, 1.0, K.toon(0x9a5a3a, 0.15), -3.4, 0.55, cz, 0.05));
    g.add(K.box(5.2, 0.1, 1.2, K.toon(0xfff6ea, 0.25), -3.4, 1.15, cz, 0.03));
    const loafM = K.toon(0xd9a066, 0.25), crustM = K.toon(0xb0703a, 0.2);
    for (let i = 0; i < 4; i++) { const l = K.mesh(new THREE.CapsuleGeometry(0.16, 0.36, 4, 8), i % 2 ? loafM : crustM, -5.1 + i * 1.1, 1.36, cz); l.rotation.z = Math.PI / 2; g.add(l); }
    r.solid(-3.4, cz, 2.6, 0.6); r.spots.counter = new THREE.Vector3(-0.2, 0, cz + 0.4);
    // racks of bread in three aisles, down and down
    for (const x of [-4, 0, 4]) for (let z = cz - 4; z > -D / 2 + 8; z -= 3.4) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(K.box(0.08, 2.4, 0.08, wood, x + sx * 0.6, 1.2, z + sz * 1.2, 0.02));
      for (let row = 0; row < 3; row++) {
        g.add(K.box(1.3, 0.06, 2.5, K.toon(0x7a5236, 0.1), x, 0.5 + row * 0.75, z, 0));
        for (let k = 0; k < 4; k++) { const l = K.mesh(new THREE.CapsuleGeometry(0.13, 0.3, 4, 8), (k + row) % 2 ? loafM : crustM, x, 0.68 + row * 0.75, z - 0.9 + k * 0.6, false); l.rotation.x = Math.PI / 2; g.add(l); }
      }
      r.solid(x, z, 0.7, 1.3);
    }
    // the oven
    const brick = K.toon(0xa0503a, 0.12), oz = -D / 2 + 3.4;
    const dome = K.mesh(new THREE.SphereGeometry(3.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), brick, 0, 0, oz); dome.scale.set(1.2, 1.1, 0.8); g.add(dome);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20, 0, Math.PI), glow(3.2, 1.3, 0.3)); mouth.position.set(0, 0.05, oz + 2.6); g.add(mouth);
    r.solid(0, oz, 4.0, 2.6); r.spots.oven = new THREE.Vector3(0, 0, oz + 3.8);
    for (let z = cz - 6; z > -D / 2 + 9; z -= 7) for (const x of [-2, 2]) lamp(r, x, z, 2.8);
    rooms.bakery = finish(r);
  }

  // keep Mote inside the walls and out of the furniture; true when he walks out the front door
  function collide(room, pos, rad) {
    const { W, D } = room;
    collideBoxes(room.colliders, pos, rad);
    pos.x = Math.max(-W / 2 + rad, Math.min(W / 2 - rad, pos.x));
    if (pos.z < -D / 2 + rad) pos.z = -D / 2 + rad;
    if (pos.z > D / 2 - 0.15) { if (Math.abs(pos.x) < 0.8) return true; pos.z = D / 2 - 0.15; }
    return false;
  }
  // for the scene camera: is this point outside the room or inside the furniture?
  function blocked(room, p) {
    if (Math.abs(p.x) > room.W / 2 - 0.1 || p.z < -room.D / 2 + 0.1) return true;
    for (const c of room.colliders) if (Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd && p.y < 3.2) return true;
    return false;
  }
  return { rooms, collide, blocked };
}
