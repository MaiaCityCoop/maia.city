// The smallest game there is: a ball on a post. Whoever presses the key strikes it, it swings, a
// bell rings and a point is counted. munich/modules/README.md goes through it line by line.
import { city, play, type Thing } from '../../modules/door/script';

let bell: Thing;
let swing = 0;
let points = 0;

play({
	start() {
		city.shape('post', [
			{ kind: 'cylinder', size: [0.12, 2.2, 0.12], at: [0, 1.1, 0], material: 'oak' }
		]);
		city.shape('bell', [
			{
				kind: 'ball',
				size: [0.3, 0.3, 0.3],
				at: [0, -0.5, 0],
				material: 'gold',
				colour: '#e8bd66'
			},
			{ kind: 'cylinder', size: [0.01, 0.4, 0.01], at: [0, -0.2, 0], material: 'rope' }
		]);
		city.thing('post');
		bell = city.thing('bell', { y: 2.2 });
	},
	step(players) {
		for (const one of players) {
			if (one.joined) city.say('Ring it ten times');
			if (!one.plays) continue;
			one.offer('Ring the bell');
			if (!one.key) continue;
			swing = 1;
			points += 1;
			city.sound('bell', { y: 1.7 });
			city.score(points, 10);
			if (points === 10) one.out();
		}
		swing *= 0.98;
		bell.move({ roll: swing * Math.sin(city.time * 6) * 0.6 });
	}
});
