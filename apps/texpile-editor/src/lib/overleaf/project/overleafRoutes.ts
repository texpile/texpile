import type { OverleafRequest } from '../native/overleafTypes';

export type OverleafEntityKind = 'doc' | 'file' | 'folder';

function call(req: OverleafRequest) {
	const native = window.texpileOverleaf;
	if (!native) return Promise.reject(new Error('network'));
	return native.request(req);
}

export async function downloadFile(projectId: string, fileId: string): Promise<Uint8Array> {
	const res = await call({ method: 'GET', path: `/Project/${projectId}/file/${fileId}`, accept: 'bytes' });
	return res.bytes ?? new Uint8Array();
}

/** an upload over an existing doc keeps the doc and reaches open editors as an edit */
export async function uploadEntity(
	projectId: string,
	folderId: string,
	name: string,
	bytes: Uint8Array
): Promise<{ kind: 'doc' | 'file'; id: string }> {
	const res = await call({
		method: 'POST',
		path: `/Project/${projectId}/upload?folder_id=${folderId}`,
		form: { fields: { name }, file: { field: 'qqfile', name, bytes } }
	});
	const body = res.json as { success?: boolean; entity_id: string; entity_type: 'doc' | 'file'; error?: string };
	if (!body?.success) throw new Error(body?.error ?? 'server');
	return { kind: body.entity_type, id: body.entity_id };
}

export async function createFolder(projectId: string, parentFolderId: string, name: string): Promise<string> {
	const res = await call({ method: 'POST', path: `/project/${projectId}/folder`, json: { name, parent_folder_id: parentFolderId } });
	return (res.json as { _id: string })._id;
}

export async function deleteEntity(projectId: string, kind: OverleafEntityKind, id: string): Promise<void> {
	await call({ method: 'DELETE', path: `/project/${projectId}/${kind}/${id}` });
}

export async function renameEntity(projectId: string, kind: OverleafEntityKind, id: string, name: string): Promise<void> {
	await call({ method: 'POST', path: `/project/${projectId}/${kind}/${id}/rename`, json: { name } });
}

export async function moveEntity(projectId: string, kind: OverleafEntityKind, id: string, folderId: string): Promise<void> {
	await call({ method: 'POST', path: `/project/${projectId}/${kind}/${id}/move`, json: { folder_id: folderId } });
}

export function overleafRequest(req: OverleafRequest) {
	return call(req);
}
