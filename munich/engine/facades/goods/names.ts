// The names over the shops: only the trade, never a name somebody bears. They stand in the order
// of what their windows show, so a shop's number tells its goods as well.
import type { Pen } from './pen';

/** What a window shows; the shader knows each by its place in this list. */
export const SHOWS = [
	'clothes',
	'leather',
	'bread',
	'bottles',
	'books',
	'jewels',
	'flowers',
	'room'
] as const;
export type Show = (typeof SHOWS)[number];
const TRADES: Record<Show, string> = {
	clothes: 'Damenmode,Herrenmode,Trachten,Loden,Strickwaren,Brautmoden,Kindermode,Schneiderei,Mode',
	leather: 'Schuhe,Taschen,Lederwaren,Hüte & Mützen,Koffer',
	bread: 'Bäckerei,Konditorei,Brot & Semmeln,Pralinen,Käse',
	bottles:
		'Weinhandlung,Teehaus,Feinkost,Naturkost,Honig,Gewürze,Säfte,Drogerie,Apotheke,Parfümerie',
	books: 'Buchhandlung,Papeterie,Antiquariat,Spielwaren,Musikalien',
	jewels: 'Juwelier,Uhren,Goldschmied,Optik,Silberwaren,Porzellan',
	flowers: 'Blumen,Obst & Gemüse,Gärtnerei',
	room: 'Café,Wirtshaus,Weinstube,Friseur,Eisdiele'
};
export const NAMES = SHOWS.flatMap((show) =>
	TRADES[show].split(',').map((name) => ({ show, name }))
);
/** Where the names of each kind of window end, counted on. */
export const ENDS = SHOWS.map((show) => NAMES.findLastIndex((n) => n.show === show) + 1);

/** What the stalls of a market sell: food and drink, and flowers and fruit. Two rows of the list. */
const row = (from: string, to: string) => {
	const at = (name: string) => NAMES.findIndex((n) => n.name === name);
	return { from: at(from), count: at(to) - at(from) + 1 };
};
export const STALLS = [row('Brot & Semmeln', 'Säfte'), row('Blumen', 'Obst & Gemüse')] as const;
/** The trade of stall number `id` of a row; five on, so that no two side by side sell the same. */
export function stallOf(first: number, id: number): number {
	const [food, green] = STALLS;
	const k = (first + id * 5) % (food.count + green.count);
	return k < food.count ? food.from + k : green.from + k - food.count;
}

type Hand = { font: string; size: number; space?: number; capitals?: boolean; wide?: number };
/** Every hand is a face, a weight and a way of setting it; no two read alike from across a street. */
const HANDS: Hand[] = [
	{
		font: '400 # "Didot", "Bodoni MT", "Playfair Display", "Liberation Serif", serif',
		size: 47,
		space: 7,
		capitals: true
	},
	{
		font: '700 # "Helvetica Neue", Arial, "Liberation Sans", sans-serif',
		size: 45,
		capitals: true,
		space: 2
	},
	{ font: 'italic 600 # Georgia, "Bitstream Charter", serif', size: 50 },
	{
		font: '300 # "Helvetica Neue", "Inter", "Segoe UI", Arial, sans-serif',
		size: 43,
		space: 11,
		capitals: true
	},
	{ font: '900 # "Arial Black", "Inter", Arial, sans-serif', size: 45, wide: 0.86 },
	{ font: '600 # Rockwell, "Caladea", "Courier New", serif', size: 48, capitals: true },
	{ font: '500 # "Futura", "Century Gothic", "Carlito", sans-serif', size: 53 },
	{ font: 'italic 400 # "Snell Roundhand", "Palatino", "FreeSerif", serif', size: 58, space: 1 },
	{ font: '700 # Georgia, "DejaVu Serif", serif', size: 40, capitals: true, space: 3 },
	{
		font: '800 # "Inter Display", "Segoe UI", Arial, sans-serif',
		size: 52,
		wide: 0.72,
		capitals: true,
		space: 1
	},
	{
		font: '400 # "Copperplate", "Liberation Serif", serif',
		size: 44,
		capitals: true,
		space: 4,
		wide: 1.12
	}
];

/** Trades that hide in the yards; their letters stand behind all others. */
export const YARDS = ['Schlosserei', 'Atelier', 'Druckerei', 'Zahnarzt im Hof'] as const;

/** Writes name after name, white on black, into cells of `w` by `h`; returns how wide each came out. */
export function letter(pen: Pen, columns: number, w: number, h: number): number[] {
	return [...NAMES, ...YARDS.map((name) => ({ name }))].map(({ name }, i) => {
		const hand = HANDS[(i * 7 + Math.floor(i / 5)) % HANDS.length]!;
		const text = hand.capitals ? name.toUpperCase() : name;
		pen.save();
		pen.beginPath();
		pen.rect((i % columns) * w, Math.floor(i / columns) * h, w, h);
		pen.clip();
		pen.translate((i % columns) * w + w / 2, Math.floor(i / columns) * h + h / 2 + 2);
		pen.font = hand.font.replace('#', `${hand.size}px`);
		if ('letterSpacing' in pen) pen.letterSpacing = `${hand.space ?? 0}px`;
		pen.textAlign = 'center';
		pen.textBaseline = 'middle';
		pen.fillStyle = '#fff';
		const long = pen.measureText(text).width * (hand.wide ?? 1);
		const fit = Math.min((w * 0.94) / long, 1);
		pen.scale((hand.wide ?? 1) * fit, fit);
		pen.fillText(text, (hand.space ?? 0) / 2, 0);
		pen.restore();
		return (long * fit) / w;
	});
}
