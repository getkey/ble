import { AmmoType, AddType, BlockType } from './types/entity';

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

export const addTypeLabelKeys: Record<AddType, string> = {
	[AddType.normalBlock]: 'entity_normal_polygon',
	[AddType.iceBlock]: 'entity_ice_polygon',
	[AddType.breakableBlock]: 'entity_breakable_polygon',
	[AddType.deadlyBlock]: 'entity_fire_polygon',
	[AddType.bouncyBlock]: 'entity_bouncy_polygon',
	[AddType.normalBall]: 'entity_normal_circle',
	[AddType.iceBall]: 'entity_ice_circle',
	[AddType.breakableBall]: 'entity_breakable_circle',
	[AddType.deadlyBall]: 'entity_fire_circle',
	[AddType.bouncyBall]: 'entity_bouncy_circle',
	[AddType.endpoint]: 'entity_door',
	[AddType.player]: 'entity_hoppi',
	[AddType.text]: 'entity_text',
	[AddType.paint]: 'entity_paint',
};

export const ammoLabelKeys: Record<AmmoType, string> = {
	[AmmoType.bullet]: 'ammo_bullet',
	[AmmoType.grenade]: 'ammo_grenade',
	[AmmoType.empty]: 'ammo_empty',
};
