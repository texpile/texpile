import type { CloudRepo } from '../cloudBridge';

/** rows drawn at once; a longer list is searched */
export const REPOS_SHOWN = 100;

/** last pushed first, filtered by name */
export function listRepos(repos: readonly CloudRepo[], query: string): CloudRepo[] {
	const needle = query.trim().toLowerCase();
	return repos
		.filter((r) => !needle || r.fullName.toLowerCase().includes(needle))
		.toSorted((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? '') || a.fullName.localeCompare(b.fullName));
}
