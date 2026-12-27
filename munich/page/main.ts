// The stand-alone page: the same two views as the app's routes, behind two tabs.
import { open, type ViewName } from '../ui/open';
import { files, modules } from './files';

const tabs = [...document.querySelectorAll<HTMLAnchorElement>('nav a')];
const wanted = (): ViewName => (location.hash === '#story' ? 'story' : 'explore');
const mark = () => {
	for (const tab of tabs)
		tab.toggleAttribute('aria-current', tab.hash === (wanted() === 'story' ? '#story' : '#city'));
};
const host = document.querySelector<HTMLElement>('main')!;
const stage = open(host, { ...files, modules }, wanted());
mark();
addEventListener('hashchange', () => {
	mark();
	stage.show(wanted());
});
