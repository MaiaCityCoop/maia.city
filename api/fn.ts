// Neon Function entry (built by scripts/build-fn.ts into dist/fn/index.mjs).
// Source maps make any crash in Neon's runtime show real file names and lines.
process.setSourceMapsEnabled?.(true);
// I-382: a deployed function refuses to start on a guess (no branch name, a test setting, a key
// live needs); the error names the setting.
(await import('./adapters')).assertDeployed();
const { app } = await import('./index');
export default app;
