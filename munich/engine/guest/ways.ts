// The streets around a place at the kerb: every lane one can come from within some hundred metres,
// and every lane one gets to from there, with the way. A car that stops for somebody may leave its
// own way for that, and joins the others wherever it fits.
import type { Plan } from '../traffic/network/plan';
import { hidden, type Route } from './route';

/**
 * A lane on the way, and the metres to where it begins, counted from the beginning of the first
 * lane of its route.
 */
export type Reach = { lane: number; at: number; route: Route };

const start = (lane: number): Reach => ({
	...{ lane, at: 0, route: { paths: [lane], from: [0], upto: 0 } }
});

/** Lanes reached from the beginning of lane `path`, itself included. */
export function onward(plan: Plan, path: number, use: number, most: number): Reach[] {
	const out: Reach[] = [start(path)];
	const seen = new Set([path]);
	const { leaving, net, lanes, paths } = plan;
	for (let k = 0; k < out.length; k++) {
		const { lane, at, route } = out[k]!;
		const end = at + paths.length[lane]!;
		if (end > most) continue;
		for (let q = leaving.from[lane]!; q < leaving.from[lane + 1]!; q++) {
			const id = leaving.items[q]!;
			const link = net.links[id]!;
			if (!(link.use & use) || seen.has(link.b) || hidden(plan, id + lanes)) continue;
			seen.add(link.b);
			const next = end + paths.length[id + lanes]!;
			const way = [...route.paths, id + lanes, link.b];
			out.push({
				lane: link.b,
				at: next,
				route: { paths: way, from: [...route.from, end, next], upto: 0 }
			});
		}
	}
	return out;
}

/** Lanes that lead to lane `path`; `at` is then the metres from their beginning to that of `path`. */
export function towards(plan: Plan, path: number, use: number, most: number): Reach[] {
	const out: Reach[] = [start(path)];
	const seen = new Set([path]);
	const { net, lanes, paths } = plan;
	for (let k = 0; k < out.length; k++) {
		const { lane, at, route } = out[k]!;
		if (at > most) continue;
		for (const id of entering(plan).get(lane) ?? []) {
			const link = net.links[id]!;
			if (!(link.use & use) || seen.has(link.a) || hidden(plan, id + lanes)) continue;
			seen.add(link.a);
			const first = paths.length[link.a]!;
			const more = first + paths.length[id + lanes]!;
			const from = [0, first, ...route.from.map((v) => v + more)];
			const way = [link.a, id + lanes, ...route.paths];
			out.push({ lane: link.a, at: at + more, route: { paths: way, from, upto: 0 } });
		}
	}
	return out;
}

const links = new WeakMap<Plan, Map<number, number[]>>();

/** The links that end in each lane. */
function entering(plan: Plan): Map<number, number[]> {
	let map = links.get(plan);
	if (map) return map;
	map = new Map();
	for (const { id, b } of plan.net.links) {
		const list = map.get(b);
		if (list) list.push(id);
		else map.set(b, [id]);
	}
	links.set(plan, map);
	return map;
}
