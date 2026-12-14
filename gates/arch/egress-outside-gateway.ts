// I-191, read from the code by I-483: one way out to a third party. Counts, in api, every network
// call made around the transport in api/services/transport.ts: any use of the global fetch or
// WebSocket, however reached (globalThis['fetch'], (0, fetch), const { fetch: get } = globalThis
// and its calls, new globalThis.WebSocket), every load of node's http or https (import,
// export from, require(), import()) and every use of their request or get. Call egress(service, url, init) instead, and declare the
// service's hosts, timeout and retries in api/services/registry.ts. A client's own method named
// fetch (RedPill's attested connection, aci.fetch) is its transport and is not counted; a call of
// a bare name fetch counts whatever it is bound to. Loading a network client package (undici,
// node-fetch, ws, ...) counts too. A type test (instanceof WebSocket,
// typeof fetch), a comment or a string never counts. Must be 0.
import ts from 'typescript';
import { files, report } from './lib';
import { bare, each, imports, origins, parse, refs } from './parse';

const TRANSPORT = 'api/services/transport.ts';
const GLOBAL = /^(?:(?:globalThis|window|self|global)\.)+/;
const NETWORK = new Set(['fetch', 'WebSocket']);
/** Packages that are network clients of their own. */
const CLIENTS = new Set(['undici', 'node-fetch', 'cross-fetch', 'ws', 'isomorphic-ws']);
/** What an origin calls out with: the global fetch or WebSocket, or a client package's export. */
const network = (o: string) => {
	const g = o.replace(GLOBAL, '');
	if (NETWORK.has(g)) return g;
	const [mod, name] = o.split('#');
	if (name !== undefined && CLIENTS.has(mod!)) return `${mod}#${name}`;
	return undefined;
};
const NODE = new Set(['http', 'https', ...CLIENTS]);
/** A request through node's http or https, imported or not: https.request, http#get. */
const NODE_CALL = /^https?[.#](?:default\.)?(?:request|get)$/;

const found: string[] = [];
for (const path of files('api')) {
	if (!path.endsWith('.ts') || path.endsWith('.test.ts') || path === TRANSPORT) continue;
	const p = parse(path);
	const hit = (n: ts.Node, what: string) =>
		found.push(
			`${path}:${p.line(n)} calls ${what} around the transport: use egress(service, url, init) from api/services/transport.ts and declare the service in api/services/registry.ts (I-191).`
		);
	const seen = new Set<ts.Node>();
	const once = (n: ts.Node, what: string) => {
		if (!seen.has(n)) hit(n, what);
		seen.add(n);
	};
	for (const r of refs(p)) {
		const up = r.node.parent;
		const asType =
			(ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword) ||
			ts.isTypeOfExpression(up);
		if (asType) continue;
		const net = r.origins.map(network).find(Boolean);
		if (net) once(r.node, net);
		else if (r.origins.some((o) => NODE_CALL.test(o))) once(r.node, 'node http');
	}
	each(p, (n) => {
		// A call of fetch or new WebSocket by that name counts whatever the name is bound to, as the
		// line rule did; a shorthand { fetch } hands the global on.
		if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && ts.isIdentifier(bare(n.expression))) {
			const name = (bare(n.expression) as ts.Identifier).text;
			if (name === 'fetch' || (name === 'WebSocket' && ts.isNewExpression(n)))
				once(bare(n.expression), name);
		} else if (ts.isShorthandPropertyAssignment(n)) {
			const net = origins(p, n.name).map(network).find(Boolean);
			if (net) once(n, net);
		}
	});
	for (const i of imports(p)) if (NODE.has(i.module)) hit(i.node, `node ${i.module}`);
}
report(found);
