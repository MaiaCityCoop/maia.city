// I-79: CI never installs system packages at run time. 2026-12-07: `playwright install
// --with-deps` pulled apt packages inside the e2e step; a slow Ubuntu mirror took 11 min 42 s for
// 35 MB and the step hit its limit (#180), and the signed release PR #201 sat there 6+ minutes.
// The browser comes from a cache keyed on the Playwright version; the runner image already has
// the system libraries. Counts run steps in .github/workflows that install
// system packages (apt, apt-get, dpkg, yum, apk, brew, or Playwright's --with-deps /
// install-deps). Prints the count; the rule is == 0.
import { files, report, text } from './lib';

const SYSTEM_INSTALL =
	/\b(?:sudo\s+)?(?:apt-get|apt|dpkg|yum|dnf|apk|brew)\s+(?:-\S+\s+)*(?:install|add|-i)\b|--with-deps\b|\binstall-deps\b/;

type Step = { run?: string; name?: string };
type Workflow = { jobs?: Record<string, { steps?: Step[] }> };

const found: string[] = [];
for (const f of files('.github/workflows').filter((f) => /\.ya?ml$/.test(f))) {
	const wf = Bun.YAML.parse(text(f)) as Workflow;
	const steps = Object.values(wf?.jobs ?? {}).flatMap((j) => j.steps ?? []);
	for (const s of steps)
		if (SYSTEM_INSTALL.test(s.run ?? '')) {
			found.push(`${f}: step "${s.name ?? s.run?.slice(0, 40)}" installs system packages`);
		}
}
report(found);
