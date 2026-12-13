// The only thing returned by the networkless build is an archive on stdout.
// Never unpack candidate files into the privileged runner's filesystem.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { LIVE_API_URL, LIVE_ORIGIN, LIVE_REALTIME_URL } from '../api/urls';
import { laneIds, laneRun, sandboxCommand, sandboxOn } from '../scripts/gate-sandbox';

// Same site manifest as the deployment job. Python's USTAR writer also works
// on hosts without GNU tar. No host paths, timestamps, owners or links.
export function archiveCommand(candidate: string): string[] {
	if (!/^[a-f0-9]{40}$/.test(candidate)) throw Error('Invalid candidate');
	return [
		'python3',
		'-I',
		'-c',
		String.raw`
import hashlib,io,sys,tarfile
from pathlib import Path
entries = {'candidate': (sys.argv[1]+'\n').encode(), 'build/.nojekyll': b''}
for root in ('dist/fn/index.mjs','api/migrate.mjs','api/jobs.ts','neon.ts','package.json','bun.lock','db/seed.sql','db/migrations','build'):
    p=Path(root)
    if p.is_symlink(): raise ValueError(root)
    for f in p.rglob('*') if p.is_dir() else [p]:
        if f.is_symlink(): raise ValueError(f)
        if f.is_dir(): continue
        if not f.is_file() or f.resolve()!=Path.cwd()/f: raise ValueError(f)
        entries[str(f)] = f.read_bytes()
for path in ('build/index.html','build/404.html','dist/fn/index.mjs','api/migrate.mjs'):
    if not entries[path]: raise ValueError(path)
for prefix in ('db/migrations/accounts/','db/migrations/env/'):
    if not any(k.startswith(prefix) and k.endswith('.sql') for k in entries): raise ValueError(prefix)
entries['build/build-manifest.txt']=''.join(
    hashlib.sha256(entries[k]).hexdigest()+'  ./'+k[6:]+'\n'
    for k in sorted(entries) if k.startswith('build/') and k!='build/build-manifest.txt'
).encode()
with tarfile.open(fileobj=sys.stdout.buffer,mode='w|',format=tarfile.USTAR_FORMAT) as out:
    for name in sorted(entries):
        info=tarfile.TarInfo(name)
        info.size=len(entries[name])
        out.addfile(info,io.BytesIO(entries[name]))
`,
		candidate
	];
}

export function buildRelease(ws: string, output: string, candidate: string): void {
	if (!sandboxOn() || process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
		throw Error('Isolated builder required');
	const command = [
		'sh',
		'-ec',
		`
 bun --no-env-file run build:fn >&2
 bun --no-env-file build api/migrate.ts --target=bun --outfile=api/migrate.mjs --external pg-native >&2
 bun --no-env-file run build >&2
 exec "$@"
 `,
		'package',
		...archiveCommand(candidate)
	];
	const lane = laneIds(0);
	const run = laneRun(lane, ws);
	try {
		const env = {
			...run.env,
			MAIA_COMMIT: candidate,
			PUBLIC_ENV_NAME: 'live',
			PUBLIC_API_URL: LIVE_API_URL,
			PUBLIC_AUTH_URL: LIVE_API_URL,
			PUBLIC_SIGNIN: 'passkey',
			PUBLIC_LIVE_APP_URL: LIVE_ORIGIN + '/',
			PUBLIC_REALTIME_URL: LIVE_REALTIME_URL
		};
		const [bin, ...args] = sandboxCommand(command, { lane, view: run.view, env });
		const result = spawnSync(bin, args, {
			cwd: ws,
			timeout: 240000,
			maxBuffer: 128 * 1024 * 1024,
			stdio: ['ignore', 'pipe', 'pipe']
		});
		if (result.status !== 0 || result.error || !result.stdout.length)
			throw Error('Release build failed');
		writeFileSync(output, result.stdout, { flag: 'wx' });
	} finally {
		run.done();
	}
}
