// Access is decided in one place: capabilities, denied unless granted (api/access).
// Counts access decisions made anywhere else under api/: each one is a rule that the single
// source of truth does not hold, and the place where "open by default" comes back.
//   - a principal's role compared in code: user.role, liveRole, op.role, role === 'admin';
//   - agent-or-person gating: a condition on user.agent;
//   - hand-written lists of op names (MAIA_OPS, CI_WORKFLOW_OPS, the billing runner's set);
//   - per-op exposure flags (mcp: false), which say who may see an op outside the grants;
//   - input-shape rules: a call's op compared to an op name or op family outside an op's own
//     code, the shape of api/maia-policy.ts's allowedShape, which let avenMAIA run intent.move
//     only to archived. Per-principal checks on an op's input are a second mechanism beside the
//     grants; what a principal may do is a capability, never a filter on the call.
// Seen 2026-12-09: five mechanisms side by side, 57 decisions. Must be 0 from the day it is active,
// not a ratchet: it lands with the change that moves every one of them into capabilities.
// This rule (admin, 2026-12-09: "avenMAIA shouldn't have some exception/position") removed the last
// one, maia-policy.ts, and added the input-shape rules: 7 on main before, 0 after, and stays 0.
import { files, text } from './lib';

const RULES: [string, RegExp][] = [
	[
		'role compared',
		/\b(?:user|op|now\??)\.(?:role|liveRole)\s*[!=]==|\brole\s*[!=]==\s*'(?:admin|traveler|citizen|ci)'/
	],
	[
		'agent gated',
		/\buser\.agent\b.*(?:&&|\|\||\)\s*(?:throw|return|\{|$))|\b(?:if|while)\s*\(.*\buser\.agent\b/
	],
	['op names listed', /new Set\(\[\s*'[a-z-]+\.[a-z.-]+'/],
	['exposure flag', /\bmcp\s*(?::\s*false|[!=]==\s*false)/],
	[
		'op input shaped',
		/\.op\??\s*[!=]==\s*'[a-z-]+\.[a-z_.-]+'|'[a-z-]+\.[a-z_.-]+'\s*[!=]==\s*\w+\??\.op\b/
	],
	['op family tested', /\bop\??\.startsWith\(\s*'[a-z-]+\./]
];
/** A multi-line `new Set([` whose first entry is an op name: MAIA_OPS's shape. */
const LISTED_ACROSS = /new Set\(\[\s*\n\s*'[a-z-]+\.[a-z.-]+'/g;

let count = 0;
const found: string[] = [];
for (const f of files('api')) {
	if (!f.endsWith('.ts') || f.startsWith('api/access/') || f.endsWith('.test.ts')) continue;
	const src = text(f);
	src.split('\n').forEach((line, i) => {
		const t = line.trim();
		if (t.startsWith('//') || t.startsWith('*')) return;
		for (const [what, re] of RULES)
			if (re.test(t)) {
				count++;
				found.push(`${f}:${i + 1} ${what}`);
				break;
			}
	});
	count += (src.match(LISTED_ACROSS) ?? []).length;
	for (const m of src.matchAll(LISTED_ACROSS)) found.push(`${f}@${m.index} op names listed`);
}
if (process.env.VERBOSE) console.error(found.join('\n'));
console.log(count);
