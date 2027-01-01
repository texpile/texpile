// \input|"kpsewhich ..." without a shell, the one pipe packages open by themselves: hardwrap in the tufte classes asks for
// max_print_line this way. Linked before the C library, whose popen always fails in the browser.
#include <stdio.h>
#include <string.h>
#include <kpathsea/kpathsea.h>

static char answer[4096];
static const char *separators = " '\"";

static const char *value_of(const char *option, const char *name)
{
	size_t length = strlen(name);
	if (strncmp(option, name, length)) return NULL;
	if (option[length] == '=') return option + length + 1;
	return option[length] ? NULL : strtok(NULL, separators);
}

FILE *popen(const char *command, const char *mode)
{
	char words[1024];
	if (*mode != 'r' || strlen(command) >= sizeof words) return NULL;
	strcpy(words, command);
	char *word = strtok(words, separators);
	if (!word || strcmp(word, "kpsewhich")) return NULL;
	string found = NULL;
	while ((word = strtok(NULL, separators))) {
		const char *value;
		if (*word == '-') {
			word += word[1] == '-' ? 2 : 1;
			if ((value = value_of(word, "var-value"))) found = kpse_var_value(value);
			else if ((value = value_of(word, "expand-var"))) found = kpse_var_expand(value);
			else if ((value = value_of(word, "expand-path"))) found = kpse_path_expand(value);
			else if (!value_of(word, "progname")) value_of(word, "format");
		} else {
			found = kpse_find_tex(word);
			if (!found) found = kpse_find_file(word, kpse_bib_format, false);
		}
	}
	int length = snprintf(answer, sizeof answer, "%s%s", found ? found : "", found ? "\n" : "");
	// an empty stream cannot be opened in memory
	return length ? fmemopen(answer, length, "r") : fopen("/dev/null", "r");
}

int pclose(FILE *pipe)
{
	return fclose(pipe);
}
