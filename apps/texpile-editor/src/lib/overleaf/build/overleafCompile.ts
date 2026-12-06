import { overleafRequest } from '../project/overleafRoutes';

type OutputFile = { path: string; url: string; type?: string; build?: string };

export type OverleafBuild = {
	status: string;
	buildId: string;
	clsiServerId?: string;
	outputs: OutputFile[];
};

// the sync routes want an editor id, any UUID
const EDITOR_ID = crypto.randomUUID();

export type SyncTexBox = { page: number; h: number; v: number; width: number; height: number };
export type SyncTexSource = { file: string; line: number; column: number };

function withServer(path: string, build: OverleafBuild): string {
	if (!build.clsiServerId) return path;
	return `${path}${path.includes('?') ? '&' : '?'}clsiserverid=${encodeURIComponent(build.clsiServerId)}`;
}

export async function compileOnOverleaf(projectId: string, rootDocId: string | undefined): Promise<OverleafBuild> {
	const res = await overleafRequest({
		method: 'POST',
		path: `/project/${projectId}/compile?auto_compile=false`,
		json: { rootDoc_id: rootDocId, draft: false, check: 'silent', incrementalCompilesEnabled: true, stopOnFirstError: false }
	});
	const body = res.json as { status: string; outputFiles?: OutputFile[]; clsiServerId?: string };
	const outputs = body.outputFiles ?? [];
	return { status: body.status, outputs, clsiServerId: body.clsiServerId, buildId: outputs.find((f) => f.build)?.build ?? '' };
}

// a status that comes with a log is a compile that ran, its errors in the log
export function compileRefusal(status: string): string | null {
	if (status === 'success' || status === 'failure' || status === 'stopped-on-first-error') return null;
	if (status === 'timedout' || status === 'terminated') return 'compile-timedout';
	if (status === 'too-recently-compiled' || status === 'autocompile-backoff' || status === 'compile-in-progress')
		return 'compile-too-recent';
	return 'compile-unavailable';
}

export async function setOverleafRootDoc(projectId: string, docId: string): Promise<void> {
	await overleafRequest({ method: 'POST', path: `/project/${projectId}/settings`, json: { rootDocId: docId } });
}

export async function stopOverleafCompile(projectId: string): Promise<void> {
	await overleafRequest({ method: 'POST', path: `/project/${projectId}/compile/stop`, json: {} });
}

export async function downloadOutput(build: OverleafBuild, path: string): Promise<Uint8Array | null> {
	const file = build.outputs.find((f) => f.path === path);
	if (!file) return null;
	const res = await overleafRequest({ method: 'GET', path: withServer(file.url, build), accept: 'bytes' });
	return res.bytes ?? null;
}

export async function syncFromCode(
	projectId: string,
	build: OverleafBuild,
	file: string,
	line: number,
	column = 0
): Promise<SyncTexBox | null> {
	const query = new URLSearchParams({ file, line: String(line), column: String(column), buildId: build.buildId, editorId: EDITOR_ID });
	const res = await overleafRequest({ method: 'GET', path: withServer(`/project/${projectId}/sync/code?${query}`, build) });
	return (res.json as { pdf?: SyncTexBox[] })?.pdf?.[0] ?? null;
}

export async function syncFromPdf(
	projectId: string,
	build: OverleafBuild,
	page: number,
	h: number,
	v: number
): Promise<SyncTexSource | null> {
	const query = new URLSearchParams({ page: String(page), h: h.toFixed(2), v: v.toFixed(2), buildId: build.buildId, editorId: EDITOR_ID });
	const res = await overleafRequest({ method: 'GET', path: withServer(`/project/${projectId}/sync/pdf?${query}`, build) });
	return (res.json as { code?: SyncTexSource[] })?.code?.[0] ?? null;
}
