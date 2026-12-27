// Limits for things made of numbers and words. They are plain data as well, so a menu can turn them
// into sliders and a gate can hold a stranger's file against them without running anything.
export type Limits =
	| readonly [low: number, high: number]
	/** '#6d6257', as people write colours. */
	| 'colour'
	/** One line of text in any language, or of a shader, with nothing hidden in it. */
	| 'line'
	| { words: readonly string[] }
	| { list: Limits; least: number; most: number }
	| { [field: string]: Limits };

/** Letters, numbers and signs one can see; no marks that turn the text round or hide a part of it. */
const LINE = /^[\t \p{L}\p{M}\p{N}\p{P}\p{S}]{0,200}$/u;

/** Every way a thing leaves its limits; empty when it keeps them. */
export function outside(thing: unknown, limits: Limits, at = ''): string[] {
	const no = (what: string) => [`${at || 'the thing'} is ${short(thing)}, not ${what}`];
	if (limits === 'colour')
		return typeof thing === 'string' && /^#[0-9a-f]{6}$/.test(thing) ? [] : no('a colour');
	if (limits === 'line')
		return typeof thing === 'string' && LINE.test(thing) ? [] : no('a line of text');
	if (Array.isArray(limits)) {
		const [low, high] = limits as [number, number];
		return typeof thing === 'number' && thing >= low && thing <= high
			? []
			: no(`${low} to ${high}`);
	}
	// A field may be called `words` or `list` as well; what stands in it tells the two apart.
	const { words, list, least, most } = limits as Record<string, unknown>;
	if (Array.isArray(words) && typeof words[0] === 'string')
		return words.includes(thing) ? [] : no(words.join(' or '));
	if (list && typeof least === 'number') {
		if (!Array.isArray(thing) || thing.length < least || thing.length > (most as number))
			return no(`a list of ${least} to ${most}`);
		return thing.flatMap((one, i) => outside(one, list as Limits, `${at}[${i}]`));
	}
	if (typeof thing !== 'object' || !thing || Array.isArray(thing)) return no('a set of fields');
	const fields = limits as Record<string, Limits>;
	return [...new Set([...Object.keys(fields), ...Object.keys(thing)])].flatMap((name) => {
		const path = at ? `${at}.${name}` : name;
		if (!Object.hasOwn(fields, name)) return [`${path} is not asked for`];
		if (!Object.hasOwn(thing, name)) return [`${path} is missing`];
		return outside((thing as Record<string, unknown>)[name], fields[name]!, path);
	});
}

function short(thing: unknown): string {
	const text = JSON.stringify(thing) ?? 'nothing';
	return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}
