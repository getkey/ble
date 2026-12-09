// Level validation and polygon checks, from the level crate (crates/level, built to wasm by crates/level-wasm/build.sh)
import * as wasm from 'src/generated/level/level';
import IPoint from 'src/types/point';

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

function check(verdictJson: string): number {
	const verdict = JSON.parse(verdictJson) as { formatVersion: number } | { issues: Array<Issue> };
	if ('issues' in verdict) throw new InvalidLevelError(verdict.issues);

	return verdict.formatVersion;
}

// returns the level's format version, throws an InvalidLevelError listing every problem if it's invalid
export function validateLevel(level: unknown): number {
	return check(wasm.validateLevel(JSON.stringify(level)));
}

// throws an InvalidLevelError listing every problem if it's invalid
export function validatePrefab(prefab: unknown): void {
	check(wasm.validatePrefab(JSON.stringify(prefab)));
}

function flatten(vertices: ReadonlyArray<IPoint>): Float64Array {
	return Float64Array.from(vertices.flatMap(({ x, y }) => [x, y]));
}

export function polygonIsSimple(vertices: ReadonlyArray<IPoint>): boolean {
	return wasm.polygonIsSimple(flatten(vertices));
}

export function polygonArea(vertices: ReadonlyArray<IPoint>): number {
	return wasm.polygonArea(flatten(vertices));
}

// whether the game's physics engine can split it into convex pieces
export function canBeDecomposed(vertices: ReadonlyArray<IPoint>): boolean {
	return wasm.canBeDecomposed(flatten(vertices));
}
