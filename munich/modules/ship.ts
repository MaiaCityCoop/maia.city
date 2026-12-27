// Puts what games need beside a page that has no bundler of its own: the stand-alone page and the
// stage for one game. The worker is one script, QuickJS and the games are copied as they are.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Addresses } from './play';

const HERE = new URL('./', import.meta.url).pathname;

/** The script of the worker, as every page gets it. */
export async function playerText(): Promise<string> {
	const built = await Bun.build({
		entrypoints: [`${HERE}door/worker.ts`],
		target: 'browser',
		minify: true
	});
	if (!built.success) throw new AggregateError(built.logs, 'the worker of the games did not build');
	return built.outputs[0]!.text();
}
export const quickjsFile = () => Bun.resolveSync('@jitl/quickjs-wasmfile-release-sync/wasm', HERE);

type Files = Omit<Addresses, 'room'>;
export async function buildModules(out: string, { player, quickjs, games }: Files) {
	mkdirSync(dirname(`${out}/${player}`), { recursive: true });
	writeFileSync(`${out}/${player}`, await playerText());
	cpSync(quickjsFile(), `${out}/${quickjs}`);
	for (const [name, file] of Object.entries(games))
		cpSync(
			`${HERE}../games/${name}/game.${file.endsWith('.wasm') ? 'wasm' : 'js'}`,
			`${out}/${file}`
		);
}
