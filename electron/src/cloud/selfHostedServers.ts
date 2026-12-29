// Servers people run themselves. Each has a key of its own, which stays in this process and goes to that server only
import { cloudVault } from './cloudVault';
import { folderFiles } from './folderFiles';
import { serverBase } from './serverAddress';
import { serverRequest, type CloudReply } from './serverRequest';

// the self-hosted server protocol this app speaks
const PROTOCOL = 1;
const ANSWER_MS = 15_000;

type About = { name: string; protocol: number };
export type AddServerResult =
	{ ok: true; name: string; login: string } | { ok: false; failure: 'unreachable' | 'no-server' | 'newer' | 'refused' };
export type ServerUploadResult = { ok: true; project: unknown } | { ok: false; status: number; error: string };

const vaultKey = (address: string) => `cloud:${serverBase(address)}`;

async function about(address: string): Promise<About | null> {
	const { status, body } = await serverRequest(serverBase(address), 'GET', '/texpile.json', { timeoutMs: ANSWER_MS });
	const { name, protocol } = (body ?? {}) as Partial<About>;
	if (status !== 200 || typeof name !== 'string' || typeof protocol !== 'number') return null;
	return { name: name.replace(/\p{C}/gu, '').trim().slice(0, 60) || address, protocol };
}

/** what a server calls itself, for somebody about to join it; null when it does not say */
export async function serverName(address: string): Promise<string | null> {
	return (await about(address).catch(() => null))?.name ?? null;
}

export async function addServer(address: string, key: string): Promise<AddServerResult> {
	const found = await about(address).catch((e: unknown) => (e instanceof SyntaxError ? null : 'unreachable'));
	if (found === 'unreachable') return { ok: false, failure: 'unreachable' };
	if (!found) return { ok: false, failure: 'no-server' };
	if (found.protocol > PROTOCOL) return { ok: false, failure: 'newer' };
	const me = await serverRequest(serverBase(address), 'GET', '/me', { token: key, timeoutMs: ANSWER_MS });
	const login = (me.body as { login?: unknown } | null)?.login;
	if (me.status !== 200 || typeof login !== 'string') return { ok: false, failure: 'refused' };
	cloudVault().keep([[vaultKey(address), key]]);
	return { ok: true, name: found.name, login };
}

export async function removeServer(address: string): Promise<void> {
	cloudVault().forget([vaultKey(address)]);
}

/** a call to the projects API of a server; a refused key is forgotten */
export async function serverCall(address: string, method: string, path: string, body?: unknown): Promise<CloudReply> {
	const token = cloudVault().recall(vaultKey(address));
	if (!token) return { status: 401, body: { error: 'signed-out' } };
	const res = await serverRequest(serverBase(address), method, path, { body, token });
	if (res.status === 401) await removeServer(address);
	return res;
}

/** a new project from a folder. The server keeps it hidden until the last file is there, and drops it when one fails */
export async function uploadToServer(address: string, name: string, root: string, rels: string[]): Promise<ServerUploadResult> {
	const call = async (method: string, path: string, body?: unknown) => {
		const res = await serverCall(address, method, path, body);
		if (res.status >= 400) throw new ServerRefused(res.status, (res.body as { error?: string } | null)?.error ?? String(res.status));
		return res.body;
	};
	let upload = '';
	try {
		upload = `/uploads/${((await call('POST', '/uploads', { name })) as { id: string }).id}`;
		for await (const f of folderFiles(root, rels))
			await call('PUT', `${upload}/files/${f.path.split('/').map(encodeURIComponent).join('/')}`, f.bytes);
		return { ok: true, project: await call('POST', `${upload}/done`) };
	} catch (e) {
		if (upload) await serverCall(address, 'DELETE', upload).catch(() => {});
		if (e instanceof ServerRefused) return { ok: false, status: e.status, error: e.message };
		return { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
	}
}

class ServerRefused extends Error {
	constructor(
		readonly status: number,
		code: string
	) {
		super(code);
	}
}
