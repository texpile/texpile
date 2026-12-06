/** an id of 24 hex digits, the shape of a mongo id, which a remote's threads and messages carry too */
export function newHexCommentId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
