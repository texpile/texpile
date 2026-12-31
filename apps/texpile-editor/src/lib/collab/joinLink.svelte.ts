// The web join link: https://join.texpile.com/#<code>. The code IS the session secret, so it
// rides the fragment - never sent to a server, never in a Referer - and is wiped at boot.

import { browser } from '$lib/runtime';
import { box } from '$lib/runes/box.svelte';
import { serverAddressOf } from '$lib/cloud/servers/serverAddress';
import { formatShareCode, isCloudCode, isValidShareCode, normalizeShareCode } from './e2e/shareCode';

export const JOIN_APP_URL = 'https://join.texpile.com';

/** a share code, and whether it joins a shared project instead of a hosted session. `server`: the self-hosted server the
 *  project is on, or '' for Texpile's */
export type JoinTarget = { code: string; cloud: boolean; server: string };

const PROJECT = 'project';

/** `<code>`, `project/<code>`, or `<server>/<code>` */
function linkPath({ code, cloud, server }: JoinTarget): string {
	return (cloud ? `${server || PROJECT}/` : '') + normalizeShareCode(code);
}

/** the desktop hand-off; carries the name so it is not typed twice. Never leaves the machine. */
export function appLinkFor(target: JoinTarget, name: string): string {
	const trimmed = name.trim();
	const base = 'texpile://join/' + linkPath(target);
	return trimmed ? base + '?n=' + encodeURIComponent(trimmed) : base;
}

/** the name a hand-off carried, or '' when it had none. */
export function nameFromJoinLink(text: string): string {
	const m = /[?&]n=([^&\s]+)/.exec(text);
	if (!m) return '';
	try {
		return decodeURIComponent(m[1]).slice(0, 40);
	} catch {
		return '';
	}
}

/** the link a host hands out for a session's code */
export function joinLinkFor(code: string): string {
	return `${JOIN_APP_URL}/#${formatShareCode(code)}`;
}

/** a shared project's link; one on a self-hosted server opens in the app only */
export function projectLinkFor(code: string, server: string): string {
	const target = { code, cloud: true, server };
	return server ? appLinkFor(target, '') : `${JOIN_APP_URL}/#${linkPath(target)}`;
}

/** the code in a join link. Fragment on the web (never hits a server), path for texpile://:
 *  some OS handoffs drop a fragment, and a bare paste would otherwise yield a wrong code. */
export function targetFromJoinLink(text: string): JoinTarget | null {
	if (/^[A-Za-z0-9]+$/.test(text.trim()) && isCloudCode(text)) return { code: normalizeShareCode(text), cloud: true, server: '' };
	const m = /(?:#|\/join\/)(?:([^/\s]+)\/)?([A-Za-z0-9-]+)\s*$/.exec(text.trim().split('?')[0]);
	if (!m || !isValidShareCode(m[2])) return null;
	const [, place, code] = m;
	if (place && place !== PROJECT && (serverAddressOf(place) !== place || !isCloudCode(code))) return null;
	return { code: normalizeShareCode(code), cloud: !!place, server: place && place !== PROJECT ? place : '' };
}

// the browser guest keeps the code in this tab while joined, so a reload after a deploy can come back
const REMEMBERED_CODE = 'texpile:join-code';
const REJOIN = 'texpile:rejoin';

function tabStorage(): Storage | null {
	try {
		return __WEB__ && browser ? window.sessionStorage : null;
	} catch {
		return null;
	}
}

export function rememberJoinCode(target: JoinTarget): void {
	try {
		tabStorage()?.setItem(REMEMBERED_CODE, linkPath(target));
	} catch {
		// storage off: a reload just asks for the code again
	}
}

export function forgetJoinCode(): void {
	try {
		tabStorage()?.removeItem(REMEMBERED_CODE);
	} catch {
		// nothing was kept
	}
}

/** reload into the session this tab is in, joining again without the form */
export function reloadIntoSession(): void {
	try {
		tabStorage()?.setItem(REJOIN, '1');
	} catch {
		// the reload still lands on a filled in form
	}
	window.location.reload();
}

/** whether this load came from reloadIntoSession; true once */
export function takeRejoin(): boolean {
	try {
		const storage = tabStorage();
		const asked = storage?.getItem(REJOIN) === '1';
		storage?.removeItem(REJOIN);
		return asked;
	} catch {
		return false;
	}
}

function rememberedTarget(): JoinTarget | null {
	try {
		return targetFromJoinLink('#' + (tabStorage()?.getItem(REMEMBERED_CODE) ?? ''));
	} catch {
		return null;
	}
}

/** seeded from this tab's URL at load, hence main.ts importing before the router reads the hash */
export const pendingJoin = box<JoinTarget | null>(takeFromHash() ?? rememberedTarget());

/** paired with pendingJoin: a desktop hand-off can carry the name the web form took. */
export const pendingJoinName = box('');

if (browser) {
	// the address bar can hand over a code without a reload: pasting a join link while the page is
	// already open only changes the hash, and the read above ran once at module load. takeFromHash
	// rewrites the hash, which fires this again - harmless, the second pass finds no code.
	window.addEventListener('hashchange', () => {
		const next = takeFromHash();
		if (next) pendingJoin.current = next;
	});
}

function takeFromHash(): JoinTarget | null {
	if (!browser) return null;
	const target = targetFromJoinLink(window.location.hash);
	if (!target) return null;
	// leave the route behind, not the key: a bookmarked or shoulder-surfed URL would otherwise
	// carry it for as long as the tab lives
	window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/session`);
	return target;
}
