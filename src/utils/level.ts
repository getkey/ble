// Level validation and polygon checks, from the level crate (crates/level, built to wasm by crates/level-wasm/build.sh)
import initWasm, {
	initSync,
	validateLevel as wasmValidateLevel,
	validatePrefab as wasmValidatePrefab,
	polygonArea as wasmPolygonArea,
	decompose as wasmDecompose,
	polygonProblem as wasmPolygonProblem,
	type InitInput,
	type SyncInitInput,
} from '../generated/level/level';
import type IPoint from '../types/point';

let wasmReady: Promise<void> | undefined;

/** Loads the level crate's wasm module once (idempotent). Must be awaited before calling validation/polygon checks. */
export function initLevelWasm(input?: InitInput): Promise<void> {
	wasmReady ??= initWasm(input).then(() => undefined);
	return wasmReady;
}

/** Synchronous wasm initialization (e.g. in Node/Vitest unit tests with readFileSync bytes). */
export function initLevelWasmSync(module: SyncInitInput): void {
	initSync({ module });
	wasmReady = Promise.resolve();
}

export type Issue = {
	// JSON pointer to the faulty value, like /entities/3/params/vertices
	path: string;
	message: string;
};

export class InvalidLevelError extends Error {
	issues: Array<Issue>;

	constructor(issues: Array<Issue>) {
		super(issues.map(({ path, message }) => (path === '' ? message : `${path}: ${message}`)).join('\n'));
		this.name = 'InvalidLevelError';
		this.issues = issues;
	}
}

/** The longest a star timing can be (ms), as the level crate's MAX_TIMING: 2⁵³ − 1 */
export const MAX_TIMING = Number.MAX_SAFE_INTEGER;

/** A timing brought to a whole number of ms in [0, MAX_TIMING] (levels made before the limit had longer ones) */
export function clampTiming(ms: number): number {
	return Math.min(Math.max(Math.round(ms), 0), MAX_TIMING);
}

/** A level as read (from storage, a file, the bucket) with its timings clamped; anything else as it is */
export function withClampedTimings<T>(level: T): T {
	if (typeof level !== 'object' || level === null) return level;
	const { timings } = level as { timings?: unknown };
	if (!Array.isArray(timings)) return level;
	return {
		...level,
		timings: timings.map((timing) => (typeof timing === 'number' ? clampTiming(timing) : timing)),
	};
}

function check(verdictJson: string): number {
	const verdict = JSON.parse(verdictJson) as { formatVersion: number } | { issues: Array<Issue> };
	if ('issues' in verdict) throw new InvalidLevelError(verdict.issues);

	return verdict.formatVersion;
}

// returns the level's format version, throws an InvalidLevelError listing every problem if it's invalid
export function validateLevel(level: unknown): number {
	return check(wasmValidateLevel(JSON.stringify(level)));
}

// throws an InvalidLevelError listing every problem if it's invalid
export function validatePrefab(prefab: unknown): void {
	check(wasmValidatePrefab(JSON.stringify(prefab)));
}

function flatten(vertices: ReadonlyArray<IPoint>): Float64Array {
	return Float64Array.from(vertices.flatMap(({ x, y }) => [x, y]));
}

export function polygonArea(vertices: ReadonlyArray<IPoint>): number {
	return wasmPolygonArea(flatten(vertices));
}

// whether the game's physics engine can split it into convex pieces
/** The first validator rule the polygon breaks (same message as validateLevel), or undefined. Ignores the vertex count. */
export function polygonProblem(vertices: ReadonlyArray<IPoint>): string | undefined {
	return wasmPolygonProblem(flatten(vertices));
}

/** The convex pieces the game splits the polygon into (counter-clockwise); none if it can't be split */
export function decompose(vertices: ReadonlyArray<IPoint>): IPoint[][] {
	const flat = wasmDecompose(flatten(vertices));
	const pieces: IPoint[][] = [];
	for (let i = 0; i < flat.length;) {
		const count = flat[i]!;
		const piece: IPoint[] = [];
		for (let v = 0; v < count; v += 1) piece.push({ x: flat[i + 1 + 2 * v]!, y: flat[i + 2 + 2 * v]! });
		pieces.push(piece);
		i += 1 + 2 * count;
	}
	return pieces;
}
