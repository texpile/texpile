// the shapes main sends over the bridge; the renderer's copy is lib/overleaf/native/overleafTypes.ts
/** name is the one Overleaf shows beside comments, empty when the account has none */
export type OverleafAccount = { server: string; userId: string; email: string; name: string };

export type OverleafProjectSummary = {
	id: string;
	name: string;
	accessLevel: string;
	lastUpdated?: string;
	ownerName?: string;
	archived?: boolean;
	trashed?: boolean;
};

export type OverleafRequest = {
	method: 'GET' | 'POST' | 'DELETE';
	path: string;
	json?: unknown;
	form?: { fields: Record<string, string>; file?: { field: string; name: string; bytes: Uint8Array } };
	accept?: 'json' | 'text' | 'bytes';
};

export type OverleafResponse = { status: number; json?: unknown; text?: string; bytes?: Uint8Array };

export type OverleafSocketEvent = { connectionId: string; name: string; args: unknown[] };
