const FILE_WAIT_MS = 60_000;

type Waiter = { resolve(bytes: Uint8Array): void; reject(error: Error): void };

/** the bytes of host files a window asked for and waits on, one ask per file however many want it */
export class GuestFileFetches {
	private readonly waiting = new Map<string, Waiter[]>();

	get any(): boolean {
		return this.waiting.size > 0;
	}

	/** `request` asks the host for the blob the first time a file is waited on */
	ask(name: string, request: (name: string) => void): Promise<Uint8Array> {
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				const rest = (this.waiting.get(name) ?? []).filter((w) => w !== waiter);
				if (rest.length) this.waiting.set(name, rest);
				else this.waiting.delete(name);
				reject(new Error('timeout'));
			}, FILE_WAIT_MS);
			const waiter: Waiter = {
				resolve: (bytes) => (clearTimeout(timer), resolve(bytes)),
				reject: (error) => (clearTimeout(timer), reject(error))
			};
			const waiting = this.waiting.get(name) ?? [];
			this.waiting.set(name, [...waiting, waiter]);
			if (!waiting.length) request(name);
		});
	}

	/** whether anyone waited for the file, which they now have */
	settle(name: string, bytes: Uint8Array): boolean {
		const waiting = this.waiting.get(name);
		if (!waiting) return false;
		this.waiting.delete(name);
		for (const w of waiting) w.resolve(bytes);
		return true;
	}

	rejectAll(): void {
		for (const waiting of this.waiting.values()) for (const w of waiting) w.reject(new Error('offline'));
		this.waiting.clear();
	}
}
