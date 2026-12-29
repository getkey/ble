import { AddType, BlockType } from './entity';

/** What pressing on the level does: select, or add this kind of thing */
export enum Tool {
	select = 'select',
	block = 'block',
	shape = 'shape',
	circle = 'circle',
	hoppi = 'hoppi',
	door = 'door',
	text = 'text',
}

/** What a shape is made of; paint is only decoration */
export type Material = BlockType | 'paint';

/** In the order they're offered, paint set apart at the end */
export const MATERIALS: readonly Material[] = [
	BlockType.normal,
	BlockType.ice,
	BlockType.bouncy,
	BlockType.breakable,
	BlockType.deadly,
	'paint',
];

export function toolHasMaterial(tool: Tool): boolean {
	return tool === Tool.block || tool === Tool.shape || tool === Tool.circle;
}

/** The material `tool` draws with: the level format has no painted circle, so those are normal */
export function materialFor(tool: Tool, material: Material): Material {
	return tool === Tool.circle && material === 'paint' ? BlockType.normal : material;
}

const polygonTypes: Record<Material, AddType> = {
	normal: AddType.normalBlock,
	ice: AddType.iceBlock,
	bouncy: AddType.bouncyBlock,
	breakable: AddType.breakableBlock,
	deadly: AddType.deadlyBlock,
	paint: AddType.paint,
};
const circleTypes: Record<BlockType, AddType> = {
	normal: AddType.normalBall,
	ice: AddType.iceBall,
	bouncy: AddType.bouncyBall,
	breakable: AddType.breakableBall,
	deadly: AddType.deadlyBall,
};

/** The kind of entity a tool adds */
export function addTypeFor(tool: Tool, material: Material): AddType {
	switch (tool) {
		case Tool.hoppi:
			return AddType.player;
		case Tool.door:
			return AddType.endpoint;
		case Tool.text:
			return AddType.text;
		case Tool.circle:
			return circleTypes[materialFor(tool, material) as BlockType];
		default:
			return polygonTypes[material];
	}
}

export const TOOLS: readonly Tool[] = [Tool.select, Tool.block, Tool.shape, Tool.circle, Tool.hoppi, Tool.door, Tool.text];

/** The key that picks each tool */
export const TOOL_KEYS: Record<Tool, string> = {
	[Tool.select]: 'v',
	[Tool.block]: 'b',
	[Tool.shape]: 'p',
	[Tool.circle]: 'c',
	[Tool.hoppi]: 'h',
	[Tool.door]: 'd',
	[Tool.text]: 't',
};
