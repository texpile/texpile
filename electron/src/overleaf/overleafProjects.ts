import type { OverleafProjectSummary } from './overleafTypes';
import { request } from './overleafRequest';

type RawProject = {
	id?: string;
	_id?: string;
	name: string;
	accessLevel?: string;
	lastUpdated?: string;
	owner?: { firstName?: string; lastName?: string; email?: string };
	archived?: boolean;
	trashed?: boolean;
};

export async function projects(): Promise<OverleafProjectSummary[]> {
	const res = await request({
		method: 'POST',
		path: '/api/project',
		json: { page: { size: 1000 }, sort: { by: 'lastUpdated', order: 'desc' }, filters: {} }
	});
	const list = (res.json as { projects?: RawProject[] }).projects ?? [];
	return list.map((p) => ({
		id: (p.id ?? p._id)!,
		name: p.name,
		accessLevel: p.accessLevel ?? 'readOnly',
		lastUpdated: p.lastUpdated,
		ownerName: p.owner ? [p.owner.firstName, p.owner.lastName].filter(Boolean).join(' ') || p.owner.email : undefined,
		archived: p.archived,
		trashed: p.trashed
	}));
}
