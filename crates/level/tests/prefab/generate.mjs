#!/usr/bin/env node
// Records clipboard prefabs made by the JS the level crate replaces (the editor's src/utils/serialization.ts until
// 2026-12: msgpack, the `lzma` package in mode 1, base64, from this folder's node_modules: `npm ci` first).
// tests/prefab.rs checks that the crate reads each of them back to the same entities.
//
//   node crates/level/tests/prefab/generate.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, 'package.json'));
// the very file and loading the editor uses
const scope = {};
new Function(readFileSync(require.resolve('lzma/src/lzma_worker-min.js'), 'utf8')).call(scope);
const LZMA = scope.LZMA_WORKER;
const { encode } = require('@msgpack/msgpack');
const { fromByteArray } = require('base64-js');

const level = (name) => JSON.parse(readFileSync(path.join(here, '../parity', name), 'utf8'));
const example = level('example.json').entities;
const sample = level('sample.json').entities;

// mulberry32: the same fixtures every time
let seed = 0x9ef4b;
function random() {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = seed;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// a big prefab: lots of blocks, some with fractional coordinates (msgpack floats)
const many = Array.from({ length: 300 }, (_, i) => {
	const x = i * 60 + (i % 3 === 0 ? random() * 10 : 0);
	const y = Math.floor(random() * 20) * 60;
	return {
		type: ['normal', 'ice', 'deadly', 'bouncy', 'breakable'][i % 5],
		params: { vertices: [{ x, y }, { x: x + 60, y }, { x: x + 60, y: y + 60 }, { x, y: y + 60 }], isStatic: true },
	};
});

const unicode = [{
	type: 'text',
	params: {
		x: 0,
		y: 0,
		copy: { en: 'Hello ★ 😀', fr: 'Ça marche ? Œuvre', ru: 'Жук', ar: 'مرحبا', zh: '你好，世界' },
		anchor: { x: 0.5, y: 0.5 },
		angle: 0.5,
		fontSize: 32,
		align: 'center',
	},
}];

const cases = {
	example,
	sample,
	...Object.fromEntries(example.map((entity, i) => [`example-${i}-${entity.type}`, [entity]])),
	many,
	unicode,
};

function compress(bytes) {
	return new Promise((resolve, reject) => {
		LZMA.compress(bytes, 1, (result, error) => (error || !result ? reject(error) : resolve(Uint8Array.from(result))));
	});
}

const fixtures = [];
for (const [name, entities] of Object.entries(cases)) {
	const compressed = await compress(encode(entities));
	fixtures.push({
		name,
		entities,
		prefab: `data:application/vnd.bombhopperio-prefab+msgpack;compression=lzma;base64,${fromByteArray(compressed)}`,
	});
}
writeFileSync(path.join(here, 'prefabs.json'), `${JSON.stringify(fixtures, null, '\t')}\n`);
console.log(`${fixtures.length} prefabs`);
