import type { OverleafRequest, OverleafResponse } from './overleafTypes';
import { currentCsrfToken, readAccountPage } from './overleafPage';
import { fetchOverleaf, readServer } from './overleafSession';

function sleep(ms: number): Promise<void> {
	return new Promise((r) => setTimeout(r, ms));
}

function buildBody(req: OverleafRequest): { body?: BodyInit; contentType?: string } {
	if (req.form) {
		const form = new FormData();
		for (const [k, v] of Object.entries(req.form.fields)) form.append(k, v);
		if (req.form.file) form.append(req.form.file.field, new Blob([req.form.file.bytes as BlobPart]), req.form.file.name);
		return { body: form };
	}
	if (req.json !== undefined) return { body: JSON.stringify(req.json), contentType: 'application/json' };
	return {};
}

async function send(req: OverleafRequest, server: string): Promise<Response> {
	const { body, contentType } = buildBody(req);
	const headers: Record<string, string> = {
		'X-Csrf-Token': currentCsrfToken(),
		Accept: req.accept === 'json' || !req.accept ? 'application/json' : '*/*'
	};
	if (contentType) headers['Content-Type'] = contentType;
	try {
		return await fetchOverleaf(`${server}${req.path}`, { method: req.method, headers, body });
	} catch {
		throw new Error('network');
	}
}

function failure(status: number): Error | null {
	if (status >= 300 && status < 400) return new Error('signed-out');
	if (status === 401) return new Error('signed-out');
	if (status === 403) return new Error('forbidden');
	if (status === 404) return new Error('not-found');
	if (status === 429) return new Error('rate-limited');
	if (status === 422) return new Error('invalid-name');
	if (status >= 500) return new Error('server');
	return status >= 400 ? new Error('server') : null;
}

export async function request(req: OverleafRequest): Promise<OverleafResponse> {
	const server = readServer();
	if (!currentCsrfToken()) await readAccountPage(server);
	let refreshed = false;
	for (let attempt = 0; ; attempt++) {
		const response = await send(req, server);
		if (response.status === 403 && !refreshed) {
			refreshed = true;
			if (await readAccountPage(server)) continue;
			throw new Error('signed-out');
		}
		const retries = response.status === 429 ? 3 : response.status >= 500 ? 2 : 0;
		if (attempt < retries) {
			await sleep(500 * 2 ** attempt);
			continue;
		}
		const err = failure(response.status);
		if (err) throw err;
		const accept = req.accept ?? 'json';
		if (accept === 'bytes') return { status: response.status, bytes: new Uint8Array(await response.arrayBuffer()) };
		const text = await response.text();
		if (accept === 'text') return { status: response.status, text };
		return { status: response.status, json: text ? JSON.parse(text) : undefined };
	}
}
