// The colour and the shine of everything a vehicle is made of, in the order of models/shape.ts.
import { Color, Vector4 } from 'three';
import { STUFF, type Stuff } from '../models/shape';

type Look = {
	colour: number;
	rough: number;
	metal?: number;
	/** Clear lacquer on top: 1 fresh car paint. */
	coat?: number;
};

const LOOKS: Record<Stuff, Look> = {
	paint: { colour: 0xffffff, rough: 0.42, metal: 0.25, coat: 1 },
	glass: { colour: 0x07090a, rough: 0.03, coat: 1 },
	plastic: { colour: 0x141516, rough: 0.55 },
	tyre: { colour: 0x111112, rough: 0.92 },
	rim: { colour: 0x9a9da1, rough: 0.3, metal: 0.85 },
	chrome: { colour: 0xc4c8cc, rough: 0.12, metal: 1 },
	headlight: { colour: 0xb9c0c6, rough: 0.1, metal: 0.55, coat: 1 },
	taillight: { colour: 0x5a0508, rough: 0.12, coat: 1 },
	left: { colour: 0x9c5a12, rough: 0.15, coat: 1 },
	right: { colour: 0x9c5a12, rough: 0.15, coat: 1 },
	plate: { colour: 0xffffff, rough: 0.45 },
	inside: { colour: 0x060606, rough: 0.8 },
	display: { colour: 0x080808, rough: 0.2, coat: 1 },
	white: { colour: 0xe6e8e8, rough: 0.35, coat: 1 },
	// The blue of the city's own trams and buses.
	blue: { colour: 0x0b4a94, rough: 0.35, coat: 1 },
	grey: { colour: 0x6a6f74, rough: 0.5, metal: 0.2 },
	skin: { colour: 0xc89272, rough: 0.6 },
	shirt: { colour: 0xffffff, rough: 0.9 },
	trousers: { colour: 0x23283a, rough: 0.9 },
	helmet: { colour: 0x2a2320, rough: 0.6 },
	leather: { colour: 0x15110f, rough: 0.6 },
	box: { colour: 0x33383c, rough: 0.6 },
	sign: { colour: 0xe8b400, rough: 0.4 },
	pane: { colour: 0x0a0d0f, rough: 0.05, coat: 1 },
	bellows: { colour: 0x1a1b1d, rough: 0.85 },
	steel: { colour: 0x4b4e52, rough: 0.45, metal: 0.7 },
	number: { colour: 0x080808, rough: 0.2, coat: 1 },
	reverse: { colour: 0xb0b2b2, rough: 0.2, coat: 1 }
};
export const KINDS_OF_STUFF = Object.keys(STUFF).length;

/** Two values per stuff for the shader: colour and roughness, then metal and lacquer. */
export function stuffTable(): { looks: Vector4[]; shines: Vector4[] } {
	const looks: Vector4[] = [];
	const shines: Vector4[] = [];
	const c = new Color();
	for (const name of Object.keys(STUFF) as Stuff[]) {
		const look = LOOKS[name];
		c.set(look.colour);
		looks[STUFF[name]] = new Vector4(c.r, c.g, c.b, look.rough);
		shines[STUFF[name]] = new Vector4(look.metal ?? 0, look.coat ?? 0, 0, 0);
	}
	return { looks, shines };
}

/** What Germans drive: mostly white, grey and black, a little blue and red. Shares of a hundred. */
const PAINTS: [number, number][] = [
	[0xdadcdc, 20],
	[0x8d9296, 14],
	[0x53585d, 17],
	[0x0c0d0f, 22],
	[0x17315c, 8],
	[0x3d6284, 4],
	[0x7a1014, 5],
	[0x3f4a42, 3],
	[0xa8a296, 3],
	[0x2b2320, 2],
	[0xb7bcc0, 2]
];
/** Light ivory, the colour German taxis have to have. */
export const IVORY = 0xd9cfa8;
export function paintOf(share: number): number {
	let left = share * 100;
	for (const [colour, part] of PAINTS) if ((left -= part) < 0) return colour;
	return 0x8d9296;
}

/** Jackets and shirts of people on bicycles. */
const CLOTHS = [
	0x1d2a3f, 0x5b6470, 0x8a1f24, 0xd8d3c8, 0x2f4a3a, 0xb98a3a, 0x16171a, 0x6e88a4, 0xc9551f, 0x3b2f4a
];
export const clothOf = (share: number) => CLOTHS[Math.floor(share * CLOTHS.length)]!;
