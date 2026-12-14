// Neon Function entry (built by scripts/build-fn.ts into dist/fn/index.mjs).
// Source maps make any crash in Neon's runtime show real file names and lines.
process.setSourceMapsEnabled?.(true);
// I-382: a deployed function refuses to start on a guess (no branch name, a test setting, a key
// live needs); the error names the setting.
(await import('./adapters')).assertDeployed();
const { app } = await import('./index');
// I-461: under a second name it answers only what the front door signed for exactly this version.
async function versionBehindDoor(commit: string | null, bundle: string | null) {
	const [{ behindDoor }, { ownDoorKey }] = await Promise.all([
		import('./door'),
		import('./adapters')
	]);
	if (!commit || !bundle) throw new Error('Refusing to start: a version must know what it is');
	return { fetch: behindDoor(ownDoorKey(), { commit, bundle }, (request) => app.fetch(request)) };
}
const { slot, commit, bundle } = (await import('./config')).config;
export default slot ? await versionBehindDoor(commit, bundle) : app;
