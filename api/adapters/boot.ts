// I-382: what a deployed process refuses to start without. Deployed means the Neon adapters: the
// function (api/fn.ts) and the migration or reset that open a real database (getAdapters). PGlite
// (dev, tests, CI) installs its own adapters and never comes here, so it keeps its localhost
// default, its test settings and its fakes. Names settings only; never a value.
import { polarProblems } from '../billing';
import { config, deployedProblems } from '../config';
import { credential, SECRETS, type SecretName } from '../services';

/** Each reason this process may not serve as a deployed environment; empty when it may. */
export function bootProblems(): string[] {
	const problems = [
		...deployedProblems(),
		...polarProblems(config.env === 'live' ? 'production' : 'sandbox')
	];
	if (config.env === 'live')
		for (const name of Object.keys(SECRETS) as SecretName[]) {
			const secret: { env: string; live?: 'required' } = SECRETS[name];
			if (secret.live === 'required' && !credential(name))
				problems.push(`${secret.env} is not set, and live needs it`);
		}
	return problems;
}

/** Throws, naming every missing or forbidden setting, unless this process may serve as deployed. */
export function assertDeployed() {
	const problems = bootProblems();
	if (problems.length) throw new Error(`Refusing to start: ${problems.join('; ')}`);
}
