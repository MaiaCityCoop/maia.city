// The glasses of a hall, all of them in four draw calls: beer with its foam and the glass around it
// for those within reach of an eye, one plain model behind them, and the plainest for thousands.
import {
	BufferAttribute,
	BufferGeometry,
	CustomBlending,
	DoubleSide,
	DynamicDrawUsage,
	FrontSide,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type IUniform,
	Mesh,
	MeshStandardMaterial,
	OneFactor,
	OneMinusSrcAlphaFactor,
	SrcAlphaFactor,
	ZeroFactor
} from 'three';
import { Mould, type V2, type V3 } from '../../../lake/seehaus/mould';
import { also } from '../../../lake/seehaus/skins';
import { graft } from '../../../people/graft';
import { weathered } from '../../../surface';
import { type HallLight, inHall } from '../hall/light';
import * as glsl from './glass.glsl';
import { MUG, SHADE } from './mug';

const { high, r, wall, foot } = MUG;
type Part = 0 | 1 | 2 | 3 | 4;
type Piece = { shape: Mould; part: Part; up?: (y: number) => number };

/** Joins pieces into one body and notes of every corner which part it is, and how far up in it. */
export function joined(pieces: readonly Piece[]): BufferGeometry {
	const [p, n, part, index]: number[][] = [[], [], [], []];
	for (const { shape, part: which, up } of pieces) {
		const first = p!.length / 3;
		p!.push(...shape.p);
		n!.push(...shape.n);
		for (let i = 1; i < shape.p.length; i += 3) part!.push(which, up ? up(shape.p[i]!) : 0);
		index!.push(...shape.index.map((i) => i + first));
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(p!), 3));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(n!), 3));
	g.setAttribute('aPart', new BufferAttribute(new Float32Array(part!), 2));
	g.setIndex(index!);
	return g;
}
/** Told one metre high; the shader brings it to where beer and foam end. */
const upright = (line: readonly V2[], sides: number) => new Mould().turned([0, 0, 0], line, sides);
export function beerShape(sides: number, rings: number): BufferGeometry {
	const inner = r - wall;
	const side: V2[] = [[inner * 0.9, 0]];
	for (let i = 1; i <= rings; i++) side.push([inner, i / rings]);
	const head: V2[] = [
		[inner * 1.005, 0],
		[inner * 1.01, 0.7]
	];
	for (const k of [0.96, 0.8, 0.55, 0.3, 0.001]) head.push([inner * k, 1]);
	return joined([
		{ shape: upright(side, sides), part: 0, up: (y) => y },
		{ shape: upright(head, sides), part: 1, up: (y) => y }
	]);
}
function handle(sides: number, steps: number): Mould {
	const bow: V3[] = [];
	const thick: number[] = [];
	for (let i = 0; i <= steps; i++) {
		const a = (i / steps) * Math.PI;
		bow.push([r - 0.004 + Math.sin(a) ** 0.55 * MUG.handle, 0.1 + Math.cos(a) * 0.066, 0]);
		thick.push(0.0085 + 0.002 * Math.cos(a) ** 2);
	}
	return new Mould().tube(bow, thick, sides);
}
export function shellShape(sides: number): BufferGeometry {
	const line: V2[] = [
		[0.001, 0.003],
		[r * 0.7, 0.001],
		[r * 0.97, 0],
		[r * 1.02, 0.006],
		[r, 0.02]
	];
	for (let i = 1; i <= 6; i++) line.push([r, 0.02 + i * 0.025]);
	line.push(
		[r * 1.005, high - 0.012],
		[r, high - 0.002],
		[r - wall * 0.5, high],
		[r - wall, high - 0.002]
	);
	line.push([r - wall, foot + 0.02], [r - wall - 0.004, foot], [0.001, foot]);
	const under: V2[] = [
		[SHADE, 0.0015],
		[r * 0.8, 0.0015]
	];
	return joined([
		{ shape: upright(line, sides), part: 2 },
		{ shape: handle(8, 12), part: 2 },
		{ shape: upright(under, sides), part: 3 }
	]);
}
/** Beer, foam, wall and handle at once, for whoever is further off than an arm; and the fewest
 * triangles that still shine like one, for the thousands behind. */
export function plainShape(tiny: boolean): BufferGeometry {
	const line: V2[] = tiny
		? [
				[r, 0],
				[r, high]
			]
		: [
				[r, 0],
				[r, foot],
				[r, high * 0.55],
				[r, high]
			];
	const lid: V2[] = [
		[r, tiny ? 1 : 0.5],
		[0.001, 1]
	];
	const sides = tiny ? 7 : 11;
	return joined([
		{ shape: upright(line, sides), part: 2 },
		{ shape: upright(lid, sides), part: 1, up: (y) => y },
		{ shape: handle(tiny ? 3 : 5, tiny ? 3 : 6), part: 4 }
	]);
}

/** Where a glass is: the ones of the guests; the walker's own has another (visit/mug.ts). */
export type Place = { name: string; head: string; body: string };
const PLACE: Place = { name: '', head: glsl.GLASS_VERTEX, body: glsl.GLASS_BODY };
export function beer(
	uniforms: Record<string, IUniform>,
	light: HallLight,
	far: boolean,
	place = PLACE
): MeshStandardMaterial {
	const m = weathered(
		new MeshStandardMaterial({ roughness: 0.16, side: far ? DoubleSide : FrontSide }),
		{
			...{ snow: false, soak: 0, head: glsl.BEER_HEAD, colour: glsl.BEER_COLOUR },
			rough: 'roughnessFactor = beerFoam > 0.5 ? 0.9 : 0.16;'
		}
	);
	graft(m, { ...place, name: `${place.name}litre ${far}`, uniforms });
	inHall(m, light);
	return afterHall(m, 'beer', glsl.BEER_LIGHT);
}
/** Something more once the hall has lit it. */
export function afterHall(
	m: MeshStandardMaterial,
	name: string,
	code: string
): MeshStandardMaterial {
	return also(m, name, (shader) => {
		const at = 'vec3 hallEye =';
		if (!shader.fragmentShader.includes(at))
			throw new Error('the hall lights things another way now');
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <aomap_fragment>',
			() => `#include <aomap_fragment>\n${code}`
		);
	});
}
export function shell(
	uniforms: Record<string, IUniform>,
	light: HallLight,
	place = PLACE
): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.05, transparent: true }), {
		...{ snow: false, soak: 0, head: glsl.BEER_HEAD, colour: glsl.SHELL_COLOUR }
	});
	graft(m, { ...place, name: `${place.name}litre glass`, uniforms, normal: glsl.SHELL_NORMAL });
	inHall(m, light);
	afterHall(m, 'shell', glsl.SHELL_LIGHT);
	m.depthWrite = false;
	// Lies over the picture, but leaves its alpha alone: that says how much is sunlight.
	m.blending = CustomBlending;
	m.blendSrc = SrcAlphaFactor;
	m.blendDst = OneMinusSrcAlphaFactor;
	m.blendSrcAlpha = ZeroFactor;
	m.blendDstAlpha = OneFactor;
	return m;
}

/** Which glasses are drawn, written anew in every frame into memory that is there. */
class Row {
	readonly at: InstancedBufferAttribute;
	count = 0;
	constructor(readonly most: number) {
		this.at = new InstancedBufferAttribute(new Float32Array(most * 2), 2);
		this.at.setUsage(DynamicDrawUsage);
	}
	put(who: number, kind: number): boolean {
		if (this.count >= this.most) return false;
		this.at.array[this.count * 2] = who;
		this.at.array[this.count++ * 2 + 1] = kind;
		return true;
	}
	mesh(shape: BufferGeometry, skin: MeshStandardMaterial): Mesh {
		const g = new InstancedBufferGeometry();
		g.setIndex(shape.index);
		for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
		g.setAttribute('aMug', this.at);
		const mesh = new Mesh(g, skin);
		mesh.frustumCulled = false;
		mesh.matrixAutoUpdate = false;
		return mesh;
	}
}

export class Glasses {
	readonly meshes: Mesh[];
	private readonly near = new Row(90);
	private readonly plain = new Row(700);
	private readonly far: Row;

	constructor(uniforms: Record<string, IUniform>, light: HallLight, most: number) {
		this.far = new Row(most);
		const cheap = beer(uniforms, light, true);
		const vessel = this.near.mesh(shellShape(40), shell(uniforms, light));
		vessel.renderOrder = 3;
		this.meshes = [
			this.near.mesh(beerShape(28, 6), beer(uniforms, light, false)),
			vessel,
			this.plain.mesh(plainShape(false), cheap),
			this.far.mesh(plainShape(true), cheap)
		];
	}
	begin(): void {
		this.near.count = this.plain.count = this.far.count = 0;
	}
	/** Near ones are of real glass; when there are too many of them, the rest is plain. */
	put(who: number, kind: number, off: number): void {
		if (off < 5.5 && this.near.put(who, kind)) return;
		if (off < 13 && this.plain.put(who, kind)) return;
		this.far.put(who, kind);
	}
	end(): void {
		const rows = [this.near, this.near, this.plain, this.far];
		this.meshes.forEach((mesh, i) => {
			const row = rows[i]!;
			(mesh.geometry as InstancedBufferGeometry).instanceCount = row.count;
			mesh.visible = row.count > 0;
		});
		for (const row of new Set(rows)) {
			row.at.clearUpdateRanges();
			row.at.addUpdateRange(0, row.count * 2);
			row.at.needsUpdate = true;
		}
	}
	get shown(): { near: number; plain: number; far: number } {
		return { near: this.near.count, plain: this.plain.count, far: this.far.count };
	}
	dispose(): void {
		for (const mesh of this.meshes) {
			mesh.geometry.dispose();
			(mesh.material as MeshStandardMaterial).dispose();
		}
	}
}
