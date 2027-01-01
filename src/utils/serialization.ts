// The clipboard format, from the level crate (crates/level/src/prefab.rs, built to its own wasm module by
// crates/level-wasm/build.sh). The module is loaded on the first copy or paste, not with the editor.
import type { SyncInitInput } from '../generated/prefab/prefab';
import type { SerializedEntity } from '../types/snapshot';
import { validatePrefab } from './level';
import { withTrimmedMagazines } from './snapshot';

type PrefabModule = typeof import('../generated/prefab/prefab');

let prefabModule: Promise<PrefabModule> | undefined;

function loadPrefabModule(): Promise<PrefabModule> {
	prefabModule ??= import('../generated/prefab/prefab').then(async (module) => {
		await module.default();
		return module;
	});
	// a failed load (offline…) can be retried on the next copy or paste
	prefabModule.catch(() => {
		prefabModule = undefined;
	});
	return prefabModule;
}

/** Synchronous initialization (e.g. in Node/Vitest unit tests with readFileSync bytes). */
export async function initPrefabWasmSync(bytes: SyncInitInput): Promise<void> {
	const module = await import('../generated/prefab/prefab');
	module.initSync({ module: bytes });
	prefabModule = Promise.resolve(module);
}

export async function serializePrefab(entities: Array<SerializedEntity>): Promise<string> {
	const { encodePrefab } = await loadPrefabModule();
	return encodePrefab(JSON.stringify(entities));
}

/** Rejects if `prefab` isn't prefab text, or holds entities that aren't valid. */
export async function deserializePrefab(prefab: string): Promise<Array<SerializedEntity>> {
	const { decodePrefab } = await loadPrefabModule();
	let json: string;
	try {
		json = decodePrefab(prefab);
	} catch (err) {
		// wasm-bindgen throws the Rust error as a string
		throw err instanceof Error ? err : new Error(String(err));
	}
	const entities = withTrimmedMagazines(JSON.parse(json));
	validatePrefab(entities);
	return entities as Array<SerializedEntity>;
}
