// Metafont and gftopk as one program:  metafont mf ...  or  metafont gftopk ...
#include <string.h>

int metafont_main(int argc, char **argv);
int gftopk_main(int argc, char **argv);

int main(int argc, char **argv)
{
	if (argc < 2) return 1;
	int (*program)(int, char **) = strcmp(argv[1], "gftopk") ? metafont_main : gftopk_main;
	argv[1] = argv[0];
	return program(argc - 1, argv + 1);
}
