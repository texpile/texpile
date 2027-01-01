// what Emscripten's libc leaves out and Perl's POSIX module names
#include <errno.h>
#include <signal.h>
int sigsuspend(const sigset_t *mask) {
	errno = ENOSYS;
	return -1;
}
