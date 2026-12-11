import * as SecureStore from 'expo-secure-store';

const DATA_KEY = 'pp_data_key_b64'; // the raw vault data key, stored in Keystore-backed SecureStore
const BIOMETRIC_ENABLED = 'pp_bio_enabled'; // '1' or '0' mirror (source of truth is meta)

export async function saveDataKeyToSecureStore(dataKeyB64: string): Promise<void> {
  await SecureStore.setItemAsync(DATA_KEY, dataKeyB64, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getDataKeyFromSecureStore(): Promise<string | null> {
  return SecureStore.getItemAsync(DATA_KEY);
}

export async function deleteDataKeyFromSecureStore(): Promise<void> {
  await SecureStore.deleteItemAsync(DATA_KEY);
}

export async function setBiometricFlag(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED, enabled ? '1' : '0');
}

export async function getBiometricFlag(): Promise<boolean> {
  const v = await SecureStore.getItemAsync(BIOMETRIC_ENABLED);
  return v === '1';
}
