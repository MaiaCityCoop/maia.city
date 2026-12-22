// One way out to a third party. Counts, in api, every network call made around the transport
// in api/services/transport.ts: the global fetch (fetch(...) or globalThis.fetch(...)), node's http
// or https request, and new WebSocket. Call egress(service, url, init) instead, and declare the
// service's hosts, timeout and retries in api/services/registry.ts. A client's own method named
// fetch (RedPill's attested connection, aci.fetch) is its transport and is not counted. Must be 0.
import { files, report, text } from './lib';

const TRANSPORT = 'api/services/transport.ts';
const CALLS: [string, RegExp][] = [
	['fetch', /(?:^|[^\w.$])fetch\s*\(|\bglobalThis\.fetch\s*\(/],
	['node http', /\bhttps?\.(?:request|get)\s*\(|from\s+['"](?:node:)?https?['"]/],
	['WebSocket', /\bnew\s+WebSocket\s*\(/]
];

const found: string[] = [];
for (const path of files('api')) {
	if (!path.endsWith('.ts') || path.endsWith('.test.ts') || path === TRANSPORT) continue;
	text(path)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*')) return;
			for (const [what, re] of CALLS)
				if (re.test(t)) {
					found.push(
						`${path}:${i + 1} calls ${what} around the transport: use egress(service, url, init) from api/services/transport.ts and declare the service in api/services/registry.ts.`
					);
				}
		});
}
report(found);
