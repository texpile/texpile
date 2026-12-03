/** the open session folder's end of the session, for the title bar's Leave */
class ActiveSessionMirror {
	finish = $state.raw<(() => Promise<void>) | null>(null);
}

export const activeSessionMirror = new ActiveSessionMirror();
