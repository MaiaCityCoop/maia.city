// The engine's documents as pure functions over their updates: versions, comparing, what each kind
// must say, and which compiler makes their programs. The ops (api/ops/engine.ts) keep them.
export { compare, conflicts } from './compare';
export { ASSETS, COMPILER, isProgram, RELEASE_URL, sourceHash } from './compiler';
export { checkKind, linksIn } from './kinds';
export * from './versions';
