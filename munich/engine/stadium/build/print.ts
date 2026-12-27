// Everything that is written or painted flat in the stadium, in one picture: boards of invented
// firms, names of gates, blocks and kiosks, the letters over the entrance, the striped base coats.
// The names of the two teams come from the plan.
import {
	CanvasTexture,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	type Texture
} from 'three';
import { TEAMS } from '../plan/things';
import type { V2 } from './form';

const [W, H, ROW] = [2048, 1024, 64];
const FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';

type Card = { name: string; back: string; ink: string; text?: string; wide: number; style?: Style };
type Style = 'plain' | 'sign' | 'italic' | 'band' | 'dot' | 'stripes' | 'price';

/** Firms nobody has heard of: a brewer, a baker, a roofer and their like. */
export const FIRMS = [
	'isarquell',
	'moosbauer',
	'giesinger-dach',
	'flusskiesel',
	'morgenrad',
	'alpenfunk',
	'hoflinger',
	'kranzl',
	'sonnbichl',
	'tegerwerk',
	'lindwurm-druck',
	'oberfoehr'
] as const;

const CARDS: readonly Card[] = [
	{ name: 'isarquell', text: 'ISARQUELL', back: '#0e4d92', ink: '#ffffff', wide: 8, style: 'dot' },
	{
		name: 'moosbauer',
		text: 'Moosbauer Brot',
		back: '#f2e6c8',
		ink: '#7a2d12',
		wide: 8,
		style: 'italic'
	},
	{ name: 'giesinger-dach', text: 'HOCHUFER DACHBAU', back: '#c9201d', ink: '#ffffff', wide: 8 },
	{
		name: 'flusskiesel',
		text: 'flusskiesel',
		back: '#f4f4f0',
		ink: '#1c6b57',
		wide: 8,
		style: 'dot'
	},
	{ name: 'morgenrad', text: 'MORGENRAD', back: '#f3c51b', ink: '#16181b', wide: 8, style: 'band' },
	{ name: 'alpenfunk', text: 'ALPENFUNK 101', back: '#141a26', ink: '#6fd0f0', wide: 8 },
	{
		name: 'hoflinger',
		text: 'Hoflinger Bräu',
		back: '#0c5a35',
		ink: '#f6e9b8',
		wide: 8,
		style: 'italic'
	},
	{ name: 'kranzl', text: 'KRANZL WURST', back: '#ffffff', ink: '#c2151b', wide: 8, style: 'band' },
	{
		name: 'sonnbichl',
		text: 'Sonnbichl Bank',
		back: '#e8edf2',
		ink: '#123a73',
		wide: 8,
		style: 'dot'
	},
	{ name: 'tegerwerk', text: 'TEGERWERK', back: '#3a3f45', ink: '#f3f3f0', wide: 8 },
	{ name: 'lindwurm-druck', text: 'LINDWURM DRUCK', back: '#ffffff', ink: '#15181c', wide: 8 },
	{
		name: 'oberfoehr',
		text: 'Oberföhr Strom',
		back: '#7fb4e2',
		ink: '#ffffff',
		wide: 8,
		style: 'italic'
	},
	{
		name: 'STADION',
		text: 'STÄDT. STADION AN DER GRÜNWALDERSTR.',
		back: '',
		ink: '#26282b',
		wide: 16,
		style: 'sign'
	},
	{ name: 'KASSE in black', text: 'KASSE', back: '', ink: '#2f3134', wide: 4, style: 'sign' },
	{ name: 'KASSE', text: 'KASSE', back: '#20547f', ink: '#ffffff', wide: 4 },
	{ name: 'wurst', text: 'WURSTKUCHL', back: '#f2ead6', ink: '#8c1c13', wide: 8, style: 'italic' },
	{ name: 'getraenke', text: 'BIER · LIMO · BREZN', back: '#1f4f7c', ink: '#ffffff', wide: 8 },
	{ name: 'WC', text: 'WC', back: '#20547f', ink: '#ffffff', wide: 2 },
	...['NORD', 'OST', 'SÜD I', 'SÜD II', 'WEST', 'NORDWEST', 'VIP'].map((name) => ({
		...{ name: `gate ${name}`, text: name === 'VIP' ? 'MANNSCHAFTEN' : `EINGANG ${name}` },
		...{ back: '#20547f', ink: '#ffffff', wide: 6 }
	})),
	...[...'ABCDELMNOPQGHJ', 'F1', 'F2'].map((name) => ({
		...{ name: `block ${name}`, text: name, back: '#f4f4f0', ink: '#14406b', wide: 1 }
	})),
	...(
		[
			['derby', 'DAS DERBY', '#e4e0d2', '#1b2530'],
			['home', TEAMS.home, '#7fb4e2', '#ffffff'],
			['guest', TEAMS.guest, '#c8102e', '#ffffff'],
			['early', 'HEUTE 14.00', '#e4e0d2', '#1b2530'],
			['late', 'HEUTE 19.30', '#1b2530', '#f3c51b']
		] as const
	).map(([name, text, back, ink]) => ({ name: `bill ${name}`, text, back, ink, wide: 4 })),
	{ name: 'stripes', back: '#ffffff', ink: '#7fb4e2', wide: 8, style: 'stripes' },
	{ name: 'price', back: '#1c211f', ink: '#e9e6da', wide: 2, style: 'price' },
	{ name: 'exit', text: 'AUSGANG', back: '#0d6b3c', ink: '#ffffff', wide: 4 }
];

type Laid = Card & { x: number; y: number };
const laid = ((): Map<string, Laid> => {
	const out = new Map<string, Laid>();
	let [x, y] = [0, 0];
	for (const card of [...CARDS].sort((a, b) => b.wide - a.wide)) {
		if (x + card.wide * ROW > W) [x, y] = [0, y + ROW];
		out.set(card.name, { ...card, x, y });
		x += card.wide * ROW;
	}
	return out;
})();

/** Corners of a card in the picture, from its lower left, a hair inside its rim. */
export function cardOf(name: string): V2[] {
	const c = laid.get(name);
	if (!c) throw new Error(`no card ${name}`);
	const e = 1.5;
	const [u0, u1] = [(c.x + e) / W, (c.x + c.wide * ROW - e) / W];
	const [v0, v1] = [1 - (c.y + ROW - e) / H, 1 - (c.y + e) / H];
	return [
		[u0, v0],
		[u1, v0],
		[u1, v1],
		[u0, v1]
	];
}
/** How many times wider than high a card is. */
export const shapeOf = (name: string): number => laid.get(name)!.wide;

function draw(pen: CanvasRenderingContext2D, c: Laid): void {
	const [w, h] = [c.wide * ROW, ROW];
	pen.save();
	pen.translate(c.x, c.y);
	pen.beginPath();
	pen.rect(0, 0, w, h);
	pen.clip();
	// Letters painted straight on a wall have nothing behind them.
	if (c.back) {
		pen.fillStyle = c.back;
		pen.fillRect(0, 0, w, h);
	}
	pen.fillStyle = c.ink;
	if (c.style === 'stripes') for (let i = 0; i < c.wide; i += 2) pen.fillRect(i * ROW, 0, ROW, h);
	if (c.style === 'band') pen.fillRect(0, h * 0.84, w, h * 0.16);
	if (c.style === 'dot') {
		pen.beginPath();
		pen.arc(h * 0.62, h / 2, h * 0.28, 0, Math.PI * 2);
		pen.arc(h * 0.86, h / 2, h * 0.17, 0, Math.PI * 2);
		pen.fill();
	}
	if (c.style === 'price')
		for (let i = 0; i < 5; i++) {
			pen.fillRect(8, 8 + i * 11, 44 + ((i * 17) % 26), 4);
			pen.fillRect(w - 26, 8 + i * 11, 18, 4);
		}
	if (c.text) {
		const from = c.style === 'dot' ? h * 1.2 : 0;
		pen.font = `${c.style === 'italic' ? 'italic ' : ''}800 ${h * (c.style === 'sign' ? 1.16 : 0.72)}px ${FONT}`;
		pen.textAlign = 'center';
		pen.textBaseline = 'middle';
		const long = pen.measureText(c.text).width;
		const room = w - from - 14;
		pen.translate(from + (w - from) / 2, h * (c.style === 'band' ? 0.45 : 0.54));
		pen.scale(Math.min(room / long, 1.15), 1);
		pen.fillText(c.text, 0, 0);
	}
	pen.restore();
}

export function printed(): Texture {
	if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [W, H];
	const pen = canvas.getContext('2d')!;
	for (const c of laid.values()) draw(pen, c);
	const texture = new CanvasTexture(canvas);
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.anisotropy = 8;
	return texture;
}
