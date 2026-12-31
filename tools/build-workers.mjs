/**
 * Fabrique un ouvrier par métier à partir des personnages KayKit Adventurers (CC0).
 *
 *   npm install --no-save @gltf-transform/core sharp
 *   node tools/build-workers.mjs <dossier du pack Adventurers>
 *
 * Chaque ouvrier est un assemblage (tête, corps, bras, jambes) rhabillé : les textures du pack rangent
 * les couleurs dans une grille de 8 × 8 cases, donc changer une case, c'est changer un vêtement.
 * Les couleurs finissent dans les sommets, il n'y a plus de texture à charger.
 */
import { globSync, mkdirSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';

const [packFolder] = process.argv.slice(2);
if (!packFolder) throw new Error('Usage : node tools/build-workers.mjs <dossier du pack Adventurers>');
const OUTPUT = new URL('../packages/client/public/models/workers/', import.meta.url).pathname;

const SKIN = { fair: '#f6c3a0', tan: '#dfa277', brown: '#a86f4a', dark: '#74482f' };
const SILVER = '#e3e8ea';
const VEST = { orange: '#ff7a1f', yellow: '#d9e021' };

/** Vêtement de chaque case de la palette, par morceau du pack. */
const CELLS = {
  'Barbarian:Head': { skin: ['0:0', '0:1'], hair: ['1:0', '1:1'], eyes: ['2:0', '2:1'] },
  'Knight:Head': { skin: ['0:0', '0:1'], hair: ['1:0', '1:1'], eyes: ['2:0', '2:1'] },
  'Mage:Head': { skin: ['0:0', '0:1'], hair: ['1:0', '1:1'], eyes: ['2:0', '2:1'], ribbon: ['1:2', '1:3'] },
  'Rogue:Head': { skin: ['0:0', '0:1'], hair: ['1:0', '1:1'], eyes: ['2:0', '2:1'], metal: ['3:0'] },
  'Mage:Body': {
    top: ['0:2', '0:3'],
    hem: ['4:0', '4:1'],
    belt: ['5:0', '5:1'],
    metal: ['3:0', '3:1'],
    pouch: ['2:4', '2:5', '0:4', '0:5'],
    collar: ['7:2'],
    trousers: ['7:3'],
  },
  'Rogue:Body': { top: ['0:2', '0:3'], collar: ['1:2', '1:3'], belt: ['5:0', '5:1', '6:0', '6:1'], metal: ['3:0', '3:1'], trousers: ['7:3'] },
  'Mage:Arm': { sleeves: ['0:2', '0:3'], cuffs: ['4:0', '4:1'], hands: ['7:5'] },
  'Rogue:Arm': { sleeves: ['0:2', '0:3', '1:2'], cuffs: ['5:0', '5:1'], hands: ['5:4', '5:5'] },
  'Mage:Leg': { boots: ['3:4', '3:5'], trousers: ['7:3'] },
};

/** `vest` : gilet haute visibilité, avec ses bandes réfléchissantes. `bareArms` : manches courtes. */
const WORKERS = {
  strongman: { head: 'Barbarian', skin: SKIN.fair, hair: '#8b827a', top: '#c8402f', collar: SKIN.fair, sleeves: SKIN.fair, trousers: '#3f5f86', boots: '#8a5a34' },
  foreman: { head: 'Knight', skin: SKIN.fair, hair: '#b9813f', top: '#f7f7f2', collar: '#f7f7f2', sleeves: '#f7f7f2', trousers: '#3a4350', boots: '#4a3a30', extras: ['tie', 'moustache'] },
  inspector: { head: 'Mage', skin: SKIN.tan, hair: '#2a2425', vest: VEST.yellow, collar: '#38506e', sleeves: '#5b7fa6', trousers: '#2f3d52', boots: '#3a3230', extras: ['glasses'] },
  mechanic: { head: 'Rogue', skin: SKIN.brown, hair: '#33241d', body: 'Rogue', arms: 'Rogue', top: '#2f6fa8', collar: '#275d8e', sleeves: '#2f6fa8', trousers: '#2f6fa8', boots: '#3b3634', hands: '#4d4a48' },
  stuntman: { head: 'Knight', skin: SKIN.tan, hair: '#b5482a', top: '#f4f1e8', collar: '#d8402a', hem: '#d8402a', sleeves: '#d8402a', trousers: '#f4f1e8', boots: '#d8402a', extras: ['goggles'] },
  bouncer: { head: 'Barbarian', skin: SKIN.dark, hair: '#1f1a19', top: '#2b2f36', collar: '#1d2025', hem: '#1d2025', sleeves: '#2b2f36', cuffs: '#1d2025', trousers: '#1d2025', boots: '#121316', extras: ['shades'] },
  cook: { head: 'Rogue', skin: SKIN.fair, hair: '#e0b25c', top: '#fbfaf5', collar: '#d8402a', hem: '#fbfaf5', sleeves: '#fbfaf5', trousers: '#59636e', boots: '#33302e', belt: '#d8402a' },
  apprentice: { head: 'Mage', skin: SKIN.fair, hair: '#c9622a', vest: VEST.orange, collar: '#5f9a56', sleeves: '#6bab5a', trousers: '#4b6f9c', boots: '#d9a441' },
  barkeeper: { head: 'Barbarian', skin: SKIN.tan, hair: '#7a4a28', top: '#2e4a3a', collar: '#f5e6c0', hem: '#2e4a3a', sleeves: '#f5e6c0', trousers: '#4a3a30', boots: '#33261d' },
};

const DEFAULTS = {
  body: 'Mage',
  arms: 'Mage',
  eyes: '#1c2528',
  ribbon: '#d8402a',
  metal: '#c9d0d4',
  belt: '#6a4526',
  pouch: '#8a5a34',
};

// --- Lecture du pack -----------------------------------------------------------------

const io = new NodeIO();
const sources = {};
for (const name of ['Barbarian', 'Knight', 'Mage', 'Rogue']) {
  const [file] = globSync(`${packFolder}/**/${name}.glb`);
  if (!file) throw new Error(`${name}.glb introuvable dans ${packFolder}`);
  const document = await io.read(file);
  const { data, info } = await sharp(document.getRoot().listTextures()[0].getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  sources[name] = { document, data, info };
}

const brightness = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const toLinear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const parseColor = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Triangles d'un morceau, chaque sommet portant son vêtement et son ombrage d'origine. */
function readPart(source, nodeName, cells) {
  const { document, data, info } = sources[source];
  const node = document.getRoot().listNodes().find((item) => item.getName() === nodeName);
  if (!node) throw new Error(`Morceau introuvable : ${nodeName}`);
  const joints = node.getSkin().listJoints().map((joint) => joint.getName());
  const garmentOf = new Map(Object.entries(cells).flatMap(([garment, list]) => list.map((cell) => [cell, garment])));
  const triangles = [];
  for (const primitive of node.getMesh().listPrimitives()) {
    const read = (semantic, i) => primitive.getAttribute(semantic).getElement(i, []);
    const vertex = (i) => {
      const [u, v] = read('TEXCOORD_0', i);
      const garment = garmentOf.get(`${Math.min(7, Math.floor(u * 8))}:${Math.min(7, Math.floor(v * 8))}`);
      if (!garment) throw new Error(`${nodeName} : case ${Math.floor(u * 8)}:${Math.floor(v * 8)} sans vêtement`);
      const x = Math.min(info.width - 1, Math.floor(u * info.width));
      const y = Math.min(info.height - 1, Math.floor(v * info.height));
      const offset = (y * info.width + x) * 3;
      const weights = read('WEIGHTS_0', i);
      return {
        position: read('POSITION', i),
        normal: read('NORMAL', i),
        bones: read('JOINTS_0', i).map((joint, k) => [joints[joint], weights[k]]).filter(([, weight]) => weight > 0),
        garment,
        light: brightness(data.subarray(offset, offset + 3)),
      };
    };
    const indices = primitive.getIndices();
    for (let i = 0; i < indices.getCount(); i += 3) triangles.push([0, 1, 2].map((k) => vertex(indices.getScalar(i + k))));
  }
  // L'ombrage se lit par rapport à la moyenne du vêtement : les plis restent, la couleur change.
  const totals = {};
  for (const { garment, light } of triangles.flat()) {
    const total = (totals[garment] ??= { sum: 0, count: 0 });
    total.sum += light;
    total.count++;
  }
  for (const vertex of triangles.flat()) {
    const { sum, count } = totals[vertex.garment];
    vertex.shade = Math.min(1.12, Math.max(0.82, vertex.light / (sum / count)));
  }
  return triangles;
}

// --- Couture ----------------------------------------------------------------------------

function mix(a, b, t) {
  const lerp = (from, to) => from.map((value, i) => value + (to[i] - value) * t);
  const bones = new Map(a.bones.map(([name, weight]) => [name, weight * (1 - t)]));
  for (const [name, weight] of b.bones) bones.set(name, (bones.get(name) ?? 0) + weight * t);
  return {
    ...a,
    position: lerp(a.position, b.position),
    normal: lerp(a.normal, b.normal),
    shade: a.shade + (b.shade - a.shade) * t,
    bones: [...bones],
  };
}

/** Coupe les triangles le long d'un plan, pour que les bandes aient des bords nets. */
function slice(triangles, axis, at) {
  const result = [];
  for (const triangle of triangles) {
    const sides = triangle.map(({ position }) => position[axis] - at);
    if (sides.every((side) => side >= -1e-6) || sides.every((side) => side <= 1e-6)) {
      result.push(triangle);
      continue;
    }
    const alone = [0, 1, 2].find((i) => Math.sign(sides[i]) !== Math.sign(sides[(i + 1) % 3]) && Math.sign(sides[i]) !== Math.sign(sides[(i + 2) % 3]));
    const [a, b, c] = [0, 1, 2].map((k) => triangle[(alone + k) % 3]);
    const cut = (from, to) => mix(from, to, (at - from.position[axis]) / (to.position[axis] - from.position[axis]));
    const [ab, ac] = [cut(a, b), cut(a, c)];
    result.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
  }
  return result;
}

const STRIPE = { bottom: 0.86, top: 0.95, inner: 0.15, outer: 0.235 };

/** Gilet : une bande autour du torse, et deux bretelles réfléchissantes. */
function addStripes(triangles) {
  const cuts = [[1, STRIPE.bottom], [1, STRIPE.top], ...[-1, 1].flatMap((side) => [[0, side * STRIPE.inner], [0, side * STRIPE.outer]])];
  const isTop = (triangle) => triangle[0].garment === 'top';
  const sliced = cuts.reduce((list, [axis, at]) => slice(list, axis, at), triangles.filter(isTop));
  for (const triangle of sliced) {
    const [x, y] = [0, 1].map((axis) => triangle.reduce((sum, { position }) => sum + position[axis], 0) / 3);
    const isBand = y > STRIPE.bottom && y < STRIPE.top;
    const isStrap = y >= STRIPE.top && Math.abs(x) > STRIPE.inner && Math.abs(x) < STRIPE.outer;
    if (isBand || isStrap) triangle.forEach((vertex, i) => (triangle[i] = { ...vertex, garment: 'silver', shade: 1 }));
  }
  return [...triangles.filter((triangle) => !isTop(triangle)), ...sliced];
}

// --- Accessoires ------------------------------------------------------------------------

/** Pavé accroché à un seul os. */
function block(bone, [x, y, z], [w, h, d], color) {
  const triangles = [];
  for (const axis of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const corner = (su, sv) => {
        const offset = [0, 0, 0];
        offset[axis] = side;
        offset[u] = su;
        offset[v] = sv;
        const normal = [0, 0, 0];
        normal[axis] = side;
        return { position: [x + (offset[0] * w) / 2, y + (offset[1] * h) / 2, z + (offset[2] * d) / 2], normal, bones: [[bone, 1]], color, shade: 1 };
      };
      const [a, b, c, e] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      triangles.push(...(side === 1 ? [[a, b, c], [a, c, e]] : [[a, c, b], [a, e, c]]));
    }
  }
  return triangles;
}

const EYE = { x: 0.195, y: 1.61, z: 0.475 };

function eyewear(color, [width, height], temple = color) {
  const lens = (side) => block('head', [side * EYE.x, EYE.y, EYE.z], [width, height, 0.05], color);
  const arm = (side) => block('head', [side * 0.485, EYE.y + 0.03, 0.29], [0.05, 0.05, 0.38], temple);
  const corner = (side) => block('head', [side * 0.41, EYE.y + 0.03, EYE.z - 0.01], [0.22, 0.05, 0.04], temple);
  return [...[-1, 1].flatMap((side) => [...lens(side), ...arm(side), ...corner(side)]), ...block('head', [0, EYE.y + 0.03, EYE.z + 0.03], [0.18, 0.045, 0.04], temple)];
}

/** Monture vide : quatre barres par verre, pour garder le regard visible. */
function glasses(color) {
  const [w, h] = [0.27, 0.22];
  const frame = (side) => [
    ...[-1, 1].flatMap((end) => block('head', [side * EYE.x, EYE.y + (end * h) / 2, EYE.z + 0.02], [w, 0.035, 0.04], color)),
    ...[-1, 1].flatMap((end) => block('head', [side * EYE.x + (end * w) / 2, EYE.y, EYE.z + 0.02], [0.035, h + 0.035, 0.04], color)),
    ...block('head', [side * 0.42, EYE.y + 0.03, EYE.z - 0.01], [0.2, 0.035, 0.035], color),
    ...block('head', [side * 0.49, EYE.y + 0.03, 0.29], [0.035, 0.035, 0.38], color),
  ];
  return [...frame(-1), ...frame(1), ...block('head', [0, EYE.y + 0.02, EYE.z + 0.04], [0.13, 0.035, 0.035], color)];
}

const EXTRAS = {
  shades: () => eyewear('#111316', [0.29, 0.17]),
  goggles: () => eyewear('#ffb52e', [0.3, 0.2], '#3a3f45'),
  glasses: () => glasses('#26343d'),
  moustache: () => [-1, 1].flatMap((side) => block('head', [side * 0.09, 1.42, 0.465], [0.17, 0.075, 0.08], '#a8733a')),
  tie: () => [...block('chest', [0, 1.13, 0.265], [0.12, 0.09, 0.08], '#d8402a'), ...block('chest', [0, 0.965, 0.315], [0.13, 0.27, 0.05], '#c4351f')],
};

// --- Assemblage --------------------------------------------------------------------------

function dress(worker) {
  const outfit = { ...DEFAULTS, ...worker };
  if (outfit.vest) outfit.top = outfit.vest;
  const colors = { silver: SILVER, hem: outfit.vest ? SILVER : outfit.top, cuffs: outfit.sleeves, hands: outfit.skin, ...outfit };
  const part = (source, node, kind) => readPart(source, `${source}_${node}`, CELLS[`${source}:${kind}`]);
  const body = part(outfit.body, 'Body', 'Body');
  const extras = (outfit.extras ?? []).flatMap((name) => EXTRAS[name]());
  const isOnHead = (triangle) => triangle[0].bones[0][0] === 'head';
  const meshes = {
    Head: [...part(outfit.head, 'Head', 'Head')],
    // Séparés de la tête : le casque rentre les cheveux, pas les lunettes.
    Face: extras.filter(isOnHead),
    Body: [
      ...(outfit.vest ? addStripes(body) : body),
      ...['Left', 'Right'].flatMap((side) => [...part(outfit.arms, `Arm${side}`, 'Arm'), ...part('Mage', `Leg${side}`, 'Leg')]),
      ...extras.filter((triangle) => !isOnHead(triangle)),
    ],
  };
  for (const vertex of Object.values(meshes).flat(2)) {
    const hex = vertex.color ?? colors[vertex.garment];
    if (!hex) throw new Error(`Aucune couleur pour « ${vertex.garment} »`);
    vertex.rgb = parseColor(hex).map((value) => toLinear(Math.min(1, value * vertex.shade)));
  }
  return meshes;
}

/** Fusionne les sommets identiques. */
function weld(triangles) {
  const known = new Map();
  const vertices = [];
  const indices = triangles.flat().map((vertex) => {
    const key = JSON.stringify([vertex.position, vertex.normal, vertex.rgb].flat().map((value) => Math.round(value * 1e4)));
    if (!known.has(key)) known.set(key, vertices.push(vertex) - 1);
    return known.get(key);
  });
  return { vertices, indices };
}

mkdirSync(OUTPUT, { recursive: true });
const [knightFile] = globSync(`${packFolder}/**/Knight.glb`);
for (const [id, worker] of Object.entries(WORKERS)) {
  // Le squelette vient du chevalier ; les quatre personnages partagent les mêmes os.
  const document = await io.read(knightFile);
  const root = document.getRoot();
  const [skin] = root.listSkins();
  const jointIndex = new Map(skin.listJoints().map((joint, i) => [joint.getName(), i]));
  const parent = root.listNodes().find((node) => node.getName() === 'Knight_Body').getParentNode();
  root.listAnimations().forEach((animation) => {
    animation.listChannels().forEach((channel) => channel.dispose());
    animation.listSamplers().forEach((sampler) => sampler.dispose());
    animation.dispose();
  });
  root.listNodes().filter((node) => node.getMesh()).forEach((node) => node.dispose());
  root.listMeshes().forEach((mesh) => {
    mesh.listPrimitives().forEach((primitive) => primitive.dispose());
    mesh.dispose();
  });
  root.listSkins().filter((item) => item !== skin).forEach((item) => item.dispose());
  root.listMaterials().forEach((material) => material.dispose());
  root.listTextures().forEach((texture) => texture.dispose());

  const [buffer] = root.listBuffers();
  const material = document.createMaterial('ouvrier').setRoughnessFactor(0.9).setMetallicFactor(0);
  for (const [name, triangles] of Object.entries(dress(worker))) {
    if (triangles.length === 0) continue;
    const { vertices, indices } = weld(triangles);
    const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const influences = vertices.map(({ bones }) => {
      const strongest = [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
      return Array.from({ length: 4 }, (_, i) => {
        const [bone, weight] = strongest[i] ?? [];
        if (bone !== undefined && !jointIndex.has(bone)) throw new Error(`Os inconnu : ${bone}`);
        return [jointIndex.get(bone) ?? 0, (weight ?? 0) / total];
      });
    });
    const primitive = document
      .createPrimitive()
      .setMaterial(material)
      .setIndices(accessor('SCALAR', new Uint16Array(indices)))
      .setAttribute('POSITION', accessor('VEC3', new Float32Array(vertices.flatMap((vertex) => vertex.position))))
      .setAttribute('NORMAL', accessor('VEC3', new Float32Array(vertices.flatMap(({ normal }) => {
        const length = Math.hypot(...normal) || 1;
        return normal.map((value) => value / length);
      }))))
      .setAttribute('COLOR_0', accessor('VEC3', new Uint16Array(vertices.flatMap(({ rgb }) => rgb.map((value) => Math.round(value * 65535))))).setNormalized(true))
      .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(influences.flat().map(([joint]) => joint))))
      .setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array(influences.flat().map(([, weight]) => weight))));
    const node = document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive)).setSkin(skin);
    parent.addChild(node);
  }
  // Les accesseurs orphelins du chevalier ne servent plus à rien.
  root.listAccessors().filter((item) => item.listParents().every((owner) => owner === root)).forEach((item) => item.dispose());
  await io.write(`${OUTPUT}${id}.glb`, document);
  console.log(id);
}
