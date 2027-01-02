// How wide the page's letters run, for where nothing can measure them: the server, which tries a
// face before anybody sees it. Figtree at weight 400, in hundredths of a letter's height, from the
// space to the tilde; a strong text runs about a thirtieth wider.
const WIDE = [
	...[25, 30, 32, 63, 56, 79, 64, 20, 35, 35, 48, 62, 23, 42, 21, 39, 64, 41, 56, 54, 62, 57, 57],
	...[54, 61, 57, 25, 26, 62, 62, 62, 50, 99, 68, 61, 72, 69, 59, 54, 76, 75, 27, 51, 61, 52, 85],
	...[77, 78, 58, 78, 63, 61, 55, 71, 69, 96, 61, 60, 64, 32, 39, 32, 55, 44, 22, 51, 59, 54, 59],
	...[55, 37, 59, 56, 23, 27, 48, 22, 85, 56, 58, 59, 58, 34, 47, 38, 56, 52, 78, 47, 53, 49, 38],
	...[26, 38, 57]
];
/** What a letter that is not in the table is taken for. */
const OTHER = 58;

/** How wide a text runs in letters 1 high. */
export function emsOf(text: string, weight = 400): number {
	let sum = 0;
	for (const letter of text) sum += WIDE[letter.charCodeAt(0) - 32] ?? OTHER;
	return (sum / 100) * (weight > 500 ? 1.03 : 1);
}

/** The text in lines no wider than `wide`; what is more than `most` lines ends in three dots. */
export function broken(text: string, most: number, wide: number, measure: (t: string) => number) {
	const lines: string[] = [];
	let line = '';
	for (const word of text.split(/\s+/)) {
		const more = line ? `${line} ${word}` : word;
		if (!line || measure(more) <= wide) line = more;
		else {
			lines.push(line);
			line = word;
		}
	}
	lines.push(line);
	const kept = lines.slice(0, Math.max(1, most));
	return kept.map((l, i) => {
		const cut = i === kept.length - 1 && lines.length > kept.length;
		if (!cut && measure(l) <= wide) return l;
		let end = l.length;
		while (end > 0 && measure(`${l.slice(0, end).trimEnd()}…`) > wide) end--;
		return `${l.slice(0, end).trimEnd()}…`;
	});
}
