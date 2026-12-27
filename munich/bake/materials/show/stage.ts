// Shows materials on a wall and a ball, the former formula on the left and the photograph on the
// right, in the light of a clear afternoon. Runs in the browser; index.ts opens it.
import {
	BackSide,
	BoxGeometry,
	type BufferGeometry,
	DirectionalLight,
	Mesh,
	MeshStandardMaterial,
	NeutralToneMapping,
	PCFSoftShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Scene,
	ShaderMaterial,
	SphereGeometry,
	WebGLRenderer
} from 'three';
import {
	loadPhotos,
	material,
	type MaterialName,
	photos,
	type Use
} from '../../../engine/materials';
import { shared } from '../../../engine/surface';
import { formula } from './formula';

export type View = 'ball' | 'close' | 'far' | 'floor' | 'roof';
const canvas = document.createElement('canvas');
const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = NeutralToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;

/** A blue sky, pale at the horizon, over a grey ground. */
function sky() {
	const dome = new Mesh(
		new SphereGeometry(50, 32, 24),
		new ShaderMaterial({
			side: BackSide,
			vertexShader:
				'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: `varying vec3 d; void main() { float up = normalize(d).y;
				vec3 c = mix(vec3(0.85, 0.95, 1.05), vec3(0.18, 0.36, 0.75), pow(max(up, 0.0), 0.55));
				gl_FragColor = vec4(mix(c, vec3(0.3, 0.28, 0.25), smoothstep(0.02, -0.04, up)), 1.0); }`
		})
	);
	const around = new Scene();
	around.add(dome);
	return new PMREMGenerator(renderer).fromScene(around, 0, 0.1, 100).texture;
}
const environment = sky();

function inMetres(shape: BufferGeometry, wide: number, high: number): BufferGeometry {
	const uv = shape.getAttribute('uv');
	for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wide, uv.getY(i) * high);
	return shape;
}

type Made = { shape: BufferGeometry; round?: boolean; put: (m: Mesh) => void };
function shapes(view: View): Made[] {
	if (view === 'floor' || view === 'roof') {
		const tilt = view === 'floor' ? -Math.PI / 2 : -Math.PI / 4;
		return [
			{
				shape: inMetres(new PlaneGeometry(20, 40), 20, 40),
				put: (m) => {
					m.rotation.x = tilt;
					m.position.set(0, view === 'floor' ? 0 : -6, view === 'floor' ? -18 : -20);
				}
			}
		];
	}
	if (view === 'far')
		return [
			{
				shape: inMetres(new PlaneGeometry(24, 40), 24, 40),
				put: (m) => m.position.set(0, 14, -26)
			}
		];
	return [
		{ shape: inMetres(new PlaneGeometry(2.4, 3), 2.4, 3), put: (m) => m.position.set(0, 1.5, 0) },
		{
			shape: inMetres(new SphereGeometry(0.42, 64, 48), 2.64, 1.32),
			round: true,
			put: (m) => m.position.set(0.05, 1.12, 0.62)
		}
	];
}

/** Half of a picture: one material on its shapes, seen from where a person would stand. */
function half(name: MaterialName, view: View, photo: boolean, use: Use): Scene {
	const scene = new Scene();
	scene.environment = environment;
	const sun = new DirectionalLight(0xfff0dc, 3.4);
	sun.position.set(-3.2, 4.4, 4);
	if (view === 'far' || view === 'floor' || view === 'roof') sun.position.set(-6, 6, 3);
	sun.castShadow = view === 'ball' || view === 'close';
	sun.shadow.mapSize.set(1024, 1024);
	Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -2 });
	sun.shadow.normalBias = 0.01;
	scene.add(sun, sun.target);
	for (const { shape, round, put } of shapes(view)) {
		const made = photo
			? material(name, { ...use, map: round ? 'uv' : 'box', deep: !round && use.deep })
			: formula(name, shape, renderer);
		const mesh = new Mesh(shape, made);
		put(mesh);
		mesh.castShadow = mesh.receiveShadow = true;
		if (name === 'glassDirt' && photo) {
			const pane = new Mesh(shape, new MeshStandardMaterial({ color: 0x1b2226, roughness: 0.05 }));
			put(pane);
			pane.renderOrder = -1;
			scene.add(pane);
			mesh.position.z += 0.002;
		}
		scene.add(mesh);
	}
	if (view === 'ball' || view === 'close') {
		const floor = new Mesh(
			new BoxGeometry(6, 0.1, 6),
			new MeshStandardMaterial({ color: 0x8c8881, roughness: 0.9 })
		);
		floor.position.y = -0.05;
		floor.receiveShadow = true;
		scene.add(floor);
	}
	return scene;
}

function eye(view: View, aspect: number): PerspectiveCamera {
	const camera = new PerspectiveCamera(view === 'close' ? 30 : 42, aspect, 0.05, 200);
	if (view === 'ball') camera.position.set(0.1, 1.5, 3.3);
	if (view === 'close') camera.position.set(-0.9, 1.6, 1.3);
	if (view === 'far' || view === 'roof') camera.position.set(0, 1.7, 6);
	if (view === 'floor') camera.position.set(0, 1.65, 1);
	const aim = {
		ball: [0, 1.32, 0],
		close: [-0.5, 1.45, 0],
		far: [0, 9, -26],
		floor: [0, 0, -5],
		roof: [0, 3, -14]
	};
	camera.lookAt(...(aim[view] as [number, number, number]));
	return camera;
}

type Ask = {
	pack: string;
	names: MaterialName[];
	view: View;
	use: Use;
	wet: number;
	columns: number;
	wide: number;
};
async function show({ pack, names, view, use, wet, columns, wide }: Ask): Promise<string> {
	shared.uWet.value = wet;
	const [w, h] = [Math.floor(wide / columns), Math.round((wide / columns) * 0.62)];
	const sheet = document.createElement('canvas');
	sheet.width = wide;
	sheet.height = Math.ceil(names.length / columns) * h;
	const paper = sheet.getContext('2d')!;
	const side = Math.floor(w / 2) - 2;
	renderer.setSize(side, h);
	const camera = eye(view, side / h);
	await loadPhotos(renderer, pack);
	if (!photos.uShown.value[0]) throw new Error('the pictures did not arrive');
	names.forEach((name, i) => {
		const [x, y] = [(i % columns) * w, Math.floor(i / columns) * h];
		for (const photo of [false, true]) {
			renderer.render(half(name, view, photo, use), camera);
			paper.drawImage(canvas, x + (photo ? side + 1 : 0), y);
		}
		paper.font = '12px sans-serif';
		paper.fillStyle = '#000a';
		paper.fillRect(x, y, name.length * 7 + 8, 17);
		paper.fillStyle = '#fff';
		paper.fillText(name, x + 4, y + 12);
	});
	return sheet.toDataURL('image/png');
}
const about = () => {
	const gl = renderer.getContext();
	return { formats: gl.getSupportedExtensions()!.filter((e) => /compress/.test(e)) };
};
Object.assign(globalThis, { materials: { show, about } });
export type Door = { show: typeof show; about: typeof about };
