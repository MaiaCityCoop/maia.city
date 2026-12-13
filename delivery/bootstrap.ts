import { createHash } from 'node:crypto';
import { gitBlobId } from '../api/gates/git-oid';
import { trustedCheckout } from './actions';
import { verifiedArtifact } from './artifact';
import { verifyOrigin } from './operator';

// Offline integrity check only. The reviewer supplies the archive pin independently
// after checking build provenance. Nothing here issues deployment authorization.
export function verifyBootstrap(
	root: string,
	reviewedMain: string,
	archive: string,
	expectedDigest: string
) {
	if (typeof expectedDigest !== 'string' || !/^[a-f0-9]{64}$/.test(expectedDigest))
		throw Error('Missing reviewed archive digest');
	const git = trustedCheckout(root, reviewedMain);
	verifyOrigin(git, reviewedMain);
	const { hash: artifact, files } = verifiedArtifact(archive, reviewedMain, expectedDigest);
	// The initial signer must be able to reach policy review without the board.
	if (!files.get('build/login/activate/index.html')?.length) throw Error('Missing activation page');
	const inputs = [
		'neon.ts',
		'api/jobs.ts',
		'package.json',
		'bun.lock',
		'db/seed.sql',
		'db/migrations'
	];
	const tree = git('ls-tree', '-rz', reviewedMain, '--', ...inputs);
	const remaining = new Set(
		[...files.keys()].filter((name) => inputs.includes(name) || name.startsWith('db/'))
	);
	for (const entry of tree.split('\0').filter(Boolean)) {
		const match = /^100644 blob ([0-9a-f]{40})\t(.+)$/.exec(entry);
		if (!match || !remaining.delete(match[2]) || gitBlobId(files.get(match[2])!) !== match[1])
			throw Error('Bootstrap input differs from reviewed main');
	}
	if (remaining.size) throw Error('Unexpected bootstrap input');
	const sha256 = (name: string) => createHash('sha256').update(files.get(name)!).digest('hex');
	return {
		runner: reviewedMain,
		artifact,
		bundle: sha256('dist/fn/index.mjs'),
		site: sha256('build/build-manifest.txt')
	};
}

if (import.meta.main) {
	if (process.argv.length !== 5)
		throw Error('Usage: bootstrap.ts <reviewed-main-sha> <release.tar> <archive-sha256>');
	const [, , main, archive, digest] = process.argv;
	console.log(JSON.stringify(verifyBootstrap(process.cwd(), main, archive, digest)));
}
