// Shaders are texts, and no tool that packs a script looks into them: their comments would travel to
// every visitor. They are taken out while the page is being built, here and in the app
// (vite.config.ts). What counts as a shader is marked in the source with /* glsl */.
const MARK = '/* glsl */ `';

/** Where the text ends that opens at `from`, one past its closing mark. */
function pastText(code: string, from: number): number {
	const mark = code[from]!;
	let i = from + 1;
	while (i < code.length && code[i] !== mark) {
		if (code[i] === '\\') i += 2;
		else if (mark === '`' && code.startsWith('${', i)) i = pastPut(code, i);
		else i++;
	}
	return i + 1;
}

/** Where a ${...} ends that opens at `from`, one past its brace. */
function pastPut(code: string, from: number): number {
	let i = from + 2;
	for (let open = 1; i < code.length; ) {
		const c = code[i]!;
		if (c === '`' || c === "'" || c === '"') {
			i = pastText(code, i);
			continue;
		}
		if (c === '{') open++;
		if (c === '}') open--;
		i++;
		if (!open) break;
	}
	return i;
}

/** The shader that begins at `from` without comments, and where it ends. Nothing else changes: who
 * cuts a shader at a piece of its code still finds that piece. */
function shader(code: string, from: number): { text: string; end: number } {
	let [text, i] = ['', from];
	while (i < code.length && code[i] !== '`') {
		const start = i;
		if (code.startsWith('//', i)) {
			while (i < code.length && code[i] !== '\n' && code[i] !== '`') i++;
			continue;
		}
		if (code.startsWith('/*', i)) {
			i = code.indexOf('*/', i) + 2;
			text += ' ';
			continue;
		}
		if (code.startsWith('${', i)) i = pastPut(code, i);
		else i += code[i] === '\\' ? 2 : 1;
		text += code.slice(start, i);
	}
	return { text, end: i };
}

/** A file of the city as it travels. */
export function leanShaders(code: string): string {
	let [out, done] = ['', 0];
	for (let at = code.indexOf(MARK); at >= 0; at = code.indexOf(MARK, done)) {
		const { text, end } = shader(code, at + MARK.length);
		out += code.slice(done, at + MARK.length) + text;
		done = end;
	}
	return out + code.slice(done);
}
