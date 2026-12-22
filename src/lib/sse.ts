// Server-sent events off a byte stream: feed it text as it arrives, in any pieces; it calls
// back once per complete event with its name and JSON payload. Comments (": ...") are skipped.
export function sseParser(onEvent: (event: string, data: unknown) => void) {
	let buf = '';
	return function push(text: string) {
		buf += text.replace(/\r\n/g, '\n');
		let cut: number;
		while ((cut = buf.indexOf('\n\n')) >= 0) {
			const block = buf.slice(0, cut);
			buf = buf.slice(cut + 2);
			const lines = block.split('\n').filter((l) => !l.startsWith(':'));
			if (!lines.length) continue;
			const event =
				lines
					.find((l) => l.startsWith('event:'))
					?.slice(6)
					.trim() ?? 'message';
			const data = lines
				.filter((l) => l.startsWith('data:'))
				.map((l) => l.slice(5).trimStart())
				.join('\n');
			onEvent(event, data ? JSON.parse(data) : null);
		}
	};
}
