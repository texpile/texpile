// why a session ended, from the relay's close code
export type SessionEndReason =
	| 'host-ended'
	| 'relay-closed'
	| 'quota'
	| 'error'
	| 'no-session'
	| 'full'
	| 'paused'
	| 'too-large'
	| 'host-outdated'
	| 'guest-outdated'
	| 'app-outdated';

const JOIN_REJECTIONS = ['no-session', 'full', 'paused', 'too-large', 'host-outdated', 'guest-outdated', 'app-outdated'] as const;

/** an end that refuses the join, which the join form shows */
export function isJoinRejection(reason: SessionEndReason): reason is (typeof JOIN_REJECTIONS)[number] {
	return (JOIN_REJECTIONS as readonly string[]).includes(reason);
}

// a relay close code is authoritative for WHY the socket ended (the relay only sends 4003/4006 at
// join time, never mid-session), so the code alone maps to a reason
export function closeReason(code?: string): SessionEndReason {
	if (code === '4010') return 'quota';
	if (code === '4001') return 'host-ended';
	if (code === '4006') return 'full';
	if (code === '4003') return 'no-session';
	// a shared project whose GitHub app or repo access is gone
	if (code === '4011') return 'paused';
	if (code === '4012') return 'too-large';
	return 'relay-closed';
}
