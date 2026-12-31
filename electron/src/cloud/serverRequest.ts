import { net } from 'electron';

export type CloudReply = { status: number; body: unknown };

/** one call to a shared projects server; bytes go as they are, anything else as JSON */
export async function serverRequest(
	base: string,
	method: string,
	path: string,
	{ body, token, timeoutMs }: { body?: unknown; token?: string; timeoutMs?: number } = {}
): Promise<CloudReply> {
	const raw = body instanceof Uint8Array;
	const res = await net.fetch(`${base}${path}`, {
		method,
		headers: {
			...(body === undefined || raw ? {} : { 'content-type': 'application/json' }),
			...(token ? { authorization: `Bearer ${token}` } : {})
		},
		body: body === undefined ? undefined : raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
		signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined
	});
	const text = await res.text();
	return { status: res.status, body: text ? JSON.parse(text) : null };
}
