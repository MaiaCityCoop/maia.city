// Vite answers an import with ?url with the file's address.
declare module '*.bin?url' {
	const url: string;
	export default url;
}
