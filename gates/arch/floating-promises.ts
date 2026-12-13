// I-180 (rule 25 of I-175): no promise is left floating, so no failure goes unseen. Type-checks api
// and scripts with their own tsconfig and counts expression statements whose value is a promise that
// is neither awaited, returned, voided (void p, saying on purpose), nor handled (.catch(...),
// .then(ok, onRejected)). Await it, return it, handle its rejection, or mark it void with a reason.
// Must be 0.
import ts from 'typescript';
import { scanTypes, type TypeRule } from './typed';

const isPromise = (t: ts.Type): boolean =>
	t.isUnion() ? t.types.some(isPromise) : !!t.getProperty('then') && !!t.getProperty('catch');

/** A call that handles its own rejection: x.catch(f) or x.then(ok, onRejected). */
const handled = (e: ts.Expression) =>
	ts.isCallExpression(e) &&
	ts.isPropertyAccessExpression(e.expression) &&
	(e.expression.name.text === 'catch' ||
		(e.expression.name.text === 'then' && e.arguments.length >= 2));

export const floatingPromises: TypeRule = () => (n, checker, path) => {
	if (!ts.isExpressionStatement(n)) return;
	const e = n.expression;
	const call = ts.isCallExpression(e) || ts.isPropertyAccessExpression(e);
	if (!call || handled(e) || !isPromise(checker.getTypeAtLocation(e))) return;
	const { line } = n.getSourceFile().getLineAndCharacterOfPosition(n.getStart());
	return `${path}:${line + 1} leaves a promise floating: await it, return it, handle its rejection, or write void with a reason (rule 25, I-175).`;
};

if (import.meta.main) console.log(scanTypes({ floatingPromises }).floatingPromises);
