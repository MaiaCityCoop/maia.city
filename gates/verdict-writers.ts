// G-4: historical verdicts and baselines have no application writer.
import { files, report, text } from './arch/lib';

const writes =
	/\b(?:insert\s+into|update|delete\s+from|truncate(?:\s+table)?)\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?"?(?:verdict|baseline)\b/gi;
const findings: string[] = [];
for (const root of ['api', 'src', 'scripts', 'delivery', 'db/seed.sql']) {
	const inputs = files(root).filter((path) => /\.(?:[cm]?[jt]sx?|svelte|sql)$/.test(path));
	if (!inputs.length) throw Error(`No source inputs under ${root}`);
	for (const path of inputs)
		for (const match of text(path).matchAll(writes)) findings.push(`${path}: ${match[0]}`);
}
report(findings);
