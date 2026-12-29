// what pdfTeX takes from the XeTeX and LuaTeX objects when busytex links all three engines
#include <stdarg.h>
#include <stdio.h>

unsigned char *nameoffile;
int namelength;

void busypdftex_pdftex_fail(const char *fmt, ...);

// pdftoepdf.cc is C++, which busytex's renaming leaves out
void pdftex_fail(const char *fmt, ...)
{
	char message[1024];
	va_list args;
	va_start(args, fmt);
	vsnprintf(message, sizeof message, fmt, args);
	va_end(args);
	busypdftex_pdftex_fail("%s", message);
}
