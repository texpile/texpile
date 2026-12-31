import { createToaster } from '@skeletonlabs/skeleton-svelte';
import { inDemo } from '$lib/demo/inDemo';

// the demo's notice stays up, so it sits over the PDF and leaves the text free
export const toaster = createToaster({ placement: inDemo ? 'bottom-end' : 'bottom' });
