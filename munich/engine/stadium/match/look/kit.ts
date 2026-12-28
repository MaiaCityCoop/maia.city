// Who wears what: two teams, keepers, the three with the whistle, coaches and substitutes in
// tracksuits, ball boys. Faces, hair, skin and height differ, and none of them is a real player.
import { type Build, packed } from '../../../people/build';
import { hairColour, skinOf } from '../../../people/colours';
import { Folded } from '../../../people/folded';
import { Library, pack, type Packed } from '../../../people/library';
import type { Fine } from '../../../people/models/paint';
import type { Shape } from '../../../people/models/shape';
import { B } from '../../../people/motion/bones';
import { MODELS } from '../../../people/pieces';
import { between, chance, pick } from '../../../people/random';
import { SHIRTS } from '../../plan/things';
import { REFEREE } from '../play/game';
import { socks } from './socks';
import { card, flag, fork } from './tools';

/** Pieces nobody else in the city has. */
const OWN: Record<string, (fine: Fine) => Shape> = { socks, flag, fork, card };

/** What the shader paints on a shirt: plain, stripes and numbers of the teams, a keeper, a tracksuit. */
export const KIT = { plain: 0, home: 1, guest: 2, keeper: 3, referee: 4, track: 5 } as const;

export type Look = {
	/** Height as a share of 1.76 m. */
	scale: number;
	seed: number;
	build: number;
	head: number;
	/** skin, hair, top, bottom, shoe, socks, bag, accent */
	colours: number[];
	pieces: string[];
	kit: number;
	number: number;
	gloves: boolean;
};

/** Boots come in every colour that can be seen from the last row. */
const BOOTS = [0xf2f2ee, 0x16171a, 0xd8f03c, 0xff5a2a, 0x35c4e8, 0xe8e6df, 0xf0406a, 0x1c1e22];
const HAIR = [0, 1, 1, 2, 3, 4];

/** A seed for which the city's shader leaves a shirt plain: no prints, buttons or creases. */
function plainSeed(n: number): number {
	const part = (v: number) => v - Math.floor(v);
	for (let k = 0; ; k++) {
		const s = chance(n * 77 + 5, k);
		const cloth = part(s * 13.7) > 0.64 && part(s * 41.7) > 0.5;
		if (cloth && part(s * 9.1) < 0.5 && part(s * 17.3) > 0.5) return s;
	}
}

function person(n: number, tall: number, strong: number): Look {
	const own = n * 7919 + 11;
	const skin = skinOf(own, 47);
	const dark = (skin >> 8) % 256 < 120;
	const build: Build = {
		shoulders: between(0.4, 2.2, chance(own, 21)) * strong,
		belly: 0,
		stoop: 0
	};
	return {
		...{ scale: tall / 1.77, seed: plainSeed(n), head: between(0.97, 1.02, chance(own, 23)) },
		build: packed(between(0.96, 1.05, chance(own, 6)) * (0.98 + 0.03 * strong), build),
		colours: [skin, hairColour(own, 43, chance(own, 27) < 0.07, dark), 0, 0, 0, 0, 0, 0],
		pieces: [
			`head-${pick([0, 1], chance(own, 25))}`.replace('head-0', 'head'),
			`hair-short-${pick(HAIR, chance(own, 26))}`.replace('-short-0', '-short')
		],
		...{ kit: KIT.plain, number: 0, gloves: false }
	};
}

/**
 * The home side's light blue as cloth: a tone deeper than the colour of the club, because high sun
 * on thin cloth and forty metres of air wash the club's own out to white.
 */
export const HOME = { ...SHIRTS.home, shirt: 0x4b9add, socks: 0x4b9add } as const;

/** Twenty-two players and the three officials, in the order of the simulation. */
export function playerLook(id: number, number: number): Look {
	const keeper = id % 11 === 0;
	const own = id * 7919 + 11;
	const back = id % 11 < 5;
	const official = id >= REFEREE;
	const tall = official
		? between(1.76, 1.86, chance(own, 4))
		: between(
				keeper ? 1.89 : back ? 1.79 : 1.7,
				keeper ? 1.95 : back ? 1.93 : 1.88,
				chance(own, 4)
			);
	const look = person(id, tall, official ? 0.4 : 1);
	const { guest, keepers, referee } = SHIRTS;
	const wear = id < 11 ? HOME : guest;
	const boot = official ? 0x141416 : pick(BOOTS, chance(own, 56));
	const set = (top: number, bottom: number, sock: number, kit: number) => {
		look.colours.splice(2, 6, top, bottom, boot, sock, 0xf4f4f0, 0xf4f4f0);
		look.kit = kit;
	};
	if (official) set(referee, 0x141417, 0x141417, KIT.referee);
	else if (keeper) {
		const shirt = keepers[id < 11 ? 0 : 1];
		set(shirt, 0x1b1c20, id < 11 ? shirt : 0x1b1c20, KIT.keeper);
		look.gloves = true;
	} else set(wear.shirt, wear.shorts, wear.socks, id < 11 ? KIT.home : KIT.guest);
	look.number = official ? 0 : number;
	look.pieces.push('shirt', 'shorts', 'socks', keeper ? 'long' : 'short');
	if (official) look.colours[7] = 0xf6d51f;
	if (id > REFEREE) look.pieces.push('flag');
	return look;
}

/** Whoever sits or stands beside the grass: 0 substitute, 1 coach, 2 ball boy, 3 groundsman. */
export function besideLook(n: number, team: 0 | 1, what: 0 | 1 | 2 | 3): Look {
	const look = person(200 + n, between(1.72, 1.9, chance(n, 9)), what === 0 ? 0.8 : 0.3);
	const [track, dark] = team ? [0x9c1424, 0x1c1c20] : [0x27507c, 0x1d2433];
	if (what === 2) {
		look.scale = between(0.86, 0.94, chance(n, 5));
		look.colours.splice(2, 6, 0xd9e23c, 0x1d2433, 0xe8e6df, 0x2a3a52, 0xffffff, 0xffffff);
		look.pieces.push('shirt', 'shorts', 'socks', 'short');
		return look;
	}
	if (what === 3) {
		look.colours.splice(2, 6, 0x3c5a3a, 0x3a3d3a, 0x2a241c, 0x808478, 0, 0xa9824f);
		look.pieces.push('shirt', 'trousers', 'long', 'fork');
		return look;
	}
	const coat = what === 1 && chance(n, 3) < 0.5;
	look.colours.splice(2, 6, coat ? 0x1a1b20 : track, dark, 0x15161a, 0xe8e6df, 0, 0);
	look.kit = coat ? KIT.plain : KIT.track;
	look.pieces.push(coat ? 'jacket' : 'puffer', 'trousers', coat ? 'long' : 'thick');
	return look;
}

/**
 * Right between the legs a point of the left leg may hang on the right thigh. Nobody sees that in a
 * stroll; in a stride it would be a strip of cloth from knee to knee, so every leg gets its own.
 */
function apart({ triangles, data }: Packed): Packed {
	const own = data.slice();
	let left = true;
	for (let t = 0; t < triangles; t++) {
		const corner = (k: number) => (t * 3 + k) * 8;
		const middle = (own[corner(0)]! + own[corner(1)]! + own[corner(2)]!) / 3;
		if (Math.abs(middle) > 0.03) left = middle < 0;
		const side = (bone: number) =>
			bone < B.thighL || bone > B.footR
				? bone
				: ((bone - B.thighL) % 3) + (left ? B.thighL : B.thighR);
		for (let k = 0; k < 3; k++) {
			// What measured skin knows of its place lies above the two bones and stays.
			const [bones, told] = [own[corner(k) + 5]! % 1024, Math.floor(own[corner(k) + 5]! / 1024)];
			own[corner(k) + 5] = side(bones % 32) + side(Math.floor(bones / 32)) * 32 + told * 1024;
		}
	}
	return new Folded(triangles, own);
}

/** The grades of a model, from within arm's reach to the far side of the ground. */
export type Grade = 0 | 1 | 2 | 3;

/** Only the clothes needed here, four times each: closest, fine, plain, small. */
export class Chest {
	readonly library = new Library();
	private readonly ids = new Map<string, number>();

	*fill(looks: readonly Look[]): Generator<void> {
		const names = new Set([...looks.flatMap((l) => l.pieces), 'card']);
		for (const name of names) {
			const first = this.library.pieces.length;
			this.ids.set(name, first);
			const own_ = OWN[name];
			if (own_) {
				for (const fine of ['closest', true, false, false] as Fine[]) {
					this.library.add(pack(own_(fine)));
					yield;
				}
				continue;
			}
			const model = MODELS.find((m) => m.name === name);
			if (!model) throw new Error(`nobody made a ${name}`);
			const legs = name === 'shorts' || name === 'trousers';
			const own = (made: Shape | Packed) => {
				const packed_ = 'data' in made ? made : pack(made);
				return this.library.add(legs ? apart(packed_) : packed_);
			};
			own(model.make(model.closest ? 'closest' : true));
			yield;
			own(model.make(true));
			yield;
			own(model.make(false));
			own(model.small?.() ?? model.make(false));
			yield;
		}
		const shade = MODELS.find((m) => m.name === 'shade')!;
		this.ids.set('shade', this.library.add(shade.make(true)));
	}
	piece(name: string, grade: Grade = 0) {
		return this.library.pieces[this.ids.get(name)! + grade]!;
	}
	get shade() {
		return this.library.pieces[this.ids.get('shade')!]!;
	}
}
