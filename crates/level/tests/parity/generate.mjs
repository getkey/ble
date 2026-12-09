#!/usr/bin/env node
// Records what the JS the level crate replaces answers (bombhopperio-level-tools 0.13.4 and poly-decomp 0.3.0, from
// this folder's node_modules: `npm ci` first) for random polygons and random variations of levels. tests/parity.rs checks that the
// crate answers the same.
//
//   node crates/level/tests/parity/generate.mjs [polygonCount] [levelCount] [outDir] [extraLevel.json...]
//
// The fixtures in this folder were made with the defaults. Bigger counts, or extra levels, make a one-off, deeper check.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, 'package.json'));
const tools = require('bombhopperio-level-tools');
const decomp = require('poly-decomp');

const [polygonCount = 2000, levelCount = 3000, outDir = here, ...extraLevels] = process.argv.slice(2);

// quickDecomp warns when it gives up (too deep), which is one of the cases recorded
console.warn = () => {};

// mulberry32: the same fixtures every time
let seed = 0x5eed;
function random() {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = seed;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (array) => array[Math.floor(random() * array.length)];

function randomPolygon() {
	const n = int(3, 9);
	switch (int(0, 3)) {
		case 0: // a small grid: lots of collinear points, duplicates and crossings
			return Array.from({ length: n }, () => ({ x: int(0, 5), y: int(0, 5) }));
		case 1: // anywhere
			return Array.from({ length: n }, () => ({ x: random() * 2000 - 1000, y: random() * 2000 - 1000 }));
		case 2: { // star-shaped around a center: simple, often concave
			const count = int(3, 16);
			return Array.from({ length: count }, (_, i) => {
				const angle = (i / count) * 2 * Math.PI;
				const radius = 50 + random() * 400;
				return { x: Math.round(Math.cos(angle) * radius), y: Math.round(Math.sin(angle) * radius) };
			});
		}
		default: { // a level-like block: a rectangle with notches
			const notches = int(1, 4);
			const points = [{ x: 0, y: 0 }];
			for (let i = 1; i <= notches; i++) {
				const x = i * 120;
				points.push({ x: x - 60, y: 0 }, { x: x - 60, y: int(-80, 80) }, { x, y: int(-80, 80) }, { x, y: 0 });
			}
			points.push({ x: notches * 120 + 60, y: 0 }, { x: notches * 120 + 60, y: 300 }, { x: 0, y: 300 });
			return points;
		}
	}
}

const polygons = Array.from({ length: Number(polygonCount) }, () => {
	const vertices = randomPolygon();
	const ccw = vertices.map(({ x, y }) => [x, y]);
	decomp.makeCCW(ccw);
	return {
		vertices: vertices.map(({ x, y }) => [x, y]),
		simple: tools.polygonIsSimple(vertices),
		area: tools.polygonArea(vertices),
		decomposable: tools.canBeDecomposed(vertices),
		ccw,
		pieces: decomp.quickDecomp(ccw.map((p) => [...p])),
		// what matter-js does to a concave polygon before decomposing it
		cleaned: (() => {
			const polygon = ccw.map((p) => [...p]);
			decomp.removeCollinearPoints(polygon, 0.01);
			decomp.removeDuplicatePoints(polygon, 0.01);
			return polygon;
		})(),
	};
});

// levels: the two open ones, changed at random places (only the changes are stored)
const bases = {
	example: JSON.parse(readFileSync(path.join(here, 'example.json'), 'utf8')),
	sample: JSON.parse(readFileSync(path.join(here, 'sample.json'), 'utf8')),
};
for (const file of extraLevels) bases[path.basename(file, '.json')] = JSON.parse(readFileSync(file, 'utf8'));

function pointers(value, pointer = '') {
	const children = value !== null && typeof value === 'object'
		? Object.entries(value).flatMap(([key, child]) => pointers(child, `${pointer}/${key}`))
		: [];
	return [pointer, ...children];
}
function get(document, pointer) {
	return pointer.split('/').slice(1).reduce((value, key) => value[key], document);
}
function set(document, pointer, value) {
	const keys = pointer.split('/').slice(1);
	const last = keys.pop();
	const parent = keys.reduce((v, key) => v[key], document);
	if (value === undefined) {
		if (Array.isArray(parent)) parent.splice(Number(last), 1);
		else delete parent[last];
	} else {
		// a copy: the replacement values are shared, and later changes would edit them in place
		parent[last] = structuredClone(value);
	}
}
const uuid = 'f1e8a2c4-3b5d-4e6f-8a9b-0c1d2e3f4a5b';
const replacements = [
	null, true, false, 0, -1, 0.5, 1, 1.5, 2, 16777215, 16777216, 1e9, -0.25, '', 'en', 'bullet', 'grenade', 'empty',
	'normal', 'ice', 'deadly', 'paint', 'text', 'endpoint', 'player', 'left', 'justify', uuid, `URN:UUID:${uuid}`,
	'not-a-uuid', [], {}, [1, 2], { x: 0, y: 0 }, { x: 0.5, y: 1 },
];
function mutate(document) {
	const all = pointers(document).filter((p) => p !== '');
	const pointer = pick(all);
	const target = get(document, pointer);
	switch (int(0, 5)) {
		case 0: return { pointer, value: undefined };
		case 1: return { pointer, value: pick(replacements) };
		case 2: // add a key
			if (target !== null && typeof target === 'object' && !Array.isArray(target)) {
				return { pointer: `${pointer}/${pick(['angle', 'isStatic', 'rightFacing', 'opacity', 'foo', 'x', 'radius', 'en', 'zz'])}`, value: pick(replacements) };
			}
			return { pointer, value: pick(replacements) };
		case 3: // nudge a number
			if (typeof target === 'number') return { pointer, value: pick([target + 1, -target, target / 3, Math.round(target), 0]) };
			return { pointer, value: undefined };
		case 4: { // move a vertex onto another one, or onto the line of its neighbours
			const vertices = all.filter((p) => /\/vertices\/\d+$/.test(p));
			if (vertices.length === 0) return { pointer, value: undefined };
			const vertex = pick(vertices);
			const list = vertex.replace(/\/\d+$/, '');
			const n = get(document, list).length;
			const i = Number(vertex.split('/').pop());
			const a = get(document, `${list}/${(i + n - 1) % n}`);
			const b = get(document, `${list}/${(i + 1) % n}`);
			// the neighbours may have been replaced by something else than a point already
			if (typeof a?.x !== 'number' || typeof b?.x !== 'number') return { pointer: vertex, value: undefined };
			return { pointer: vertex, value: pick([{ ...a }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: b.x + 500, y: a.y - 500 }]) };
		}
		default: // a whole entity from elsewhere
			return { pointer: `/entities/${int(0, document.entities?.length ?? 0)}`, value: structuredClone(pick(bases.example.entities)) };
	}
}

const levels = [];
for (const [base, level] of Object.entries(bases)) levels.push({ base, changes: [], ...verdict(level) });
for (let i = 0; i < Number(levelCount); i++) {
	const base = pick(Object.keys(bases));
	const document = structuredClone(bases[base]);
	const changes = [];
	for (let n = int(1, 3); n > 0; n--) {
		const change = mutate(document);
		try {
			set(document, change.pointer, change.value);
		} catch {
			continue; // the parent was replaced by a scalar: skip
		}
		changes.push(change.value === undefined ? { pointer: change.pointer, delete: true } : structuredClone(change));
	}
	levels.push({ base, changes, ...verdict(document) });
}
function verdict(level) {
	try {
		return { valid: true, formatVersion: tools.validateLevel(level) };
	} catch (errors) {
		// level-tools can also crash (a TypeError on a null vertex): the level is refused all the same
		return { valid: false, firstError: Array.isArray(errors) ? errors[0]?.message : String(errors) };
	}
}

writeFileSync(path.join(outDir, 'polygons.json'), `${JSON.stringify(polygons)}\n`);
writeFileSync(path.join(outDir, 'levels.json'), `${JSON.stringify({ bases: Object.keys(bases), levels })}\n`);
const valid = levels.filter((l) => l.valid).length;
console.log(`${polygons.length} polygons (${polygons.filter((p) => p.decomposable).length} decomposable), ${levels.length} levels (${valid} valid)`);
