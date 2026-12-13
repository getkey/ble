// Moved from bombhopperio-level-tools (deprecated), where the level crate doesn't need them
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types */

export function getBounds(entities: Array<any>): { top: number; right: number; bottom: number; left: number; } {
	return entities.flatMap((entity) => {
		if (entity.type === 'text') {
			const { top, right, bottom, left } = getTextBounds(entity);

			return [
				{
					x: left,
					y: top,
				},
				{
					x: right,
					y: bottom,
				},
			];
		}
		if (entity.type === 'endpoint') {
			// TODO: take angle into account
			return [
				{
					x: entity.params.x - 50,
					y: entity.params.y - 80,
				},
				{
					x: entity.params.x + 50,
					y: entity.params.y + 80,
				},
			];
		}
		if (entity.type === 'player') {
			// TODO: take angle into account
			return [
				{
					x: entity.params.x - 20,
					y: entity.params.y - 20,
				},
				{
					x: entity.params.x + 20,
					y: entity.params.y + 20,
				},
			];
		}

		if ('vertices' in entity.params) {
			return entity.params.vertices;
		}

		if ('x' in entity.params && 'y' in entity.params && 'radius' in entity.params) {
			return [
				{
					x: entity.params.x + entity.params.radius,
					y: entity.params.y + entity.params.radius,
				},
				{
					x: entity.params.x - entity.params.radius,
					y: entity.params.y - entity.params.radius,
				},
			];
		}

		return [];
	}).reduce((acc, point) => ({
		top: Math.min(point.y, acc.top),
		right: Math.max(point.x, acc.right),
		bottom: Math.max(point.y, acc.bottom),
		left: Math.min(point.x, acc.left),
	}), {
		top: Infinity,
		right: -Infinity,
		bottom: -Infinity,
		left: Infinity,
	});
}

export function getTextBounds(textEntity: any): { top: number; right: number; bottom: number; left: number; } {
	// TODO: take the anchor into account
	const splitted = (textEntity.params.copy.en as string).split('\n');
	const rows = Math.max(1, splitted.length);
	const cols = Math.max(1, splitted.reduce((acc, line) => Math.max(acc, line.length), 0));

	const width = cols * 16;
	const height = rows * 16;

	return {
		top: textEntity.params.y - height/2,
		right: textEntity.params.x + width/2,
		bottom: textEntity.params.y + height/2,
		left: textEntity.params.x - width/2,
	};
}

export function centerEntities(entities: Array<any>, { x, y } = { x: 0, y: 0 }): Array<any> {
	const { top, right, bottom, left } = getBounds(entities);
	const center = {
		x: left + (right - left)/2,
		y: top + (bottom - top)/2,
	};

	return translateEntities(entities, x - center.x, y - center.y);
}

// Moves the entities so that the top-left corner of their AABB lands on (x, y)
export function alignEntitiesTopLeft(entities: Array<any>, { x, y } = { x: 0, y: 0 }): Array<any> {
	const { top, left } = getBounds(entities);

	return translateEntities(entities, x - left, y - top);
}

function translateEntities(entities: Array<any>, dx: number, dy: number): Array<any> {
	return entities.map((entity) => {
		if ('vertices' in entity.params) {
			return {
				...entity,
				params: {
					...entity.params,
					vertices: entity.params.vertices.map((vertex: any) => ({
						x: vertex.x + dx,
						y: vertex.y + dy,
					})),
				},
			};
		}

		if ('x' in entity.params && 'y' in entity.params) {
			return {
				...entity,
				params: {
					...entity.params,
					x: entity.params.x + dx,
					y: entity.params.y + dy,
				},
			};
		}
		return entity;
	});
}
