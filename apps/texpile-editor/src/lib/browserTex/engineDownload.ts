// an engine's files on their way in, counted unpacked: Content-Length is the packed size
export class EngineDownload {
	private received = 0;
	private expected = 0;
	private told = 0;
	private readonly early = new Map<string, Promise<Uint8Array>>();

	/** `tell` gets the share that has arrived, 0 to 1 */
	constructor(private readonly tell: (share: number) => void = () => {}) {}

	expect(bytes: number): void {
		this.expected += bytes;
	}

	async fetch(url: string, range?: string): Promise<Response> {
		const response = await fetch(url, range ? { headers: { Range: range } } : undefined);
		if (!response.ok) throw new Error(`${url}: ${response.status}`);
		const counted = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
			transform: (chunk, out) => {
				this.count(chunk.byteLength);
				out.enqueue(chunk);
			}
		});
		return new Response(response.body!.pipeThrough(counted), { headers: response.headers });
	}

	async bytes(url: string, range?: string): Promise<Uint8Array> {
		const begun = this.early.get(url);
		if (begun && !range) {
			this.early.delete(url);
			return begun;
		}
		return new Uint8Array(await (await this.fetch(url, range)).arrayBuffer());
	}

	/** `bytes` hands over what this began */
	begin(url: string, size: number): void {
		if (this.early.has(url)) return;
		this.expect(size);
		const arriving = this.bytes(url);
		// whoever asks for it hears of the failure
		arriving.catch(() => {});
		this.early.set(url, arriving);
	}

	private count(bytes: number): void {
		this.received += bytes;
		if (!this.expected) return;
		const share = Math.min(1, this.received / this.expected);
		if (share < 1 && share - this.told < 0.01) return;
		this.told = share;
		this.tell(share);
	}
}
