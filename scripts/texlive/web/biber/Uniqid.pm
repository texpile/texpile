# The browser's clock moves in steps of up to a millisecond, which gave names that were read in one step the same id
package Data::Uniqid;
use strict;
use warnings;
use Exporter 'import';
our @EXPORT_OK = qw(suniqid uniqid luniqid);
our $VERSION   = '0.12';
my $last = 0;
sub suniqid { return 'u' . ++$last }
*uniqid = *luniqid = \&suniqid;
1;
