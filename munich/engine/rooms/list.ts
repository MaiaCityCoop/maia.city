// All rooms of the city. Whoever builds one works in its own folder only.
import { room as antiquarium } from './antiquarium';
import { room as asamkirche } from './asamkirche';
import type { Room } from './contract';
import { room as frauenkirche } from './frauenkirche';
import { room as hofbraeuhaus } from './hofbraeuhaus';
import { room as michaelskirche } from './michaelskirche';
import { room as peterskirche } from './peterskirche';
import { room as theatinerkirche } from './theatinerkirche';

export const LIST: readonly Room[] = [
	frauenkirche,
	asamkirche,
	theatinerkirche,
	peterskirche,
	antiquarium,
	hofbraeuhaus,
	michaelskirche
];
