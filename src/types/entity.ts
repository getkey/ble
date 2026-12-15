export enum BlockType {
	normal = 'normal',
	ice = 'ice',
	breakable = 'breakable',
	deadly = 'deadly',
	bouncy = 'bouncy',
}

export enum AddType {
	player = 'player',
	endpoint = 'endpoint',
	text = 'text',
	paint = 'paint',
	normalBlock = 'normalBlock',
	iceBlock = 'iceBlock',
	breakableBlock = 'breakableBlock',
	deadlyBlock = 'deadlyBlock',
	bouncyBlock = 'bouncyBlock',
	normalBall = 'normalBall',
	iceBall = 'iceBall',
	breakableBall = 'breakableBall',
	deadlyBall = 'deadlyBall',
	bouncyBall = 'bouncyBall',
}

export enum AmmoType {
	bullet = 'bullet',
	grenade = 'grenade',
	empty = 'empty',
}

export const blockAddTypes = [
	AddType.normalBlock,
	AddType.iceBlock,
	AddType.breakableBlock,
	AddType.deadlyBlock,
	AddType.bouncyBlock,
];

export const ballAddTypes = [
	AddType.normalBall,
	AddType.iceBall,
	AddType.breakableBall,
	AddType.deadlyBall,
	AddType.bouncyBall,
];

export const miscAddTypes = [
	AddType.player,
	AddType.endpoint,
	AddType.text,
	AddType.paint,
];
