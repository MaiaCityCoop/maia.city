// A timeline is made of leaves and composites: a shot is a shot, or another timeline that stands in
// its place with all it holds. Here a version is unfolded once, as it is loaded, so its programs and
// the page only ever see one film made of leaves.
import { type Data, type Link, linkKey, type Manifest } from '../../../api/shared';
import { linked } from './scene';

type Item = Data & { id: string };
type Shot = Item & { seconds?: number; timeline?: Link };
type Use = { id: string; program: Link };
type Film = Data & { shots: Shot[]; world?: Link };
/** What lies at a second of its film, or goes with something in it. */
const LAID = ['lines', 'sounds', 'lights', 'clips', 'pills'];
/** Programs over the picture: one that both name works once, for all of it. */
const SHARED = ['draws', 'says'];
/** What a film is set to, by name: which variant of what lies in it is meant. */
type Settings = Record<string, string>;
/** How a film is shown when it stands by itself. */
const OUTSIDE = ['form', 'shape', 'thumbnail', 'cover'];

const list = <T>(film: Film, name: string) => (film[name] ?? []) as T[];
const lasts = (shots: Shot[]) => shots.reduce((n, s) => n + (s.seconds ?? 0), 0);

/** Its items under names of their own, from where it stands. A second of the world stays one. */
function moved(items: Item[], under: string, from: number): Item[] {
	return items.map((item) => {
		const id = `${under}-${item.id}`;
		const to = Object.entries((item.to ?? {}) as Record<string, string | number>);
		if (!to.length) return { ...item, id, at: ((item.at as number | undefined) ?? 0) + from };
		const names = to.map(([what, v]) => [what, typeof v === 'string' ? `${under}-${v}` : v]);
		return { ...item, id, to: Object.fromEntries(names) };
	});
}

/** Its shots, together as long as it stands there: the last one takes what is left. */
function standing(shots: Shot[], under: string, seconds = lasts(shots)) {
	const left = seconds - lasts(shots.slice(0, -1));
	if (shots.length && left <= 0) throw new Error(`${under} is over before its last shot`);
	return shots.map((s, i) => ({
		...s,
		id: `${under}-${s.id}`,
		...(i === shots.length - 1 && { seconds: left })
	}));
}

/** Puts a film in the place of one of another's shots. */
function put(into: Film, part: Film, { id: under, seconds }: Shot) {
	if (part.world && (!into.world || linkKey(part.world) !== linkKey(into.world)))
		throw new Error(`${under} shows a world that the film it is in does not`);
	const from = lasts(into.shots);
	for (const name of LAID) {
		const all = [...list<Item>(into, name), ...moved(list(part, name), under, from)];
		if (all.length) into[name] = all;
	}
	for (const name of SHARED) {
		const own = list<Use>(into, name);
		const has = (use: Use) => own.some((o) => linkKey(o.program) === linkKey(use.program));
		const all = [...own, ...list<Use>(part, name).filter((use) => !has(use))];
		if (all.length) into[name] = all;
	}
	// What the film leaves open, such as a name on a table, the one in it may say.
	for (const [name, said] of Object.entries(part)) if (!OUTSIDE.includes(name)) into[name] ??= said;
	// So may it with each setting the film does not name.
	if (part.settings)
		into.settings = { ...(part.settings as Settings), ...(into.settings as Settings) };
	into.voices = { ...(part.voices as object), ...(into.voices as object) };
	into.shots.push(...standing(part.shots, under, seconds));
}

function leaves(m: Manifest, film: Film, inside: string[]): Film {
	if (!film.shots.some((s) => s.timeline)) return film;
	const all: Film = { ...film, shots: [] };
	for (const shot of film.shots) {
		if (!shot.timeline) {
			all.shots.push(shot);
			continue;
		}
		const key = linkKey(shot.timeline);
		const doc = linked(m, shot.timeline);
		if (inside.includes(key)) throw new Error(`${doc.title} holds itself`);
		put(all, leaves(m, doc.data as Film, [...inside, key]), shot);
	}
	return all;
}

/** Only what is meant with these settings: an item that says `when` is there with that one alone. */
function chosen(film: Film): Film {
	const set = (film.settings ?? {}) as Settings;
	const meant = ({ when }: Item) =>
		Object.entries((when ?? {}) as Settings).every(([name, is]) => set[name] === is);
	const left = LAID.filter((name) => !list<Item>(film, name).every(meant));
	if (!left.length) return film;
	return {
		...film,
		...Object.fromEntries(left.map((name) => [name, list<Item>(film, name).filter(meant)]))
	};
}

/** The version with its film unfolded; the very same one if there is nothing to unfold. */
export function unfolded(m: Manifest): Manifest {
	const root = m.docs[m.root];
	if (root.kind !== 'timeline') return m;
	const data = chosen(leaves(m, root.data as Film, [m.root]));
	if (data === root.data) return m;
	const film = { ...root, data };
	return { ...m, docs: { ...m.docs, [m.root]: film } };
}
