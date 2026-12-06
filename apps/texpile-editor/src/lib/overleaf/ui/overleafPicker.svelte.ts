import { userData, updateUserData } from '$lib/storage/userData';
import { openOverleafMirror } from '../mirror/openOverleafMirror';
import type { OverleafAccount, OverleafProjectSummary } from '../native/overleafTypes';
import { DEFAULT_OVERLEAF_SERVER } from './overleafProjectList';

type PickerPhase = 'checking' | 'signed-out' | 'signing-in' | 'projects';

function errorCode(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

/** the state behind the Open Overleaf project dialog: account, sign-in and the project list */
export class OverleafPicker {
	phase = $state<PickerPhase>('checking');
	account = $state<OverleafAccount | null>(null);
	server = $state(userData.current.overleafServer || DEFAULT_OVERLEAF_SERVER);
	signInClosed = $state(false);
	projects = $state<OverleafProjectSummary[]>([]);
	loading = $state(false);
	query = $state('');
	/** the id of the project being opened */
	opening = $state('');
	/** an OverleafErrorCode or a message */
	error = $state('');

	/** a fresh dialog: reads the account, then lists its projects */
	async start(): Promise<void> {
		this.error = '';
		this.signInClosed = false;
		this.phase = 'checking';
		this.loading = true;
		try {
			this.account = (await window.texpileOverleaf?.account()) ?? null;
		} catch (e) {
			this.account = null;
			this.error = errorCode(e);
		}
		this.loading = false;
		if (this.account) await this.loadProjects();
		else this.phase = 'signed-out';
	}

	async signIn(): Promise<void> {
		const bridge = window.texpileOverleaf;
		if (!bridge) return;
		const server = this.server.trim().replace(/\/+$/, '') || DEFAULT_OVERLEAF_SERVER;
		this.server = server;
		this.error = '';
		this.signInClosed = false;
		this.phase = 'signing-in';
		try {
			this.account = await bridge.signIn(server);
		} catch (e) {
			this.account = null;
			this.error = errorCode(e);
		}
		if (!this.account) {
			this.signInClosed = !this.error;
			this.phase = 'signed-out';
			return;
		}
		updateUserData({ overleafServer: this.account.server });
		await this.loadProjects();
	}

	async signOut(): Promise<void> {
		await window.texpileOverleaf?.signOut();
		this.account = null;
		this.projects = [];
		this.query = '';
		this.error = '';
		this.phase = 'signed-out';
	}

	private async loadProjects(): Promise<void> {
		this.loading = true;
		this.phase = 'projects';
		try {
			this.projects = (await window.texpileOverleaf?.projects()) ?? [];
		} catch (e) {
			this.error = errorCode(e);
			this.projects = [];
			if (this.error === 'signed-out') this.phase = 'signed-out';
		} finally {
			this.loading = false;
		}
	}

	/** resolves true once the project is open */
	async open(project: OverleafProjectSummary): Promise<boolean> {
		if (this.opening) return false;
		this.error = '';
		this.opening = project.id;
		try {
			await openOverleafMirror(project);
			return true;
		} catch (e) {
			this.error = errorCode(e);
			if (this.error === 'signed-out') this.phase = 'signed-out';
			return false;
		} finally {
			this.opening = '';
		}
	}
}
