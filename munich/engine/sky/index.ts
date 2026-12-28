// The sky: air, sun, moon, stars, clouds and their shadow on the city, rain, snow and lightning.
// Air and light belong to every picture of the city; clouds and what falls from them make up the
// weather layer, which the film can leave out.
import { Group } from 'three';
import { DAY } from '../sun';
import type { Build } from '../parts';
import { Clouds } from './clouds';
import { Dome } from './dome';
import { Environment } from './environment';
import { Falling } from './falling';
import { Haze } from './haze';
import type { Light } from './light';
import { Lightning } from './lightning';
import { SkyMap } from './skymap';
import { Stars } from './stars';
import { sky } from './uniforms';

export const buildSky: Build = ({ scene, renderer, pass }) => {
	const light = scene.userData.light as Light;
	const weather = new Group();
	weather.name = 'weather';
	const [map, dome, stars] = [new SkyMap(), new Dome(), new Stars()];
	const [clouds, falling, lightning] = [new Clouds(), new Falling(), new Lightning()];
	const environment = new Environment(renderer, scene);
	const shown = () => weather.visible && light.heaven.visible;
	weather.add(lightning.mesh);
	light.heaven.add(dome.mesh, stars.points);
	const leave = pass(new Haze(clouds, falling, light.heaven, weather));
	light.clouded = shown;
	light.pictured = true;
	light.prepare = (air) => {
		if (!shown()) {
			clouds.hide();
			air.flash = 0;
		}
		map.update(renderer, light.gain, light.moonlight, light.glow);
		// The reflections need the clouds' make before the clouds themselves are drawn.
		clouds.make(renderer, air, light.now.altitude);
		environment.update(air, light);
		const day = DAY[air.season];
		stars.update(day, air.hour - (day > 87 && day < 300 ? 2 : 1));
		// Mountains need clear air and some light: haze, rain, a low cover and the night hide them.
		const clear = Math.max(1 - air.fog * 5 - air.rain * 2, 0) * (1 - light.lid * 0.7);
		dome.update(clear * (1 - 0.75 * sky.uNightly.value));
	};
	return {
		layer: 'weather',
		object: weather,
		update(frame) {
			sky.uClock.value = frame.time;
			const { air } = frame;
			const storm = Math.max(air.rain - 0.7, 0) / 0.3;
			air.flash = lightning.update(frame.time, storm, clouds.field.base);
			light.flash(air.flash);
			clouds.update(renderer, frame);
			dome.mesh.material.uniforms.uCloudy!.value = !clouds.front;
			stars.points.material.uniforms.uCloudy!.value = !clouds.front;
		},
		dispose() {
			leave();
			// The light goes on without a sky, as it was before there was one.
			light.heaven.remove(dome.mesh, stars.points);
			[light.prepare, light.pictured, light.clouded] = [undefined, false, () => false];
			scene.environment = null;
			for (const it of [map, dome, stars, clouds, falling, lightning, environment]) it.dispose();
		}
	};
};
