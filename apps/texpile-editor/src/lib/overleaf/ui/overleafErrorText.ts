import { m } from '$lib/paraglide/messages';

/** the words for an OverleafErrorCode; any other message is shown as it came */
export function overleafErrorText(error: string): string {
	switch (error) {
		case 'signed-out':
			return m.overleaf_error_signed_out();
		case 'network':
			return m.overleaf_error_network();
		case 'forbidden':
			return m.overleaf_error_forbidden();
		case 'not-found':
			return m.overleaf_error_not_found();
		case 'rate-limited':
			return m.overleaf_error_rate_limited();
		case 'server':
			return m.overleaf_error_server();
		case 'proxy-unsupported':
			return m.overleaf_error_proxy_unsupported();
		case 'proxy-auth':
			return m.overleaf_error_proxy_auth();
		case 'compile-timedout':
			return m.overleaf_compile_timedout();
		case 'compile-too-recent':
			return m.overleaf_compile_too_recent();
		case 'invalid-name':
			return m.overleaf_error_invalid_name();
		case 'too-large':
			return m.overleaf_error_too_large();
		case 'compile-unavailable':
			return m.overleaf_compile_unavailable();
		default:
			return m.overleaf_error_generic({ message: error });
	}
}
