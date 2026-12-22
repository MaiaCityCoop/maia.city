// I-178 (rule 20 of I-175): no credential is written into the repository. Every file git tracks
// (outside node_modules, lockfiles and binary assets) is read line by line for the shapes in
// ./credential-shapes.ts: private keys, cloud and GitHub keys,
// sk- and npg_ keys, Slack tokens, JWTs, passwords in URLs and named assignments of long values.
// Test files (*.test.ts) are left out: they hold made-up keys on purpose, to prove the refusal.
// Must be 0: read the value from the environment through api/config.ts, or a CI secret.
import { holdsSecret } from './credential-shapes';
import { report, text, tracked } from './lib';

const SKIP =
	/(^|\/)node_modules\/|\.lock$|-lock\.|\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|mp[34]|wasm)$|\.test\.ts$/;

const found: string[] = [];
for (const f of tracked().filter((f) => !SKIP.test(f))) {
	text(f)
		.split('\n')
		.forEach((line, i) => {
			if (holdsSecret(line))
				found.push(
					`${f}:${i + 1} looks like a credential: remove it, rotate it, and read it from the environment through api/config.ts (rule 20, I-175).`
				);
		});
}
report(found);
