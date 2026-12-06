import type { OverleafProjectSummary } from '../native/overleafTypes';

export const DEFAULT_OVERLEAF_SERVER = 'https://www.overleaf.com';

/** newest first, archived and trashed projects hidden, filtered by name or owner */
export function listOverleafProjects(projects: readonly OverleafProjectSummary[], query: string): OverleafProjectSummary[] {
	const needle = query.trim().toLowerCase();
	return projects
		.filter((p) => !p.archived && !p.trashed)
		.filter((p) => !needle || p.name.toLowerCase().includes(needle) || (p.ownerName ?? '').toLowerCase().includes(needle))
		.toSorted((a, b) => Date.parse(b.lastUpdated ?? '') - Date.parse(a.lastUpdated ?? '') || a.name.localeCompare(b.name));
}
