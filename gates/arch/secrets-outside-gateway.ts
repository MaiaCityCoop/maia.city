// One door to every secret. api/services/registry.ts declares each secret (ours and third
// parties', the API's and CI's) with the files allowed to use it. Counts:
//   - in api and src: a secret's environment variable named outside api/services (comments and
//     tests excepted; the local entry points api/dev.ts and api/local.ts may set up a local run);
//   - in scripts and mods: a secret's environment variable named by a file that is not one of its
//     owners (a CI job reads only the secrets it is registered for);
//   - credential(...) or requiredCredential(...) asked for a secret by a file that is not its owner;
//   - readEnv(...) called in api outside api/config.ts (the one environment reader).
// Ask the secret's owner for what you need, or register the secret with its owners. Must be 0.
import { SECRETS } from '../../api/services/registry';
import { files, report, text } from './lib';

const secrets: Record<string, { env: string; owners: readonly string[] }> = SECRETS;
const BY_ENV = new Map(Object.values(secrets).map((s) => [s.env, s]));
const ENV_NAME = new RegExp(`\\b(${[...BY_ENV.keys()].join('|')})\\b`, 'g');
const ASK = /\b(?:credential|requiredCredential)\(\s*['"](\w+)['"]/g;
const ENTRY = new Set(['api/dev.ts', 'api/local.ts']);

const found: string[] = [];
const flag = (f: string, line: number, what: string) => {
	found.push(`${f}:${line} ${what}.`);
};
for (const path of files('api', 'src', 'scripts', 'mods')) {
	if (!/\.(ts|tsx|svelte|mjs|sh)$/.test(path) || path.endsWith('.test.ts')) continue;
	if (path.startsWith('api/services/')) continue;
	const app = path.startsWith('api/') || path.startsWith('src/');
	text(path)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('#'))
				return;
			for (const [, name] of t.matchAll(ENV_NAME)) {
				const owners = BY_ENV.get(name)?.owners ?? [];
				if (app && !ENTRY.has(path))
					flag(path, i + 1, `names the secret ${name}: ask its owner, or credential() there`);
				else if (!app && !owners.includes(path))
					flag(
						path,
						i + 1,
						`names the secret ${name} but is not one of its owners (${owners.join(', ')}): register this file as an owner in api/services/registry.ts, or leave the secret to its owner`
					);
			}
			for (const m of t.matchAll(ASK)) {
				const owners = secrets[m[1]]?.owners;
				if (!owners?.includes(path))
					flag(
						path,
						i + 1,
						`asks for the secret '${m[1]}' but is not its owner (${owners?.join(', ') ?? 'not registered'}): go through the owner`
					);
			}
			if (app && /\breadEnv\(/.test(t) && path !== 'api/config.ts')
				flag(
					path,
					i + 1,
					'reads the environment directly: use config, or credential() for a secret'
				);
		});
}
report(found);
