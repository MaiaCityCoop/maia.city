// I-185 (rule 46 of I-175): no deprecated API. Type-checks api and scripts with their own tsconfig
// and counts uses of a symbol or call signature whose declaration carries @deprecated (Node, Bun,
// TypeScript's lib, zod, Hono or our own code): what a library has marked for removal is what
// breaks on its next major. Use the replacement its @deprecated note names. Must be 0.
import ts from 'typescript';
import { scanTypes, type TypeRule } from './typed';

const deprecated = (s: ts.Symbol | ts.Signature | undefined) =>
	!!s?.getJsDocTags().some((t) => t.name === 'deprecated');

/** True when the identifier is the name a declaration gives (an import, a parameter), not a use. */
const names = (n: ts.Identifier) =>
	!!n.parent && 'name' in n.parent && (n.parent as { name?: ts.Node }).name === n;

export const deprecatedApis: TypeRule = () => {
	const seen = new Set<string>(); // api files may participate in both projects.
	return (n, checker, path) => {
		let what: string;
		if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
			if (!deprecated(checker.getResolvedSignature(n))) return;
			what = `this signature of ${n.expression.getText()}`;
		} else if (ts.isIdentifier(n) && !names(n)) {
			let sym = checker.getSymbolAtLocation(n);
			if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
			if (!deprecated(sym)) return;
			what = n.text;
		} else return;
		const { line } = n.getSourceFile().getLineAndCharacterOfPosition(n.getStart());
		const key = `${path}:${line + 1}`;
		if (seen.has(key)) return;
		seen.add(key);
		return `${key} uses ${what}, which is marked @deprecated: use the replacement its note names (rule 46, I-175).`;
	};
};

if (import.meta.main) console.log(scanTypes({ deprecatedApis }).deprecatedApis);
