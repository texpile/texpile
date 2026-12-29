/** the open session folder's end of the session, for the title bar's Leave */
class ActiveSessionMirror {
	finish = $state.raw<(() => Promise<void>) | null>(null);

	/** the opened folder holds the session's texts now */
	onFilled: (() => void) | null = null;

	nextFill(): Promise<void> {
		return new Promise((resolve) => (this.onFilled = resolve));
	}
}

export const activeSessionMirror = new ActiveSessionMirror();
