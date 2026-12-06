// what Overleaf's editor sends on join, as far as Texpile reads it

export type OverleafDoc = { _id: string; name: string };
export type OverleafFileRef = { _id: string; name: string; hash?: string; created?: string };
export type OverleafFolder = {
	_id: string;
	name: string;
	docs: OverleafDoc[];
	fileRefs: OverleafFileRef[];
	folders: OverleafFolder[];
};

export type OverleafPermission = 'owner' | 'readAndWrite' | 'review' | 'readOnly';

export type OverleafJoinedProject = {
	_id: string;
	name: string;
	rootDoc_id?: string;
	compiler?: string;
	rootFolder: OverleafFolder[];
	owner?: { _id: string; first_name?: string; last_name?: string; email?: string };
	members?: { _id: string; first_name?: string; last_name?: string; email?: string; privileges?: string }[];
	trackChangesState?: boolean | Record<string, boolean>;
};

export type OverleafJoinProjectResponse = {
	publicId: string;
	project: OverleafJoinedProject;
	permissionsLevel: OverleafPermission;
	protocolVersion: number;
};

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
	/** server-relative, starting with a slash */
	path: string;
	/** sent as JSON; the CSRF token is added by the main process */
	json?: unknown;
	/** sent as multipart form data */
	form?: { fields: Record<string, string>; file?: { field: string; name: string; bytes: Uint8Array } };
	/** how to read the answer; default json */
	accept?: 'json' | 'text' | 'bytes';
};

export type OverleafResponse = { status: number; json?: unknown; text?: string; bytes?: Uint8Array };

/** the far side of a live connection said something; `disconnect` carries the reason and ends the connection */
export type OverleafSocketEvent = { connectionId: string; name: string; args: unknown[] };

export type OverleafErrorCode =
	'signed-out' | 'network' | 'forbidden' | 'not-found' | 'rate-limited' | 'server' | 'proxy-unsupported' | 'proxy-auth' | 'invalid-name';
