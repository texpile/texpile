import { overleafRequest } from '../project/overleafRoutes';

export type OverleafUserInfo = { id?: string; _id?: string; first_name?: string; last_name?: string; email?: string };

export type OverleafThreadMessage = {
	id: string;
	content: string;
	timestamp: number;
	user_id: string;
	edited_at?: number;
	user?: OverleafUserInfo;
};

export type OverleafThread = {
	messages: OverleafThreadMessage[];
	resolved?: boolean;
	resolved_by_user_id?: string;
	resolved_by_user?: OverleafUserInfo;
};

const noJson = { accept: 'text' } as const;

export async function fetchThreads(projectId: string): Promise<Record<string, OverleafThread>> {
	const res = await overleafRequest({ method: 'GET', path: `/project/${projectId}/threads` });
	return (res.json ?? {}) as Record<string, OverleafThread>;
}

export async function fetchChangeUsers(projectId: string): Promise<OverleafUserInfo[]> {
	const res = await overleafRequest({ method: 'GET', path: `/project/${projectId}/changes/users` });
	return Array.isArray(res.json) ? (res.json as OverleafUserInfo[]) : [];
}

/** the new message's id when the server sends the message back */
export async function postMessage(projectId: string, threadId: string, content: string): Promise<string | null> {
	const res = await overleafRequest({ method: 'POST', path: `/project/${projectId}/thread/${threadId}/messages`, json: { content } });
	const id = (res.json as { id?: unknown } | undefined)?.id;
	return typeof id === 'string' ? id : null;
}

export async function editMessage(projectId: string, threadId: string, messageId: string, content: string): Promise<void> {
	await overleafRequest({
		method: 'POST',
		path: `/project/${projectId}/thread/${threadId}/messages/${messageId}/edit`,
		json: { content },
		...noJson
	});
}

export async function deleteMessage(projectId: string, threadId: string, messageId: string): Promise<void> {
	await overleafRequest({ method: 'DELETE', path: `/project/${projectId}/thread/${threadId}/messages/${messageId}`, ...noJson });
}

export async function setThreadResolved(projectId: string, docId: string, threadId: string, resolved: boolean): Promise<void> {
	await overleafRequest({
		method: 'POST',
		path: `/project/${projectId}/doc/${docId}/thread/${threadId}/${resolved ? 'resolve' : 'reopen'}`,
		json: {},
		...noJson
	});
}

export async function deleteThread(projectId: string, docId: string, threadId: string): Promise<void> {
	await overleafRequest({ method: 'DELETE', path: `/project/${projectId}/doc/${docId}/thread/${threadId}`, ...noJson });
}

export async function acceptChanges(projectId: string, docId: string, changeIds: string[]): Promise<void> {
	await overleafRequest({
		method: 'POST',
		path: `/project/${projectId}/doc/${docId}/changes/accept`,
		json: { change_ids: changeIds },
		...noJson
	});
}
