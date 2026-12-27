// Writes down where every material comes from, who made it, under which licence and how big it is.
import { lookOf, NAMES } from '../../engine/materials/names';
import { RECIPES } from './recipes';
import { SOURCES, type Source, type SourceName } from './sources';

const CC0 = '[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)';
const link = (s: Source) => `[${s.library}: ${s.title}](${s.page})`;

export function origins(): string {
	const rows = NAMES.map((name) => {
		const r = RECIPES[name];
		const from: Source = SOURCES[r.from];
		const more = r.grown === 'slabs' ? `, ${link(SOURCES.granite)}` : '';
		return `| ${name} | ${link(from)}${more} | ${from.author} | ${CC0} | ${lookOf(name).metres} m, ${r.size} | ${r.note ?? ''} |`;
	});
	const files = [...new Set(NAMES.map((n) => RECIPES[n].from).concat('granite' as SourceName))].map(
		(n) => `- ${SOURCES[n].title}: <${SOURCES[n].urls.colour}>`
	);
	return `# Where the photographed materials come from

Made by \`munich/bake/materials/\`; do not edit by hand, run \`bun munich/bake/materials/index.ts\`.

The city does not load these photographs. It draws surfaces grown by code from \`grown.bin\`; the
photographs are the pattern those were measured against, and stay in \`munich/.cache/\`.

Every photograph is CC0 1.0, free for any use without naming anyone. The libraries' own servers
were not reachable here, so the files were read from public copies on GitHub. The licence was read
in the copies themselves: the [LICENSE and README of zuujis-cc0](https://github.com/zuujis-cc0)
(Poly Haven, with each author) and the
[README of cc0-assets-cn](https://github.com/zhangjiashu210303/cc0-assets-cn) (Poly Haven and
ambientCG).

Each picture was taken down to even light, scaled to its size in metres and brought to the average
colour of the Munich surface. Those colours are the ones the city's buildings and streets already
use, or were chosen by eye from photographs; none was measured on site.

| Material | Photograph | Author | Licence | One repeat | What is not as in Munich |
| --- | --- | --- | --- | --- | --- |
${rows.join('\n')}

## The files read

${files.join('\n')}
`;
}
