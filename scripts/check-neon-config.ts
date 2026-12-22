// Validate neon.ts with Neon's own loader before merge. The schema check runs locally
// (no API key, no network): unset secrets are omitted, as in a metadata-only read, so CI
// needs none of the deploy's env, yet a missing `required`, a bad slug or an unknown key fails.
import { loadConfigFromFile } from '@neon/config';

/** Problems with the config at path; empty when it is valid. */
export async function checkNeonConfig(path: string): Promise<string[]> {
	try {
		await loadConfigFromFile({ path, unsetFunctionEnv: 'omit' });
		return [];
	} catch (e) {
		return [e instanceof Error ? e.message : String(e)];
	}
}

if (import.meta.main) {
	const problems = await checkNeonConfig(process.argv[2] ?? 'neon.ts');
	if (problems.length) {
		console.error(`neon.ts is invalid:\n${problems.join('\n')}`);
		process.exit(1);
	}
	console.log('neon.ts is valid');
}
