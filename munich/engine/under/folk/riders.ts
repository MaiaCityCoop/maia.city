// People in the trains: on the seats, at the doors with a hand at a pole. They live in the frame of
// their carriage, which carries them along, and only the cars around the eye have any. They are
// chosen, dressed and drawn by the same code as those in trams and buses (move/crew).
import type { Group, Matrix4 } from 'three';
import type { Frame } from '../../part';
import { type Crew, Crews } from '../../move/crew';
import { along, type Fellow, fill, holding, type Spot, standOf } from '../../move/crew/who';
import type { Look } from '../cars';
import type { DarkUniforms } from '../dark';
import { zones } from '../trains/body';
import { MAKES } from '../trains/makes';
import { inCarriage } from './light';
import { bare, type Here, mirror } from './mirrored';

/** Metres from the eye to a carriage's middle in which it has people, and how many such cars. */
export const SEES = 30;
export const MOST = 4;

/** Middles of the seats as trains/cabin.ts sets them up, and hips before the back's plane. */
const SEATS = { window: 1.055, aisle: 0.585, hips: 0.2 } as const;
/** Whoever would stand or sit where the eye is makes room for it. */
const OWN = 0.42;

const spots = new Map<Look, readonly Spot[]>();
/** Every place of a carriage; two by two they face each other under each pane. */
function spotsOf(look: Look): readonly Spot[] {
	const known = spots.get(look);
	if (known) return known;
	const m = MAKES[look];
	const up = m.floor;
	const front = m.long / 2 - m.cab;
	const list: Spot[] = [];
	const poles: { left: number; ahead: number }[] = [];
	for (const { from, to, kind } of zones(m)) {
		if (kind !== 'window' || to > front || to - from < 1.1) continue;
		const reach = Math.min((to - from) / 2 + 0.1, 1.02);
		for (const dir of [-1, 1])
			for (const side of [-1, 1]) {
				const ahead = (from + to) / 2 + dir * (reach - SEATS.hips);
				const turn = dir > 0 ? Math.PI : 0;
				const of = list.length;
				const both = { seat: -1, ahead, turn, up };
				list.push({ how: 'window', left: side * SEATS.window, ...both });
				list.push({ how: 'beside', left: side * SEATS.aisle, ...both, of });
			}
	}
	for (const d of m.doors)
		for (const side of [-1, 1])
			for (const end of [-1, 1]) {
				const ahead = d + end * (m.wide / 2 + 0.12);
				if (ahead < front) poles.push({ left: side * 0.96, ahead });
			}
	const ground = { half: 1.3, back: -m.long / 2, front };
	const held = holding(ground, poles, [...list]).map((spot) => ({ ...spot, up }));
	list.push(...held, ...along(list));
	spots.set(look, list);
	return list;
}

/** Everybody in one carriage: x to its left, y over the rails, z ahead, as in trains/body.ts. */
export function aboard(look: Look, variant: number): Fellow[] {
	const seed = 31_000 + variant * 977;
	return fill(spotsOf(look), seed, 0.72, 0).filter((f) => f !== null);
}

export class Riders {
	private readonly crews: Crews;
	readonly object: Group;

	/** Everybody whose rank is lower than this is there. */
	private share = 1;

	constructor(private readonly dark: DarkUniforms) {
		this.crews = new Crews((m) => inCarriage(m, dark));
		this.object = this.crews.object;
		this.object.name = 'riders';
	}

	private crew(look: Look, variant: number): Crew {
		const list = aboard(look, variant);
		return this.crews.of(`${look} ${variant}`, list.length, (crew) => {
			list.forEach((f, i) => {
				crew.seat(i, f);
				crew.put(i, standOf(f, 0));
			});
		});
	}

	/** Dresses the people of one carriage, so that their shaders can be compiled before a train comes. */
	first(): Group {
		this.crew('u-middle', 0).near.object.visible = false;
		return this.object;
	}

	begin(share: number): void {
		this.share = share;
		bare(this.dark);
		this.crews.begin(share);
	}

	/** Fills a carriage; `matrix` puts it where it stands now. */
	fill(look: Look, variant: number, matrix: Matrix4, { camera, time, air }: Frame): void {
		const crew = this.crew(look, variant);
		if (crew.used) return;
		const { x, z } = this.crews.eye(matrix, camera);
		const here: Here[] = [];
		for (let i = 0; i < crew.count; i++) {
			const fellow = crew.who(i) as Fellow;
			const own = Math.hypot(fellow.left - x, fellow.ahead - z) < OWN;
			crew.hide(i, own);
			if (!own && fellow.person.rank < this.share) here.push({ fellow, scale: crew.scale(i) });
		}
		if (Math.abs(x) < 1.5 && Math.abs(z) < MAKES[look].long / 2) mirror(this.dark, look, z, here);
		this.crews.show(crew, matrix, camera, time, air.season);
	}

	end(): void {
		this.crews.end();
	}

	dispose(): void {
		this.crews.dispose();
	}
}
