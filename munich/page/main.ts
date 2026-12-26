// The stand-alone page: the same two views as the app's routes, behind two tabs.
import { open, type ViewName } from '../ui/open';
import { DATA } from '../versions';

const files = {
	terrain: 'assets/terrain.bin',
	ground: 'assets/ground.bin',
	buildings: 'assets/buildings.bin',
	props: 'assets/props.bin',
	streets: 'assets/streets.bin',
	kept: Object.fromEntries(DATA.map((d) => [d, `assets/kept/${d}.bin`]))
};
const tabs = [...document.querySelectorAll<HTMLAnchorElement>('nav a')];
const wanted = (): ViewName => (location.hash === '#story' ? 'story' : 'explore');
const mark = () => {
	for (const tab of tabs)
		tab.toggleAttribute('aria-current', tab.hash === (wanted() === 'story' ? '#story' : '#city'));
};
const stage = open(document.querySelector<HTMLElement>('main')!, files, wanted());
mark();
addEventListener('hashchange', () => {
	mark();
	stage.show(wanted());
});
