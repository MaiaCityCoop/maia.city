// I-209, I-349: Lean 4 checks the access proofs in gates/proofs/lean/. The toolchain is one pinned release,
// fetched once into a cache (CI keeps the cache keyed on the version) and checked against its
// SHA-256, the way scripts/tlc.ts keeps TLC.
//
//   bun scripts/lean.ts           builds gates/proofs/lean/; fails when a proof does not build or uses sorry
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** A released Lean, never a nightly: gates/proofs/lean/lean-toolchain names the same version. */
export const LEAN = {
	version: '4.19.0',
	url: 'https://github.com/leanprover/lean4/releases/download/v4.19.0/lean-4.19.0-linux.zip',
	sha256: '4e09ca16ff782f51f58b409e7bf983591a3fa17b85aa18d56feddca4398b7f29'
};

/** What `lake build` printed for a proof that does not hold yet: it counts as no proof. */
const SORRY = /declaration uses 'sorry'/;

/** 1 for a build that succeeded with no sorry, else 0. */
export const proofValue = (code: number, log: string) => (code === 0 && !SORRY.test(log) ? 1 : 0);

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** The pinned toolchain's bin directory from the cache, fetched and verified when missing. */
export async function toolchain(dir = process.env.LEAN_CACHE ?? join(homedir(), '.cache', 'lean')) {
	const bin = join(dir, `lean-${LEAN.version}-linux`, 'bin');
	if (existsSync(join(bin, 'lake'))) return bin;
	const res = await fetch(LEAN.url);
	if (!res.ok) throw new Error(`Lean ${LEAN.version}: ${res.status} from ${LEAN.url}`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (sha(bytes) !== LEAN.sha256) throw new Error(`Lean ${LEAN.version}: SHA-256 does not match`);
	mkdirSync(dir, { recursive: true });
	const zip = join(dir, `lean-${LEAN.version}.zip`);
	writeFileSync(zip, bytes);
	try {
		const u = Bun.spawnSync(['unzip', '-q', '-o', zip, '-d', dir]);
		if (u.exitCode !== 0) throw new Error(`Lean ${LEAN.version}: unzip failed: ${u.stderr}`);
	} finally {
		rmSync(zip, { force: true });
	}
	return bin;
}

if (import.meta.main) {
	const root = resolve(import.meta.dir, '..', 'gates', 'proofs', 'lean');
	const env = { ...process.env, PATH: `${await toolchain()}:${process.env.PATH ?? ''}` };
	const p = Bun.spawnSync(['lake', 'build'], { cwd: root, env, stdout: 'pipe', stderr: 'pipe' });
	const log = `${p.stdout}${p.stderr}`;
	if (proofValue(p.exitCode, log) !== 1) {
		console.log(log);
		console.log('::error::gates/proofs/lean/: the proofs do not build, or one uses sorry');
		process.exit(1);
	}
	console.log('ok   gates/proofs/lean/: every proof builds, none uses sorry');
}
