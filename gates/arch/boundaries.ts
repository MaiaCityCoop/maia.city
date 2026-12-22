// Module and layer boundaries are rules, not ratchets (rules 3 and 5, one
// measure, == 0). Two rows, each finding naming its file, line and what to do instead:
//   - module: a module is used through its index. Every folder under api is a module except the two
//     layers, ops (one file per op group, listed by ops/index.ts) and routes (one file per door,
//     mounted by api/index.ts). Counts imports (static, dynamic or type) of a module's other files
//     from outside that module, in api, src, scripts and mods. Export what others need from the
//     module's index.ts and import the folder.
//   - layer: the API is the lowest layer. Counts imports in api of files under src, mods or scripts,
//     which all build on it. Move the shared code into api (pure code the UI reads too goes in
//     api/shared) and let the higher layer import it from there.
import { dirname, join, normalize } from 'node:path';
import { files, report, text } from './lib';

const SPEC =
	/\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm;
const LAYERS = new Set(['ops', 'routes']);
const HIGHER = ['src/', 'mods/', 'scripts/'];

/** The module (folder under api) a path is inside of, and the rest of its path. */
const inModule = (path: string) => {
	const m = /^api\/([^/]+)\/(.+)$/.exec(path);
	return m && !LAYERS.has(m[1]) ? { name: m[1], rest: m[2] } : null;
};

/** Where an import points, as a path from the repository root ('' for a package). */
const target = (from: string, spec: string) =>
	spec.startsWith('$lib')
		? `src/lib${spec.slice(4)}`
		: spec.startsWith('.')
			? normalize(join(dirname(from), spec)).replaceAll('\\', '/')
			: '';

const found: string[] = [];
for (const path of files('api', 'src', 'scripts', 'mods')) {
	if (!/\.(ts|js|svelte)$/.test(path) || path.endsWith('.test.ts')) continue;
	const own = inModule(path)?.name;
	const isApi = path.startsWith('api/');
	text(path)
		.split('\n')
		.forEach((line, i) => {
			for (const m of line.matchAll(SPEC)) {
				const to = target(path, m[1] ?? m[2] ?? m[3]);
				if (!to) continue;
				if (isApi && HIGHER.some((h) => to.startsWith(h)))
					found.push(
						`layer: ${path}:${i + 1} imports ${to} from a higher layer: move the shared code into api (pure code the UI reads too into api/shared) and import it from there.`
					);
				const mod = inModule(to);
				if (!mod || mod.name === own || /^index(\.ts)?$/.test(mod.rest)) continue;
				found.push(
					`module: ${path}:${i + 1} reaches into api/${mod.name}/${mod.rest}: export it from api/${mod.name}/index.ts and import the module.`
				);
			}
		});
}
report(found);
