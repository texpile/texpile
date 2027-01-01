#!/usr/bin/env perl
# The Perl side of biber as the browser gets it: the files of the desktop's biber, without the modules biber cannot use in a
# browser or never loads and without their documentation.
#   tree.pl <unpacked desktop biber> <perl's lib> <Errno.pm> <out>
use strict;
use warnings;
use File::Basename qw(dirname);
use File::Find qw(find);
use File::Path qw(make_path);

my ($desktop, $perl, $errno, $out) = @ARGV;
my $here = dirname($0);
my $skip = qr{^(?:
	auto/.*\.so$ |
	(?:CPAN|Compress|DBD|DBI|Date|Devel/PPPort|Dist|HTML|HTTP|LWP|Mozilla|Net|Perl|Sys/Syslog|Test|Test2|threads)(?:/|\.pm$) |
	IO/(?:Compress|Socket/SSL|Uncompress|Zlib|HTML)(?:/|\.pm$) |
	auto/(?:share/dist/DBD|DBI|Devel|Net)| .*\.pod$ | B/Deparse | Biber/bcf\.(?:rng|xsl) | Unicode/Collate/allkeys |
	Module/CoreList | ExtUtils/(?!Liblist|M[MY]|MakeMaker) | unicore/TestNorm |
	DateTime/TimeZone/(?:Africa|America|Antarctica|Asia|Australia|Europe|Indian|Pacific)/
)}x;
my %ours = ('Config.pm' => "$perl/Config.pm", 'Config_heavy.pl' => "$perl/Config_heavy.pl", 'Config_git.pl' => "$perl/Config_git.pl",
	'lib.pm' => "$perl/lib.pm", 'Errno.pm' => $errno, 'Data/Uniqid.pm' => "$here/Uniqid.pm",
	'LWP/UserAgent.pm' => "$here/UserAgent.pm", 'LWP/Protocol/https.pm' => "$here/UserAgent.pm");

sub copy {
	my ($from, $to) = @_;
	open my $in, '<:raw', $from or die "$from: $!";
	local $/;
	my $text = <$in>;
	# Opcode reads its own documentation
	if ($to =~ /\.pm$|bin\/biber$/ && $text !~ /\bDATA\b/) {
		$text =~ s/^=[a-zA-Z].*?(?:^=cut\b[^\n]*(?:\n|\z)|\z)//gms;
		$text =~ s/^__END__\r?\n.*\z/__END__\n/ms;
	}
	make_path(dirname("$out/$to"));
	open my $file, '>:raw', "$out/$to" or die "$to: $!";
	print $file $text;
	close $file or die "$to: $!";
}

find({ no_chdir => 1, wanted => sub {
	return unless -f;
	(my $name = $_) =~ s{^\Q$desktop\E/lib/}{};
	copy($_, "lib/$name") unless $name =~ $skip || $ours{$name};
} }, "$desktop/lib");
copy($ours{$_}, "lib/$_") for keys %ours;
copy("$desktop/script/biber", 'bin/biber');
