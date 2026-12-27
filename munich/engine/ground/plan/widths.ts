// How wide the carriageways are. Where the map says so, that wins; the big streets follow the
// lanes they really have; the rest follow the houses on both sides.
import type { Room } from './walls';

/** Lanes each way on the carriageways of the Altstadtring and the streets that feed it. */
const LANES: Record<string, number> = {
	Sonnenstraße: 3,
	'Karlsplatz (Stachus)': 3,
	Lenbachplatz: 3,
	Maximiliansplatz: 3,
	'Oskar-von-Miller-Ring': 3,
	'Von-der-Tann-Straße': 3,
	'Franz-Josef-Strauß-Ring': 3,
	'Karl-Scharnagl-Ring': 3,
	'Thomas-Wimmer-Ring': 3,
	Isartorplatz: 3,
	Zweibrückenstraße: 2,
	Frauenstraße: 2,
	Blumenstraße: 2,
	Lindwurmstraße: 2,
	Prinzregentenstraße: 3,
	Gabelsbergerstraße: 2,
	Maximilianstraße: 1,
	Ludwigstraße: 2,
	Erhardtstraße: 2,
	Steinsdorfstraße: 2
};
export const LANE = 3.2;
/** A lane, and the strip beside it where cars park or bikes ride. */
const SHOULDER = 0.6;

export type Asked = {
	kind: string;
	link: boolean;
	name: string;
	oneway: boolean;
	mapped: number | null;
	/** What the class alone suggests. */
	usual: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const BIG = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];

/** Lanes side by side on one carriageway, both ways together. */
export function lanesOf(asked: Pick<Asked, 'kind' | 'link' | 'name' | 'oneway'>): number {
	if (!BIG.includes(asked.kind)) return asked.oneway ? 1 : 2;
	if (asked.link) return 1;
	const each = LANES[asked.name] ?? (asked.kind === 'tertiary' ? 1 : asked.oneway ? 2 : 1);
	return asked.oneway ? each : each * 2;
}

/** Metres from kerb to kerb. */
export function widthOf(asked: Asked, room: Room): number {
	const { kind, usual, mapped } = asked;
	// Never into a wall: a kerb and a narrow pavement stay on the nearer side.
	const most = Math.max((room.side - 0.75) * 2, 2.4);
	if (mapped) return Math.min(mapped, most);
	if (BIG.includes(kind)) {
		const lanes = lanesOf(asked);
		const parked = lanes === 1 && !asked.link ? 2 : kind === 'tertiary' || lanes === 2 ? 1 : 0;
		return Math.min(lanes * LANE + SHOULDER + parked, most);
	}
	if (kind === 'residential' || kind === 'unclassified')
		return Math.min(Number.isFinite(room.gap) ? clamp(room.gap * 0.5, 3.2, 8.6) : usual, most);
	return Math.min(usual, most);
}
