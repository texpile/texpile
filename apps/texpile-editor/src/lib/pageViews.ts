import { track, init } from '@plausible-analytics/tracker';
import { JOIN_APP_URL, pendingJoin } from '$lib/collab/joinLink.svelte';
import { inDemo } from '$lib/demo/inDemo';

function pageName(): string {
	if (inDemo) return '/demo';
	if (!pendingJoin.current) return '/';
	return pendingJoin.current.cloud ? '/project' : '/session';
}

/** the hosted browser version only: the desktop app and a test page count nothing */
export function countPageView(): void {
	if (location.origin !== JOIN_APP_URL) return;
	// the address can hold a link's secret code, so a fixed name goes out in its place
	init({ domain: 'texpile.com', autoCapturePageviews: false, bindToWindow: false });
	track('pageview', { url: JOIN_APP_URL + pageName() });
}
