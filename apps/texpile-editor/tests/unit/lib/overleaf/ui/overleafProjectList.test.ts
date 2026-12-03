import { describe, expect, it } from 'vitest';
import { listOverleafProjects } from '$lib/overleaf/ui/overleafProjectList';

const project = (id: string, extra: object = {}) => ({ id, name: id, accessLevel: 'owner', ...extra });

describe('listOverleafProjects', () => {
	it('sorts newest first and hides archived and trashed projects', () => {
		const shown = listOverleafProjects(
			[
				project('old', { lastUpdated: '2026-01-01T00:00:00Z' }),
				project('new', { lastUpdated: '2026-03-01T00:00:00Z' }),
				project('gone', { lastUpdated: '2026-04-01T00:00:00Z', trashed: true }),
				project('kept', { lastUpdated: '2026-05-01T00:00:00Z', archived: true })
			],
			''
		);
		expect(shown.map((p) => p.id)).toEqual(['new', 'old']);
	});

	it('matches a name or an owner case-insensitively', () => {
		const all = [project('Thesis', { ownerName: 'Ada' }), project('Notes', { ownerName: 'Grace' })];
		expect(listOverleafProjects(all, 'thes').map((p) => p.id)).toEqual(['Thesis']);
		expect(listOverleafProjects(all, 'GRACE').map((p) => p.id)).toEqual(['Notes']);
	});
});
