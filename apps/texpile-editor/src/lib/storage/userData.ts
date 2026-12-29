// texpile:users - the user's own data, one versioned blob: identity (session name, comment
// author), personal word list, the recent-folders MRU, completion frecency, and a dismissal
// flag. Renderer-only and personal, which is what separates it from settings.json (machine/app
// configuration the MAIN process reads) and texpile:layout (how the window looks).
//
// Reactive via one svelte store; frecency is the hot writer here (a write per accepted
// completion), which localStorage absorbs without the IPC+disk cost settings.json would pay.

import type { SelfHostedServer } from '$lib/cloud/servers/selfHostedServers.svelte';
import type { KnownProjects } from '$lib/cloud/projects/knownProjects';
import { box } from '$lib/runes/box.svelte';
import { isDictionaryLanguage, type DictionaryLanguage } from '$lib/editor/spellcheck/languages/spellLanguages';

export type UserData = {
	v: 1;
	/** name shown to peers in shared sessions; the color beside it is derived from it */
	collabName: string;
	/** name put on review comments; blank falls back to the repo's git user.name */
	commentAuthor: string;
	/** spell-check ignore list */
	dictionary: string[];
	/** the same for each language checked by a dictionary; dictionary above is English's */
	languageWords: Partial<Record<DictionaryLanguage, string[]>>;
	/** most-recent first */
	recentFolders: string[];
	/** completion frecency: label -> { s: decayed accept score, t: last accept ms epoch } */
	completionUsage: Record<string, { s: number; t: number }>;
	/** the symbol picker's picks by id, most recent first, one list per language */
	recentTypstSymbols: string[];
	recentLatexSymbols: string[];
	advancedWarningDismissed: boolean;
	/** the Overleaf server the last sign-in used */
	overleafServer: string;
	/** the names of the shared projects last listed, last opened first */
	sharedProjects: KnownProjects | null;
	/** the self-hosted servers for shared projects; their keys are in the keychain */
	projectServers: SelfHostedServer[];
};

const KEY = 'texpile:users';
const MAX_RECENT = 10;

const DEFAULTS: UserData = {
	v: 1,
	collabName: '',
	commentAuthor: '',
	dictionary: [],
	languageWords: {},
	recentFolders: [],
	completionUsage: {},
	recentTypstSymbols: [],
	recentLatexSymbols: [],
	advancedWarningDismissed: false,
	overleafServer: '',
	sharedProjects: null,
	projectServers: []
};

function stringsOf(list: unknown): string[] {
	return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string') : [];
}

function wordListsOf(lists: unknown): UserData['languageWords'] {
	if (typeof lists !== 'object' || lists === null) return {};
	return Object.fromEntries(
		Object.entries(lists).flatMap(([language, words]) => (isDictionaryLanguage(language) ? [[language, stringsOf(words)]] : []))
	);
}

function sharedProjectsOf(known: unknown): KnownProjects | null {
	const { login, answered, projects } = (known ?? {}) as Partial<KnownProjects>;
	if (!Array.isArray(answered) || !Array.isArray(projects)) return null;
	return {
		login: typeof login === 'string' && login ? login : null,
		answered: stringsOf(answered),
		projects: projects.filter((p) => typeof p?.id === 'string' && typeof p.fullName === 'string' && typeof p.server === 'string')
	};
}

function projectServersOf(servers: unknown): SelfHostedServer[] {
	return Array.isArray(servers)
		? servers.filter((s) => typeof s?.address === 'string' && s.address && typeof s.name === 'string' && typeof s.login === 'string')
		: [];
}

function read(fallback: UserData = DEFAULTS): UserData {
	if (typeof localStorage === 'undefined') return { ...fallback };
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<UserData> | null;
		if (raw && raw.v === 1) {
			const merged = { ...DEFAULTS, ...raw, v: 1 as const };
			// cap on read as well as write: a hand-edited entry must not render an unbounded list
			merged.recentFolders = merged.recentFolders.filter((p): p is string => typeof p === 'string').slice(0, MAX_RECENT);
			merged.recentTypstSymbols = stringsOf(merged.recentTypstSymbols);
			merged.recentLatexSymbols = stringsOf(merged.recentLatexSymbols);
			merged.sharedProjects = sharedProjectsOf(merged.sharedProjects);
			merged.projectServers = projectServersOf(merged.projectServers);
			merged.languageWords = wordListsOf(merged.languageWords);
			return merged;
		}
	} catch {
		/* corrupted: defaults */
	}
	return { ...fallback };
}

/** reactive user data, hydrated synchronously at module load. */
export const userData = box<UserData>(read());

// every window keeps its own copy of the one blob they all write
if (typeof window !== 'undefined')
	window.addEventListener('storage', (e) => {
		if (e.key === KEY) userData.current = read(userData.current);
	});

/** merge a partial update and persist it. */
export function updateUserData(partial: Partial<Omit<UserData, 'v'>>): void {
	const next = { ...read(userData.current), ...partial, v: 1 as const };
	userData.current = next;
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(KEY, JSON.stringify(next));
	} catch {
		/* quota or storage disabled */
	}
}

/** move `path` to the front of the recents MRU. */
export function addRecentFolder(path: string): void {
	const list = read(userData.current).recentFolders;
	updateUserData({ recentFolders: [path, ...list.filter((p) => p !== path)].slice(0, MAX_RECENT) });
}

/** drop `path` from the recents MRU (a folder that was moved or deleted). */
export function removeRecentFolder(path: string): void {
	const list = read(userData.current).recentFolders;
	if (list.includes(path)) updateUserData({ recentFolders: list.filter((p) => p !== path) });
}
