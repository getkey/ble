import { decode, encode } from '@msgpack/msgpack';
import { fromByteArray, toByteArray } from 'base64-js';
import lzmaWorkerRaw from 'lzma/src/lzma_worker-min.js?raw';

import type { SerializedEntity } from '../types/snapshot';
import { validatePrefab } from './level';

type LzmaWorker = {
	compress: (data: Uint8Array, mode: number, cb: (bytes: null | Array<number>, error?: Error) => void) => void;
	decompress: (data: Uint8Array, cb: (bytes: null | Array<number>, error?: Error) => void) => void;
};

let cachedLzma: LzmaWorker | undefined;

function getLzma(): LzmaWorker {
	if (!cachedLzma) {
		const scope: { LZMA_WORKER?: LzmaWorker } = {};
		new Function(lzmaWorkerRaw).call(scope);
		if (!scope.LZMA_WORKER) {
			throw new Error('Failed to initialize LZMA worker');
		}
		cachedLzma = scope.LZMA_WORKER;
	}
	return cachedLzma;
}

export function serializePrefab(entities: Array<SerializedEntity>): Promise<string> {
	const packed = encode(entities);

	return new Promise((resolve, reject) => {
		getLzma().compress(packed, 1, (bytes: null | Array<number>, error?: Error) => {
			if (error || bytes === null) {
				reject(error);
				return;
			}

			const base64 = fromByteArray(Uint8Array.from(bytes));
			resolve(`data:application/vnd.bombhopperio-prefab+msgpack;compression=lzma;base64,${base64}`);
		});
	});
}

export function deserializePrefab(prefab: string): Promise<Array<SerializedEntity>> {
	return new Promise((resolve, reject) => {
		const matches = /^data:application\/vnd\.bombhopperio-prefab\+msgpack;compression=lzma;base64,(.+)$/.exec(prefab);
		if (!matches || matches.length < 2) {
			reject(new Error('No match detected'));
			return;
		}
		const b64 = matches[1]!;
		const byteArray = toByteArray(b64);

		getLzma().decompress(byteArray, (bytes: null | Array<number>, error?: Error) => {
			if (error || bytes === null) {
				reject(error);
				return;
			}

			const deserialized = decode(bytes);

			try {
				validatePrefab(deserialized);
			} catch (err) {
				reject(err);
				return;
			}

			resolve(deserialized as Array<SerializedEntity>);
		});
	});
}
