// Where every photograph comes from. Both libraries give their scans away under CC0 1.0; their own
// servers are not reachable from everywhere, so the files are read from public copies on GitHub, at
// one fixed state each, and every file must match its fingerprint.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CACHE } from '../fetch';

const MAPS = ['colour', 'normal', 'rough', 'height'] as const;
export type MapName = (typeof MAPS)[number];
export type Source = {
	title: string;
	library: 'Poly Haven' | 'ambientCG';
	author: string;
	page: string;
	urls: Record<MapName, string>;
	/** The first 16 characters of each file's SHA-256, in the order of MAPS. */
	prints: string[];
};

const HAVEN = {
	asphalt: ['asphalt-and-bitumen', 'a6078abb83dd42a754203a3df95007e2735b0159'],
	brick2: ['brick-and-block-2', '013b5fb83ffbd348e47fc11a0f5b272fee5a1bf8'],
	brick3: ['brick-and-block-3', 'c38d10b5c39db4c05d5e9356cc899b528ff2219c'],
	brick4: ['brick-and-block-4', '8a842e1b081c61c9be1e8eab6fb79657f984efff'],
	concrete2: ['concrete-2', '649af73ea794f276f17806c7ba4a4cd8b3021fe4'],
	concrete3: ['concrete-3', '77cbdc6791c5789db615f15e0de32d5630d2612e'],
	ground2: ['ground-and-terrain-2', '55bd14aa239c929c780783d4d0209498db53572c'],
	stone: ['stone', '23c97006b0473a12d97188c5d9b05d098819091c'],
	stone2: ['stone-2', '58b6d0dc907e4e5f137801a59c2a12709a56b99d'],
	wood: ['wood', 'f05c7edfe1f7c7a88ede052ad82093f87498b760'],
	wood2: ['wood-2', 'a6394e320168c8dc6dd5b69386483dc3645e7da5']
} as const;

function haven(at: keyof typeof HAVEN, name: string, author: string, prints: string): Source {
	const [repo, commit] = HAVEN[at];
	const url = (kind: string) =>
		`https://raw.githubusercontent.com/zuujis-cc0/polyhaven-textures-${repo}/${commit}/${name}/2k/${name}_${kind}_2k.jpg`;
	return {
		title: name.replaceAll('_', ' '),
		library: 'Poly Haven',
		author,
		page: `https://polyhaven.com/a/${name}`,
		urls: { colour: url('diff'), normal: url('nor_gl'), rough: url('rough'), height: url('disp') },
		prints: prints.split(' ')
	};
}

const COPY = '334a5008608ff9bb7441bffa513c8830e35c48ec';
/** The second copy names its folders in Chinese: material, then its number. */
function copied(name: string, folder: string, prints: string, page?: string): Source {
	const last = folder.split('/').at(-1)!;
	const url = (kind: string) =>
		encodeURI(
			`https://raw.githubusercontent.com/zhangjiashu210303/cc0-assets-cn/${COPY}/贴图/${folder}/${last}_${kind}_1K.jpg`
		);
	return {
		title: name,
		library: page ? 'Poly Haven' : 'ambientCG',
		author: page ? 'Poly Haven' : 'Lennart Demes (ambientCG)',
		page: page ?? `https://ambientcg.com/view?id=${name}`,
		urls: {
			colour: url('漫反射'),
			normal: url('法线GL'),
			rough: url('粗糙度'),
			height: url('置换')
		},
		prints: prints.split(' ')
	};
}

const TUYTEL = 'Rob Tuytel';
export const SOURCES = {
	redBrick: haven(
		'brick3',
		'medieval_red_brick',
		TUYTEL,
		'6115ef3edd7c27a6 bdb1e04f5e4d4b7e 49f2779dda535487 46cc1606c899a9b5'
	),
	plasterWall: haven(
		'concrete2',
		'painted_plaster_wall',
		'Amal Kumar',
		'6fd812ed8dd5be18 2d601a46ed5ce2af 35aad595469533cc 80859875e00fde2c'
	),
	roughPlaster: haven(
		'concrete3',
		'white_plaster_02',
		TUYTEL,
		'0ca5245ba70777d3 083579b03a8f31ec a3dc1911f6e25d88 7a477010377e267b'
	),
	redPlaster: haven(
		'concrete3',
		'red_plaster_weathered',
		'Amal Kumar',
		'2868cf4e90ad9fde d9c187c76bef912c 2f499ab94b2fddb4 631fc8d11ee65741'
	),
	sandstone: haven(
		'brick3',
		'old_sandstone_02',
		'Dimitrios Savva',
		'6cb1d16af8cbcfcc 79a498bba79483ce 45f4411cfe86daa1 190c2dc83f8b0f53'
	),
	ashlar: haven(
		'brick4',
		'sandstone_blocks_08',
		TUYTEL,
		'da2f453c7c3683f5 735f205de2d44f2e 676d9f00b54f303d 44d2e9297b3f19ca'
	),
	pittedBlocks: haven(
		'brick3',
		'medieval_blocks_03',
		TUYTEL,
		'63cc2220ed9e72c8 16c8a4e482875299 6d84d13c65a63e96 bd583b73aa9c496f'
	),
	setts: haven(
		'stone',
		'cobblestone_square',
		TUYTEL,
		'bd411110b889e549 91fd394e1f67ef61 9bad559955720aad 66d38abc5e09d9cc'
	),
	paving: haven(
		'brick2',
		'concrete_pavement',
		'Charlotte Baglioni',
		'e5a1cecfe7765cc0 72def937e418ccc9 e97b7d190dcda5a8 ab724fbe03ae03af'
	),
	road: haven(
		'asphalt',
		'road_damaged',
		'Dimitrios Savva',
		'07e5d5424365d512 78fa83e74f9f6de9 43b906e94edefd3c 78be6a948b5e6a49'
	),
	boards: haven(
		'wood2',
		'old_wooden_floor_03',
		'Charlotte Baglioni, Jenelle van Heerden',
		'ac22acdda58999a1 7126130713651047 8bd31321d891f0eb 10dde193235b1968'
	),
	herringbone: haven(
		'wood2',
		'herringbone_parquet',
		'Jenelle van Heerden, Sergej Majboroda',
		'8305c12adf1da61f 8891325197ab8a77 9fd86e1c5bff3486 0eab67ccfc950465'
	),
	limestone: haven(
		'stone2',
		'marble_01',
		TUYTEL,
		'd403786171716f86 d5e17ccb2913adbf 1b970e033856c93e 7f9b2a458bb6f5b5'
	),
	willow: haven(
		'wood',
		'bark_willow_02',
		'Charlotte Baglioni',
		'6bec05b58cad3907 53a852294a3cd51d 360bfce5b6f8ff6f ba22ead0cc588334'
	),
	gravel: haven(
		'ground2',
		'gravel_floor_02',
		'Dimitrios Savva, Jenelle van Heerden',
		'27c8953655dd2f28 90f2f22016142f5a 76f84ef27c72cffb 0fdfd2961efadaba'
	),
	velvet: copied(
		'Velour Velvet',
		'06_织物与皮革/丝绒天鹅绒',
		'e6e92d808b3456de 046c92c48c1cb366 82b6f22e9a225af7 57976a3b9cf21064',
		'https://polyhaven.com/a/velour_velvet'
	),
	arcs: copied(
		'PavingStones151',
		'01_石材/铺路石151',
		'6e8add4588e6db10 1e1e5ad35862bfa5 212c8c5c9de4df8d 149767d2e7cd37bb'
	),
	granite: copied(
		'Granite002A',
		'01_石材/花岗岩002A',
		'a43d3e3d37fac748 b9e7faccd09d7b00 60bcdc91894d2ff2 04b006a9a580a5f8'
	),
	asphalt: copied(
		'Asphalt031',
		'09_沥青/沥青031',
		'e368cde2cf689b06 4ea2880d03971a88 3a0f2a9651835db7 66169b0d55f047c7'
	),
	greenCopper: copied(
		'Metal058C',
		'08_金属/金属058C',
		'c73966b839b41418 30eadfc7b11350b5 dc251820e11d42ba e3da74cd5a6ce47f'
	),
	greyMetal: copied(
		'Metal061C',
		'08_金属/金属061C',
		'985e2746039850f1 84286c7cb1c38f0b 8b21aabbb4cd7846 64bbfb7518727776'
	),
	goldMetal: copied(
		'Metal048C',
		'08_金属/金属048C',
		'bf19a37d6290b92c 2363affb78569450 bb3a8853bfcf8c98 0aa472a76f1067f9'
	),
	marble1: copied(
		'Marble001',
		'01_石材/大理石001',
		'46e4d708c0ef908f ffec32480db64b6e 1763b0605ba3de84 1f406d0f022dd00d'
	),
	marble10: copied(
		'Marble010',
		'01_石材/大理石010',
		'd1413fe07628a51e 9b47b1f2dbd485a7 750ac9a120fae83a 8bcf41ec890af359'
	),
	marble12: copied(
		'Marble012',
		'01_石材/大理石012',
		'bff78cb3fe34e592 d171ab119f1129c3 8ae64a3a2d8ec1e8 8bf6470cf2806c23'
	),
	wood: copied(
		'Wood066',
		'04_木材/木材066',
		'8bc8b967a83f6842 0e17f585354bdf55 946a6da6f2f48396 388497fc23ac507a'
	),
	fineStucco: copied(
		'Plaster001',
		'05_混凝土/石膏001',
		'e5e3ee28302eada6 bdee40331dd9cd52 90c5f1e77ebfc720 289a267c48b98e50'
	),
	grass: copied(
		'Grass004',
		'03_地面与地形/草地004',
		'ad17d075a7e32801 25144cf8030a6a1b 577cf55a217fc3e0 5c5e9085265d56e3'
	),
	stains: copied(
		'SurfaceImperfections014',
		'01_石材/表面瑕疵014',
		'bf6274251b4de9bb 80e10fef98aac0ff 51f2575be292a57e 9573327a2b77309c'
	)
} as const satisfies Record<string, Source>;
export type SourceName = keyof typeof SOURCES;

/** One map of a source, from the cache or the net, and only if it is the file we know. */
export async function fetchMap(name: SourceName, map: MapName): Promise<Uint8Array> {
	const source: Source = SOURCES[name];
	const print = source.prints[MAPS.indexOf(map)]!;
	mkdirSync(`${CACHE}materials`, { recursive: true });
	const path = `${CACHE}materials/${print}.jpg`;
	if (!existsSync(path)) {
		const res = await fetch(source.urls[map]);
		if (!res.ok) throw new Error(`${source.urls[map]} answered ${res.status}`);
		writeFileSync(path, new Uint8Array(await res.arrayBuffer()));
	}
	const bytes = new Uint8Array(readFileSync(path));
	const is = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
	if (!is.startsWith(print))
		throw new Error(`${source.title} ${map} is not the file we know: ${is}`);
	return bytes;
}
