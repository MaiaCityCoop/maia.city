// Says whose bytes they are: goes through the city's own tree and asks three what it sent to the
// card for each part. Runs inside the page, like the book it reads.
import type {
	BufferAttribute,
	Material,
	Mesh,
	Object3D,
	Scene,
	Texture,
	WebGLRenderer
} from 'three';
import type { Book } from './card';

export type Share = {
	name: string;
	/** On the card right now. */
	textures: number;
	buffers: number;
	/** Arrays the page itself still holds for it, sent or not. */
	arrays: number;
	biggest: string[];
};

export function shares(book: Book, scene: Scene, renderer: WebGLRenderer): Share[] {
	const seen = new Set<object>();
	const isNew = (it: object) => !seen.has(it) && !!seen.add(it);
	const several = <T>(one: T | T[]): T[] => (Array.isArray(one) ? one : [one]);
	const picturesOf = (material: Material): Texture[] => {
		const known = renderer.properties.get(material) as {
			uniforms?: Record<string, { value: unknown }>;
		};
		const values = Object.values(known.uniforms ?? {}).flatMap(({ value }) => value);
		return [...Object.values(material), ...values].filter(
			(it) => !!(it as Texture | null)?.isTexture
		) as Texture[];
	};
	const sum = (root: Object3D): Share => {
		const share: Share = { name: root.name, textures: 0, buffers: 0, arrays: 0, biggest: [] };
		const big: [number, string][] = [];
		const array = (it: BufferAttribute | null | undefined, what: string) => {
			const from = (it as { data?: BufferAttribute } | null)?.data ?? it;
			if (!from?.array || !isNew(from)) return;
			const bytes = from.array.byteLength ?? 0;
			// What let go of its numbers did so when the card had them (render/once.ts).
			const { count = 0, itemSize = 0 } = it as BufferAttribute;
			const gone = bytes ? 0 : count * itemSize * from.array.BYTES_PER_ELEMENT;
			const sent = gone || (book.filled.get(from.array) ?? 0);
			share.arrays += bytes;
			share.buffers += sent;
			big.push([Math.max(sent, bytes), `${what}${sent ? '' : ' (not sent)'}`]);
		};
		root.traverse((o) => {
			const mesh = o as Mesh & {
				instanceMatrix?: BufferAttribute;
				instanceColor?: BufferAttribute;
			};
			if (!mesh.geometry || !mesh.material) return;
			const name = o.name || o.parent?.name || o.type;
			array(mesh.geometry.index, `${name} index`);
			for (const [key, it] of Object.entries(mesh.geometry.attributes))
				array(it as BufferAttribute, `${name} ${key}`);
			array(mesh.instanceMatrix, `${name} places`);
			array(mesh.instanceColor, `${name} colours`);
			for (const texture of several(mesh.material).flatMap(picturesOf)) {
				if (!isNew(texture)) continue;
				const own = renderer.properties.get(texture) as { __webglTexture?: object };
				const piece = own.__webglTexture && book.pieces.get(own.__webglTexture);
				const image = texture.image as { data?: ArrayBufferView | null } | undefined;
				share.arrays += image?.data?.byteLength ?? 0;
				if (!piece) continue;
				share.textures += piece.bytes;
				big.push([piece.bytes, `${texture.name || 'picture'} ${piece.what} for ${name}`]);
			}
		});
		share.biggest = big
			.filter(([bytes]) => bytes > 1e6)
			.sort((a, b) => b[0] - a[0])
			.slice(0, 12)
			.map(([bytes, what]) => `${(bytes / 1e6).toFixed(1)} ${what}`);
		return share;
	};
	return scene.children.map(sum).sort((a, b) => b.textures + b.buffers - a.textures - a.buffers);
}
