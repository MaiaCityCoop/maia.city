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
	clothes:
		'Damenmode,Herrenmode,Trachten,Loden,Strickwaren,Hemden,Brautmoden,Kindermode,Wäsche,Schneiderei,Stoffe,Sportmode,Mäntel,Mode',
	leather: 'Schuhe,Taschen,Lederwaren,Hüte & Mützen,Koffer',
	bread: 'Bäckerei,Konditorei,Brot & Semmeln,Pralinen',
	bottles: 'Weinhandlung,Drogerie,Apotheke,Parfümerie,Teehaus,Feinkost,Naturkost',
	books: 'Buchhandlung,Papeterie,Antiquariat,Spielwaren,Musikalien',
	jewels: 'Juwelier,Uhren,Goldschmied,Optik,Silberwaren,Porzellan',
	flowers: 'Blumen,Gärtnerei',
	room: 'Café,Wirtshaus,Weinstube,Friseur,Eisdiele'
};
export const NAMES = SHOWS.flatMap((show) =>
	TRADES[show].split(',').map((name) => ({ show, name }))
);
/** Where the names of each kind of window end, counted on. */
export const ENDS = SHOWS.map((show) => NAMES.findLastIndex((n) => n.show === show) + 1);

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

/** Writes name after name, white on black, into cells of `w` by `h`; returns how wide each came out. */
export function letter(pen: Pen, columns: number, w: number, h: number): number[] {
	return NAMES.map(({ name }, i) => {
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
