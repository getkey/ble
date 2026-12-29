import { AmmoType, AddType, BlockType } from './types/entity';
import { Tool, type Material } from './types/tool';

export const addTypeToBlock = {
	[AddType.normalBlock]: BlockType.normal,
	[AddType.iceBlock]: BlockType.ice,
	[AddType.breakableBlock]: BlockType.breakable,
	[AddType.deadlyBlock]: BlockType.deadly,
	[AddType.bouncyBlock]: BlockType.bouncy,
	[AddType.normalBall]: BlockType.normal,
	[AddType.iceBall]: BlockType.ice,
	[AddType.breakableBall]: BlockType.breakable,
	[AddType.deadlyBall]: BlockType.deadly,
	[AddType.bouncyBall]: BlockType.bouncy,
};

export const toolLabelKeys: Record<Tool, string> = {
	[Tool.select]: 'mode_select',
	[Tool.block]: 'tool_block',
	[Tool.shape]: 'tool_shape',
	[Tool.circle]: 'tool_circle',
	[Tool.hoppi]: 'entity_hoppi',
	[Tool.door]: 'entity_door',
	[Tool.text]: 'entity_text',
};

export const hintKeys: Record<Tool, string> = {
	[Tool.select]: 'hint_select',
	[Tool.block]: 'hint_block',
	[Tool.shape]: 'hint_shape',
	[Tool.circle]: 'hint_circle',
	[Tool.hoppi]: 'hint_hoppi',
	[Tool.door]: 'hint_door',
	[Tool.text]: 'hint_text',
};

export const materialLabelKeys: Record<Material, string> = {
	[BlockType.normal]: 'material_normal',
	[BlockType.ice]: 'material_ice',
	[BlockType.bouncy]: 'material_bouncy',
	[BlockType.breakable]: 'material_breakable',
	[BlockType.deadly]: 'material_deadly',
	paint: 'entity_paint',
};

export const ammoLabelKeys: Record<AmmoType, string> = {
	[AmmoType.bullet]: 'ammo_bullet',
	[AmmoType.grenade]: 'ammo_grenade',
	[AmmoType.empty]: 'ammo_empty',
};
