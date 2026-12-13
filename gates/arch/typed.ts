import { join, relative } from 'node:path';
import ts from 'typescript';

export type TypeRule = () => (
	node: ts.Node,
	checker: ts.TypeChecker,
	path: string
) => string | undefined;

// Share one Program per project within this call only. A new measurement gets
// fresh config, source files, checker and rule state even at the same path.
export function scanTypes<K extends string>(rules: Record<K, TypeRule>, root = process.cwd()) {
	const visitors = (Object.keys(rules) as K[]).map((key) => ({
		key,
		visit: rules[key](),
		count: 0
	}));
	for (const project of ['api/tsconfig.json', 'scripts/tsconfig.json']) {
		const config = join(root, project);
		const parsed = ts.getParsedCommandLineOfConfigFile(
			config,
			{},
			{
				...ts.sys,
				onUnRecoverableConfigFileDiagnostic: (d) => {
					throw new Error(String(d.messageText));
				}
			}
		);
		if (!parsed?.fileNames.length || parsed.errors.length)
			throw new Error(`Invalid project ${project}`);
		const program = ts.createProgram(parsed.fileNames, parsed.options);
		const checker = program.getTypeChecker();
		let checked = false;
		for (const sf of program.getSourceFiles()) {
			const path = relative(root, sf.fileName).replaceAll('\\', '/');
			if (sf.isDeclarationFile || !/^(api|scripts)\//.test(path) || path.endsWith('.test.ts'))
				continue;
			const visit = (n: ts.Node): void => {
				for (const rule of visitors) {
					const message = rule.visit(n, checker, path);
					if (message) {
						rule.count++;
						console.error(message);
					}
				}
				ts.forEachChild(n, visit);
			};
			visit(sf);
			checked = true;
		}
		if (!checked) throw new Error(`No source files for ${project}`);
	}
	return Object.fromEntries(visitors.map(({ key, count }) => [key, count])) as Record<K, number>;
}
