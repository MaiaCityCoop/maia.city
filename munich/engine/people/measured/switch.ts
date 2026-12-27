// The one switch that says which body the city shows: 'grown', every shape by formula as it always
// was, or 'measured'. The address sets it for one visit: ?people=measured or ?people=grown.
export type Body = 'grown' | 'measured';

export const SHOWN: Body = 'grown';

const asked = (): Body | null => {
	const said = new URLSearchParams(globalThis.location?.search ?? '').get('people');
	return said === 'grown' || said === 'measured' ? said : null;
};
let body: Body = asked() ?? SHOWN;

export const bodyShown = (): Body => body;
/** For tests and tools, before the first wardrobe opens: every model is made once. */
export function showBody(which: Body): void {
	body = which;
}
