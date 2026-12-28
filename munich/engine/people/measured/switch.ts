// The one switch that says which body the city shows: 'grown', every shape by formula as it always
// was, or 'measured', which asks for more memory and a stronger card. So a computer shows the
// measured ones; a phone, a tablet and the small cities (engine/pocket.ts) keep the grown ones and
// never fetch the others. The address sets it for one visit: ?people=measured or ?people=grown.
export type Body = 'grown' | 'measured';

/** What the browser says of the machine: matchMedia. */
type Asks = (query: string) => { matches: boolean };

/** What suits a visit. Tools and workers have no page to ask: they get the grown ones and say
 * themselves if they want the others. */
export function bodyFor(search: string, asks?: Asks): Body {
	const said = new URLSearchParams(search);
	const people = said.get('people');
	if (people === 'grown' || people === 'measured') return people;
	// A computer opens a small city only if its address says so (ui/stay/ladder.ts).
	const small = ['pocket', 'bare'].includes(said.get('rung') ?? '');
	return !small && asks?.('(pointer: fine)').matches ? 'measured' : 'grown';
}
let body = bodyFor(
	globalThis.location?.search ?? '',
	globalThis.matchMedia?.bind(globalThis) as Asks | undefined
);

export const bodyShown = (): Body => body;
/** For tests and tools, before the first wardrobe opens: every model is made once. */
export function showBody(which: Body): void {
	body = which;
}
