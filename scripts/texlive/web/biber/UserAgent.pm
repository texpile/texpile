# A bibliography at a web address, which biber downloads on the desktop: the page may not read other sites.
package HTTP::Request;
sub new { bless {} }

package LWP::UserAgent;
sub new { bless {} }
sub agent { }
sub env_proxy { }
sub request { $_[0] }
sub is_success { 0 }
sub status_line { 'the browser does not read other sites, add the file to the project' }

1;
