import { MAX_GUESTS } from '$lib/collab/protocol';
import { m } from '$lib/paraglide/messages';

/** why a join failed, in words; `version` is the Texpile version an outdated side needs */
export function joinErrorText(err: string, version: string, cloud: boolean): string {
	if (err === 'invalid-code') return m.session_error_invalid_code();
	if (err === 'no-session') return cloud ? m.session_error_link_removed() : m.session_error_no_session();
	if (err === 'link-removed') return m.session_error_link_removed();
	if (err === 'cloud-unavailable') return m.session_error_cloud_unavailable();
	if (err === 'paused') return m.session_error_paused();
	if (err === 'too-large') return m.session_error_too_large();
	if (err === 'session-full') return cloud ? m.session_error_project_full({ max: MAX_GUESTS }) : m.session_error_full();
	if (err === 'host-outdated' && cloud) return m.session_error_server_outdated();
	if (err === 'host-outdated') return m.session_error_host_outdated({ version });
	if (err === 'guest-outdated') return m.session_error_guest_outdated({ version });
	if (err === 'app-outdated') return m.session_error_app_outdated({ version });
	return m.session_error_generic({ message: err });
}
