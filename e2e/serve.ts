// Serves a built static app for e2e: tsx e2e/serve.ts <dir> <port>
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const [dir, port] = process.argv.slice(2);
const types: Record<string, string> = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.svg': 'image/svg+xml',
	'.json': 'application/json',
	'.wasm': 'application/wasm'
};
createServer(async (req, res) => {
	const path = normalize(decodeURIComponent(new URL(req.url!, 'http://x').pathname)).replace(
		/^(\.\.[/\\])+/,
		''
	);
	const file = join(dir, path.endsWith('/') ? `${path}index.html` : path);
	try {
		const body = await readFile(file);
		res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
		res.end(body);
	} catch {
		res.writeHead(200, { 'content-type': 'text/html' });
		res.end(await readFile(join(dir, 'index.html')));
	}
}).listen(Number(port), () => console.log(`serving ${dir} on :${port}`));
