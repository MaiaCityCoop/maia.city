// The JavaScript a page loads first: the scripts its HTML names as modulepreload. The
// first-load gate (gates/arch/first-load.ts) sums them for the built home page.

/** The modulepreload script paths a page's HTML names, relative to the build folder, once each. */
export function firstLoad(html: string): string[] {
	const tags = html.match(/<link\b[^>]*>/g) ?? [];
	const paths = tags
		.filter((t) => /\brel="modulepreload"/.test(t))
		.map((t) => t.match(/\bhref="(?:\.\/|\/)?([^"]+\.js)"/)?.[1])
		.filter((p): p is string => !!p);
	return [...new Set(paths)];
}
