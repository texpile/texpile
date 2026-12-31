import { serverStorageName } from '$lib/cloud/servers/serverNames.svelte';
import type { GuestCloudLink } from './guestCloudLink.svelte';
import type { ControlPayload, FileVersion } from './protocol';
import { tellPushKept } from './pushKeptNotice';

// the room commits what is new and asks its storage before it answers
const TIMEOUT_MS = 20_000;

/** asks a shared project's room for a file's versions, null when no answer came, and passes on what it says of a push */
export class GuestVersionRequests {
	private readonly waiting = new Map<number, (r: ControlPayload | null) => void>();
	private seq = 0;

	/** send returns false when there is no session to carry the frame */
	constructor(
		private readonly link: GuestCloudLink,
		private readonly send: (p: ControlPayload) => boolean
	) {}

	/** true when the frame was the room's word on versions */
	take(payload: ControlPayload): boolean {
		if (payload.kind === 'push-kept') tellPushKept(payload.files, serverStorageName(this.link.server));
		else if (payload.kind === 'versions-result' || payload.kind === 'version-text-result') this.waiting.get(payload.reqId)?.(payload);
		else return false;
		return true;
	}

	private ask(payload: ControlPayload & { reqId: number }): Promise<ControlPayload | null> {
		return new Promise((resolve) => {
			const settle = (r: ControlPayload | null) => {
				clearTimeout(timer);
				this.waiting.delete(payload.reqId);
				resolve(r);
			};
			const timer = setTimeout(() => settle(null), TIMEOUT_MS);
			this.waiting.set(payload.reqId, settle);
			if (!this.send(payload)) settle(null);
		});
	}

	async list(file: string): Promise<FileVersion[] | null> {
		const r = await this.ask({ kind: 'versions', reqId: ++this.seq, file });
		return r?.kind === 'versions-result' ? r.versions : null;
	}

	async text(file: string, id: string): Promise<string | null> {
		const r = await this.ask({ kind: 'version-text', reqId: ++this.seq, file, id });
		return r?.kind === 'version-text-result' ? r.text : null;
	}
}
