// What a thing costs, measured on the thing itself: it is built once, here, and its triangles and
// bytes are counted. A maker's word is not asked for. What only a graphics card can build has no
// cost here, and the library then says nothing instead of a guess.
import { type BufferGeometry, Mesh, Object3D, Scene } from 'three';
import type { Arrays } from '../../city/pack';
import { type Cost, type Facts, fit, type Slot } from '../../plugs/slot';
import { build, weigh, whole } from '../../plugs/slots/parts';
import { Plugs } from '../../plugs';
import { everywhere } from '../../plugs/choice';
import type { Kit } from '../../versions/version';
import { isRow, type Module } from './eyes';
import { asset, type Findings, land } from './stand';

type Say = (trouble: string) => void;
const round = ({ calls, triangles, mb }: Cost): Cost => ({
	calls,
	triangles: Math.round(triangles),
	mb: Number(mb.toPrecision(3))
});
const costOf = (geometry: BufferGeometry): Cost => {
	const cost = weigh(new Mesh(geometry));
	geometry.dispose();
	return cost;
};

/** Slots measure their own things; the same scale weighs every plug that is kept for them. */
function slotted(slots: readonly Slot<any>[], kept: Record<string, Facts>, say: Say): Findings {
	const out: Findings = {};
	const put = (id: string, slot: Slot<any>, key: string, thing: () => unknown) => {
		if (!slot.cost || !slot.name) return;
		try {
			out[id] = { cost: round(slot.cost(thing(), key)) };
		} catch (error) {
			say(`${id} has no cost: ${(error as Error).message.split('\n')[0]}`);
		}
	};
	for (const slot of slots)
		for (const key of Object.keys(slot.own)) {
			const place = `${slot.name}.${key}`;
			put(place, slot, key, () => slot.own[key]);
			for (const [path, facts] of Object.entries(kept))
				if (path.startsWith(`${place}/`))
					put(path.replace('/', '@'), slot, key, () => fit(slot, facts));
		}
	return out;
}

/** A thing that builds itself is built. Each kind of builder wants something else in its hand. */
async function moulded(modules: readonly Module[]): Promise<[string, () => Cost][]> {
	const height = land();
	const { Clay } = await import('../../engine/landmarks/kit/clay');
	const jobs: [string, () => Cost][] = [];
	for (const { out } of modules)
		for (const value of Object.values(out).flat()) {
			if (!isRow(value) || typeof value.name !== 'string') continue;
			if (typeof value.make === 'function' && 'reach' in value)
				jobs.push([
					`landmarks:${value.name}`,
					() => {
						const clay = new Clay(1);
						(value.make as (c: unknown, g: unknown) => void)(clay, height);
						return costOf(clay.geometry());
					}
				]);
		}
	const { BRIDGES } = await import('../../engine/riverside/bridges');
	const { mould, siteOf } = await import('../../engine/riverside/bridges/raise');
	for (const bridge of BRIDGES)
		jobs.push([`bridges:${bridge.name}`, () => costOf(mould(bridge, siteOf(bridge, height), 1))]);
	const { CATALOG } = await import('../../engine/people/catalog');
	for (const [kind, { make }] of Object.entries(CATALOG))
		jobs.push([
			`engine/people/catalog.ts/${kind}`,
			// They all share one draw call and one table of corners, so only triangles are its own.
			() => ({ calls: 0, triangles: make(true).triangles, mb: 0 })
		]);
	return jobs;
}

/** The kept whole parts, built from their own map data as the film does it. */
async function parts(kept: Record<string, Facts>, say: Say): Promise<Findings> {
	const out: Findings = {};
	const height = land();
	const files = new Map<string, Arrays>();
	const load = async (names: string[]): Promise<Kit> => {
		for (const name of names) {
			if (files.has(name)) continue;
			files.set(name, asset(`../versions/data/${name}`).arrays);
		}
		const data = Object.fromEntries(names.map((n) => [n.split('-')[0]!, files.get(n)!]));
		return { data, height, scene: new Scene() } as unknown as Kit;
	};
	const plugs = new Plugs(whole(), { say });
	for (const path of Object.keys(kept)) {
		const [part, name] = path.split('/') as [string, string];
		if (part.includes('.') || ['light', 'picture'].includes(part)) continue;
		try {
			const from = await plugs.open([everywhere({ [part]: name })]);
			const made = await from.make(...build(part, load));
			if (made?.object instanceof Object3D) out[`${part}@${name}`] = { cost: round(made.cost) };
			from.drop();
		} catch (error) {
			say(`${path} has no cost: ${(error as Error).message.split('\n')[0]}`);
		}
	}
	return out;
}

export async function measure(
	modules: readonly Module[],
	slots: readonly Slot<any>[],
	kept: Record<string, Facts>,
	say: Say = console.warn
): Promise<Findings> {
	const out = { ...(await parts(kept, say)), ...slotted(slots, kept, say) };
	for (const [id, job] of await moulded(modules))
		try {
			out[id] ??= { cost: round(job()) };
		} catch (error) {
			say(`${id} has no cost: ${(error as Error).message.split('\n')[0]}`);
		}
	return out;
}
