// Vite answers an import with ?url with the file's address.
declare module '*.bin?url' {
	const url: string;
	export default url;
}
declare module '@jitl/quickjs-wasmfile-release-sync/wasm?url' {
	const url: string;
	export default url;
}
declare module '*?worker&url' {
	const url: string;
	export default url;
}
declare module '*.script?url&no-inline' {
	const url: string;
	export default url;
}
declare module '*.wasm?url&no-inline' {
	const url: string;
	export default url;
}

/** All files of a folder at once, by their path; each `?url` answers with its address. */
interface ImportMeta {
	glob(
		files: string,
		how: { query: string; import: 'default'; eager: true }
	): Record<string, string>;
}
