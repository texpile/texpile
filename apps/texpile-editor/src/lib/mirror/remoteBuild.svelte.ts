/** what a mirror folder's remote builds with: the folder compiles there instead of running a local command */
export type RemoteBuildOutput = { pdf: Uint8Array | null; log: Uint8Array | null; blg: Uint8Array | null };

export type RemoteBuildBox = { page: number; x: number; y: number; w: number; h: number };

export type RemoteBuild = {
	/** rejects with the words to show when the remote refuses the compile */
	compile(main: string | null): Promise<RemoteBuildOutput>;
	stop(): Promise<void>;
	/** a root-relative path and a 1-based line */
	syncForward(file: string, line: number): Promise<RemoteBuildBox | null>;
	syncInverse(page: number, x: number, y: number): Promise<{ file: string; line: number } | null>;
	/** the main file as a root-relative path */
	setMainFile(main: string): Promise<void>;
};

class RemoteBuildSlot {
	current = $state.raw<RemoteBuild | null>(null);
}

export const remoteBuild = new RemoteBuildSlot();
