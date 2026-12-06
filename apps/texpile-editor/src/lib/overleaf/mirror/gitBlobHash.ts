/** the hash Overleaf keeps for a file, which is git's blob hash */
export async function gitBlobHash(bytes: Uint8Array): Promise<string> {
	const header = new TextEncoder().encode(`blob ${bytes.byteLength}\0`);
	const all = new Uint8Array(header.byteLength + bytes.byteLength);
	all.set(header);
	all.set(bytes, header.byteLength);
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
	return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
