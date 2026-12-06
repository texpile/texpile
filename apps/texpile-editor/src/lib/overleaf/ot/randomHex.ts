function randomHex(bytes: number): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** the `meta.tc` of one tracked update; the server derives the change ids from it */
export function newTrackSeed(): string {
	return randomHex(9);
}

/** an id of the shape the server gives its own comment threads */
export function newThreadId(): string {
	return randomHex(12);
}
