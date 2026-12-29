// what signs this computer in to each shared projects server, sealed by the keychain
import { keychainVault, memoryVault, SignIns } from '../git/auth/gitSignIns';

let vault: SignIns | null = null;

export function cloudVault(): SignIns {
	if (!vault) {
		const keychain = keychainVault('cloud-account.json');
		vault = keychain ? new SignIns(keychain) : new SignIns(memoryVault(), false);
	}
	return vault;
}
