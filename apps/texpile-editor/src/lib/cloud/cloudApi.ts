// The owner's shared projects API of each server, through the main process, which adds the session token or key
import { cloudBridge, type CloudRepo, type CloudRepoList } from './cloudBridge';
import { TEXPILE_SERVER } from './servers/serverAddress';

export type CloudRole = 'edit' | 'view';
/** `own`: the owner's, which always edits and is replaced, never removed */
export type CloudLink = { id: string; name: string; role: CloudRole; own: boolean; code: string };
export type CloudProject = { id: string; server: string; fullName: string; branch: string; paused: string | null; links: CloudLink[] };
export type CloudMe = { login: string; manageUrl: string };
/** what New Shared Project of a repo gives: `allowUrl` is GitHub's page that lets Texpile reach the repo first */
export type CreatedProject = { project: CloudProject } | { allowUrl: string };

export class CloudApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		readonly server = TEXPILE_SERVER
	) {
		super(code);
	}
}

async function call<T>(server: string, method: string, path: string, body?: unknown): Promise<T> {
	const bridge = cloudBridge();
	if (!bridge) throw new CloudApiError(0, 'no-bridge', server);
	const asked = server === TEXPILE_SERVER ? bridge.call(method, path, body) : bridge.serverCall(server, method, path, body);
	const res = await asked.catch(() => {
		throw new CloudApiError(0, 'offline', server);
	});
	if (res.status >= 400) throw new CloudApiError(res.status, (res.body as { error?: string } | null)?.error ?? String(res.status), server);
	return res.body as T;
}

export function cloudMe(): Promise<CloudMe> {
	return call(TEXPILE_SERVER, 'GET', '/me');
}
export async function cloudRepos(): Promise<Extract<CloudRepoList, { ok: true }>> {
	const list = await cloudBridge()!.repos();
	if (!list.ok) throw new CloudApiError(401, list.failure);
	return list;
}
export function repoHasDocuments(repo: CloudRepo): Promise<boolean> {
	return cloudBridge()!.repoHasDocuments(repo.fullName, repo.branch);
}
export async function cloudProjects(server: string): Promise<CloudProject[]> {
	return (await call<{ projects: CloudProject[] }>(server, 'GET', '/projects')).projects.map((p) => ({ ...p, server }));
}
export async function createCloudProject({ id, fullName, account }: CloudRepo): Promise<CreatedProject> {
	const made = await call<CloudProject | { allowUrl: string }>(TEXPILE_SERVER, 'POST', '/projects', { id, fullName, account });
	return 'allowUrl' in made ? made : { project: { ...made, server: TEXPILE_SERVER } };
}

type OnServer = Pick<CloudProject, 'id' | 'server'>;

/** refused as `unsaved` while the storage does not take the last edits, unless `discard` */
export function removeCloudProject({ id, server }: OnServer, discard = false): Promise<null> {
	return call(server, 'DELETE', `/projects/${id}${discard ? '?discard=1' : ''}`);
}
export function addCloudLink({ id, server }: OnServer, name: string, role: CloudRole): Promise<CloudLink> {
	return call(server, 'POST', `/projects/${id}/links`, { name, role });
}
export function removeCloudLink({ id, server }: OnServer, linkId: string): Promise<null> {
	return call(server, 'DELETE', `/projects/${id}/links/${linkId}`);
}
export function changeCloudLink({ id, server }: OnServer, linkId: string, role: CloudRole): Promise<null> {
	return call(server, 'PATCH', `/projects/${id}/links/${linkId}`, { role });
}
/** the old one works until it is removed */
export function newOwnCloudLink({ id, server }: OnServer): Promise<CloudLink> {
	return call(server, 'POST', `/projects/${id}/own-link`);
}
