// What a founder on the Solarpunk League's list is good for, after the UN's goals: up to three.
export const CATEGORIES = {
	energy: 'Clean energy',
	food: 'Food & soil',
	water: 'Water',
	homes: 'Homes & cities',
	nature: 'Nature & oceans',
	health: 'Health & care',
	learning: 'Learning',
	making: 'Circular making',
	moving: 'Moving around',
	work: 'Fair work & money',
	community: 'Community & democracy',
	climate: 'Climate repair'
} as const;
export type Category = keyof typeof CATEGORIES;
