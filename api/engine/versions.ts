// Version control for everything the engine shows, on Loro's own primitives and nothing beside
// them: one Loro document holds the whole graph of one thing's versions; a version is one commit
// in it (its id `counter@peer`), a branch is a name for a version (kept in Postgres). Reading is
// forkAt, comparing diff, going back revertTo, history travelChangeAncestors, and merging what
// Loro does by itself. What Loro does not know is here: which changes a person should look at
// (conflicts), and that a commit gets its own peer, so that its id also says who made it.
import { LoroDoc, LoroText, type OpId, type PeerID, VersionVector } from 'loro-crdt/base64';
import type { Content } from '../shared/engine';
import { write } from './write';

const VERSION = /^(\d{1,10})@(\d{1,20})$/;
export const isVersion = (at: string) => VERSION.test(at);
const idOf = (version: string): OpId => {
	const [, counter, peer] = VERSION.exec(version)!;
	return { counter: Number(counter), peer: peer as PeerID };
};
const nameOf = (id: OpId) => `${id.counter}@${id.peer}`;

/** Every update of a document as one graph. Nothing is shown from it: a version is forked off. */
export function open(updates: Uint8Array[]): LoroDoc {
	const doc = new LoroDoc();
	doc.detach();
	if (updates.length) doc.importBatch(updates);
	return doc;
}

export const has = (doc: LoroDoc, version: string) => {
	const { peer, counter } = idOf(version);
	return (doc.oplogVersion().toJSON().get(peer) ?? 0) > counter;
};

/** The document as it was at these versions, merged where there are several. */
export const fork = (doc: LoroDoc, ...versions: string[]) =>
	doc.forkAt(doc.vvToFrontiers(doc.frontiersToVV(versions.map(idOf))));

export const content = (doc: LoroDoc): Content => {
	const { data = {}, files = {} } = doc.toJSON() as Partial<Content>;
	return { data, files };
};
export const contentAt = (doc: LoroDoc, version: string) => content(fork(doc, version));

export type Edit = {
	files?: Record<string, string | null>;
	data?: Content['data'];
	set?: { path: string; value?: unknown }[];
};
export type Made = { version: string; peer: string; update: Uint8Array };

/** Commits what `change` does to a fork, as a version of its own; null when it changed nothing. */
function commit(doc: LoroDoc, on: LoroDoc, message: string, change: (k: LoroDoc) => void) {
	on.setPeerId(crypto.getRandomValues(new BigUint64Array(1))[0]);
	const before = doc.oplogVersion();
	change(on);
	on.commit({ message, timestamp: Math.floor(Date.now() / 1000) });
	const own = on.oplogVersion().toJSON().get(on.peerIdStr);
	if (!own) return null;
	const update = on.export({ mode: 'update', from: before });
	doc.import(update);
	return { version: nameOf({ peer: on.peerIdStr, counter: own - 1 }), peer: on.peerIdStr, update };
}

function apply(k: LoroDoc, e: Edit) {
	const files = k.getMap('files');
	for (const [path, text] of Object.entries(e.files ?? {})) {
		const now = files.get(path);
		if (text === null) files.delete(path);
		else if (now instanceof LoroText) now.update(text);
		else files.setContainer(path, new LoroText()).update(text);
	}
	if (e.data) write(k.getMap('data'), [], e.data);
	for (const s of e.set ?? []) write(k.getMap('data'), s.path.split('.'), s.value);
}

/** A new version on `version` (null: the first), or null when the edit changes nothing. */
export function edit(doc: LoroDoc, version: string | null, message: string, e: Edit): Made | null {
	const on = version ? fork(doc, version) : new LoroDoc();
	return commit(doc, on, message, (k) => apply(k, e));
}

/** The newest state that both versions hold. A history holds all it builds on, so for each peer
 * the shorter of the two stretches is the part they share. */
export function common(doc: LoroDoc, a: string, b: string): LoroDoc {
	const [x, y] = [a, b].map((v) => doc.frontiersToVV([idOf(v)]).toJSON());
	const both = new Map<PeerID, number>();
	for (const [peer, n] of x) if (y.has(peer)) both.set(peer, Math.min(n, y.get(peer)!));
	return doc.forkAt(doc.vvToFrontiers(new VersionVector(both)));
}

/** Whether all of `old` is already in `version`. */
export const holds = (doc: LoroDoc, version: string, old: string) => {
	const { peer, counter } = idOf(old);
	return (
		(doc
			.frontiersToVV([idOf(version)])
			.toJSON()
			.get(peer) ?? 0) > counter
	);
};

/** Both histories in one version; `fix` settles what they disagree about. */
export function merge(
	doc: LoroDoc,
	{ into, from, message, fix }: { into: string; from: string; message: string; fix?: Edit }
): Made {
	return commit(doc, fork(doc, into, from), message, (k) => {
		// A commit needs a change: this one says what came in.
		k.getMap('log').set('merged', from);
		apply(k, fix ?? {});
	})!;
}

/** A new version on `version` that holds what `to` held; null when it already does. */
export const revert = (doc: LoroDoc, version: string, to: string, message: string) =>
	commit(doc, fork(doc, version), message, (k) => k.revertTo([idOf(to)]));

export type Step = { version: string; peer: string; parents: string[]; message: string };
/** The versions that lead to `version`, newest first. */
export function history(doc: LoroDoc, version: string): Step[] {
	const steps: Step[] = [];
	doc.travelChangeAncestors([idOf(version)], (c) => {
		steps.push({
			version: nameOf({ peer: c.peer, counter: c.counter + c.length - 1 }),
			peer: c.peer,
			parents: c.deps.map(nameOf),
			message: c.message ?? ''
		});
		return true;
	});
	return steps;
}
