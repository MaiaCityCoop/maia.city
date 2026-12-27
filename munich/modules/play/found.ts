// What visitors have found: a game somebody plays to its end leaves one small thing, which is
// written on the page of the visit from then on. It stays on this device; nothing is sent anywhere.
const KEY = 'munich.found';
/** The game, and the thing in a few words. */
export type Find = { name: string; gift: string };

const shelf = (): Storage | undefined => {
	try {
		return globalThis.localStorage;
	} catch {
		return undefined;
	}
};
/** For a browser that keeps nothing: then it holds for this visit. */
let held: Find[] = [];
const told = new Set<() => void>();

export function found(): Find[] {
	try {
		const kept: unknown = JSON.parse(shelf()?.getItem(KEY) ?? '[]');
		const whole = (f: Find) => typeof f?.name === 'string' && typeof f.gift === 'string';
		if (Array.isArray(kept) && kept.length) held = kept.filter(whole);
	} catch {
		// Somebody else has written there: what this visit knows still holds.
	}
	return held;
}

export function keeps(name: string, gift?: string): void {
	const now = found();
	if (!gift || now.some((f) => f.name === name)) return;
	held = [...now, { name, gift }];
	try {
		shelf()?.setItem(KEY, JSON.stringify(held));
	} catch {
		// This browser keeps nothing.
	}
	for (const tell of told) tell();
}

/** Calls whenever something new is found, until the returned function is called. */
export function onFound(tell: () => void): () => void {
	told.add(tell);
	return () => told.delete(tell);
}
