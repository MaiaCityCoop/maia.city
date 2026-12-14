// I-191, read from the code by I-483: one way out to a third party. Counts, in api, every network
// call made around the transport in api/services/transport.ts: any use of the global fetch or
// WebSocket, however reached (globalThis['fetch'], (0, fetch), const { fetch: get } = globalThis
// and its calls, new globalThis.WebSocket), every load of node's http or https (import,
// export from, require(), import()) and every use of their request or get. Call egress(service, url, init) instead, and declare the
// service's hosts, timeout and retries in api/services/registry.ts. A client's own method named
// fetch (RedPill's attested connection, aci.fetch) is its transport and is not counted, nor is a
// local name that shadows fetch. A comment or a string never counts. Must be 0.
import ts from 'typescript';
import { files, report } from './lib';
import { imports, parse, refs } from './parse';

const TRANSPORT = 'api/services/transport.ts';
const GLOBAL = /^(?:(?:globalThis|window|self|global)\.)+/;
const NETWORK = new Set(['fetch', 'WebSocket']);
const NODE = new Set(['http', 'https']);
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
	for (const r of refs(p)) {
		const net = r.origins.map((o) => o.replace(GLOBAL, '')).find((o) => NETWORK.has(o));
		if (net) hit(r.node, net);
		else if (r.origins.some((o) => NODE_CALL.test(o))) hit(r.node, 'node http');
	}
	for (const i of imports(p)) if (NODE.has(i.module)) hit(i.node, `node ${i.module}`);
}
report(found);
