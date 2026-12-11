import React, { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as IntentLauncher from 'expo-intent-launcher';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';
import {
  DEFAULT_AUTO_LOCK_SECONDS,
  MAX_AUTO_LOCK_SECONDS,
  MIN_AUTO_LOCK_SECONDS,
  MIN_MASTER_PASSWORD_LENGTH,
  MIN_PATTERN_DOTS,
  MIN_PIN_LENGTH,
  MAX_PIN_LENGTH,
} from '../constants';
import type { RootNavigation } from '../navigation';

export function SettingsScreen() {
  const nav = useNavigation<RootNavigation>();
  const {
    meta,
    changeMasterPassword,
    setPin,
    setPattern,
    setBiometricEnabled,
    setAutoLockSeconds,
    exportBackup,
    importBackup,
    biometricAvailable,
    biometricEnrolled,
    biometricSupportedName,
    refreshBiometricStatus,
    lock,
  } = useVault();

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pin, setPinValue] = useState('');
  const [pattern, setPatternValue] = useState('');
  const [autoLock, setAutoLock] = useState(String(meta?.autoLockSeconds ?? DEFAULT_AUTO_LOCK_SECONDS));
  const [backupPw, setBackupPw] = useState('');
  const [importPw, setImportPw] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { void refreshBiometricStatus(); }, [refreshBiometricStatus]);
  useEffect(() => { setAutoLock(String(meta?.autoLockSeconds ?? DEFAULT_AUTO_LOCK_SECONDS)); }, [meta?.autoLockSeconds]);

  const openSecuritySettings = async () => {
    try {
      if (Platform.OS === 'android') {
        await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.SECURITY_SETTINGS);
      } else {
        await Linking.openSettings();
      }
    } catch {
      await Linking.openSettings();
    }
  };

  const onChangePassword = async () => {
    if (!currentPw || !newPw) { Alert.alert('Missing info', 'Enter current and new master password.'); return; }
    if (newPw.length < MIN_MASTER_PASSWORD_LENGTH) {
      Alert.alert('Weak password', `New master password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPw !== newPw2) { Alert.alert('Mismatch', 'Password confirmation does not match.'); return; }
    setBusy(true);
    await new Promise<void>((r) => setTimeout(r, 80));
    const ok = await changeMasterPassword(currentPw, newPw);
    setBusy(false);
    if (!ok) { Alert.alert('Error', 'Current master password is incorrect.'); return; }
    setCurrentPw(''); setNewPw(''); setNewPw2('');
    Alert.alert('Done', 'Master password changed. Old backups still require the old password.');
  };

  const onSavePin = async () => {
    if (!new RegExp(`^\\d{${MIN_PIN_LENGTH},${MAX_PIN_LENGTH}}$`).test(pin)) {
      Alert.alert('Invalid PIN', `PIN must be ${MIN_PIN_LENGTH} to ${MAX_PIN_LENGTH} digits.`);
      return;
    }
    await setPin(pin);
    setPinValue('');
    Alert.alert('Saved', 'PIN saved.');
  };

  const onRemovePin = async () => {
    await setPin(null);
    Alert.alert('Done', 'PIN removed.');
  };

  const onSavePattern = async () => {
    const nodes = pattern.replace(/[^0-8-]/g, '').split('-').filter(Boolean);
    if (nodes.length < MIN_PATTERN_DOTS) {
      Alert.alert('Invalid pattern', `Pattern must contain at least ${MIN_PATTERN_DOTS} dots. Example: 0-4-8-5-2`);
      return;
    }
    await setPattern(nodes.join('-'));
    setPatternValue('');
    Alert.alert('Saved', 'Pattern saved.');
  };

  const onRemovePattern = async () => {
    await setPattern(null);
    Alert.alert('Done', 'Pattern removed.');
  };

  const onToggleBio = async () => {
    await refreshBiometricStatus();
    if (meta?.biometricEnabled) {
      await setBiometricEnabled(false);
      Alert.alert('Done', 'Biometric unlock disabled.');
      return;
    }
    if (!biometricAvailable) { Alert.alert('Not available', 'This device has no biometric hardware.'); return; }
    if (!biometricEnrolled) {
      Alert.alert('No fingerprint enrolled', 'No fingerprint is enrolled on this device. Open security settings to enroll one first.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: openSecuritySettings },
      ]);
      return;
    }
    await setBiometricEnabled(true);
    Alert.alert('Done', `${biometricSupportedName} enabled.`);
  };

  const onSaveAutoLock = async () => {
    const n = parseInt(autoLock, 10);
    if (Number.isNaN(n) || n < MIN_AUTO_LOCK_SECONDS || n > MAX_AUTO_LOCK_SECONDS) {
      Alert.alert('Invalid value', `Enter a value between ${MIN_AUTO_LOCK_SECONDS} and ${MAX_AUTO_LOCK_SECONDS} seconds.`);
      return;
    }
    await setAutoLockSeconds(n);
    Alert.alert('Saved', 'Auto-lock time saved.');
  };

  const onExport = async () => {
    if (!backupPw) { Alert.alert('Missing password', 'Enter your master password to export the backup.'); return; }
    setBusy(true);
    await new Promise<void>((r) => setTimeout(r, 80));
    try {
      const json = await exportBackup(backupPw);
      const name = `vayl-backup-${new Date().toISOString().slice(0, 10)}.vayl`;
      const path = FileSystem.cacheDirectory + name;
      await FileSystem.writeAsStringAsync(path, json);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(path, { mimeType: 'application/octet-stream', dialogTitle: 'Export backup', UTI: 'public.data' });
      } else {
        Alert.alert('Done', `Backup created: ${path}`);
      }
      setBackupPw('');
    } catch {
      Alert.alert('Error', 'Could not export. Make sure the master password is correct.');
    } finally {
      setBusy(false);
    }
  };

  const onImport = async () => {
    if (!importPw) { Alert.alert('Missing password', 'Enter the master password for this backup file.'); return; }
    setBusy(true);
    await new Promise<void>((r) => setTimeout(r, 80));
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]?.uri) { setBusy(false); return; }
      const json = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const ok = await importBackup(importPw, json);
      setBusy(false);
      if (!ok) { Alert.alert('Error', 'Could not import backup. Check the file and password.'); return; }
      setImportPw('');
      Alert.alert('Imported', 'Backup imported. Please set up PIN/pattern/fingerprint for this device in Settings.', [{ text: 'OK' }]);
    } catch {
      setBusy(false);
      Alert.alert('Error', 'Could not read the file.');
    }
  };

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} style={styles.headerIconBtn} hitSlop={8}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.colors.text} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="Master password">
          <Input label="Current password" value={currentPw} onChangeText={setCurrentPw} secure />
          <Input label="New password" value={newPw} onChangeText={setNewPw} secure />
          <Input label="Confirm new password" value={newPw2} onChangeText={setNewPw2} secure />
          <ActionBtn label="Change master password" onPress={onChangePassword} disabled={busy} />
        </Section>

        <Section title="PIN">
          <Text style={styles.hint}>Status: {meta?.hasPin ? 'Enabled' : 'Disabled'} (4-8 digits)</Text>
          <Input label="New PIN" value={pin} onChangeText={(t) => setPinValue(t.replace(/[^0-9]/g, ''))} secure keyboardType="number-pad" maxLength={8} />
          <ActionBtn label="Save PIN" onPress={onSavePin} />
          {meta?.hasPin ? <ActionBtn label="Remove PIN" onPress={onRemovePin} tone="danger" /> : null}
        </Section>

        <Section title="Pattern">
          <Text style={styles.hint}>Status: {meta?.hasPattern ? 'Enabled' : 'Disabled'}. Enter dots 0-8 separated by - (example: 0-4-8-5-2)</Text>
          <Input label="New pattern" value={pattern} onChangeText={setPatternValue} placeholder="0-4-8-5-2" />
          <PatternPreview pattern={pattern} />
          <ActionBtn label="Save pattern" onPress={onSavePattern} />
          {meta?.hasPattern ? <ActionBtn label="Remove pattern" onPress={onRemovePattern} tone="danger" /> : null}
        </Section>

        <Section title={biometricSupportedName}>
          {!biometricAvailable ? (
            <Text style={styles.warning}>This device has no biometric hardware. The fingerprint option is hidden.</Text>
          ) : !biometricEnrolled ? (
            <View>
              <Text style={styles.warning}>No fingerprint is enrolled on this device yet.</Text>
              <ActionBtn label="Open security settings to enroll fingerprint" onPress={openSecuritySettings} />
            </View>
          ) : (
            <View>
              <Text style={styles.hint}>Status: {meta?.biometricEnabled ? 'Enabled' : 'Disabled'}</Text>
              <ActionBtn label={meta?.biometricEnabled ? `Disable ${biometricSupportedName}` : `Enable ${biometricSupportedName}`} onPress={onToggleBio} tone={meta?.biometricEnabled ? 'danger' : 'primary'} />
            </View>
          )}
          <Text style={styles.hintSmall}>Note: Only fingerprints enrolled on the device are used. The phone screen PIN/pattern is never used as a fallback.</Text>
        </Section>

        <Section title="Auto-lock">
          <Text style={styles.hint}>Lock the vault after leaving the app (seconds). Default: {DEFAULT_AUTO_LOCK_SECONDS}</Text>
          <Input
            label={`Seconds (${MIN_AUTO_LOCK_SECONDS} - ${MAX_AUTO_LOCK_SECONDS})`}
            value={autoLock}
            onChangeText={setAutoLock}
            keyboardType="number-pad"
          />
          <ActionBtn label="Save" onPress={onSaveAutoLock} />
        </Section>

        <Section title="Backup">
          <Text style={styles.hint}>Exports an encrypted file (AES-256-GCM) protected by your master password. You can save or share it.</Text>
          <Input label="Master password for export" value={backupPw} onChangeText={setBackupPw} secure />
          <ActionBtn label="Export backup" onPress={onExport} disabled={busy} />
          <View style={styles.divider} />
          <Text style={styles.hint}>Import replaces current vault data on this device. After import, set up PIN/pattern/fingerprint for this device.</Text>
          <Input label="Backup master password" value={importPw} onChangeText={setImportPw} secure />
          <ActionBtn label="Import backup" onPress={onImport} disabled={busy} />
        </Section>

        <Section title="Session">
          <ActionBtn label="Lock vault now" onPress={lock} tone="danger" />
        </Section>

        <Text style={styles.footer}>VAYL - Offline encrypted vault</Text>
        <Text style={styles.footer}>(c) Mohamed Morsi. All rights reserved.</Text>
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Input(props: { label: string; value: string; onChangeText: (t: string) => void; secure?: boolean; placeholder?: string; keyboardType?: any; maxLength?: number }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.inputLabel}>{props.label}</Text>
      <TextInput
        style={styles.input}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={theme.colors.textMuted}
        secureTextEntry={props.secure}
        autoCapitalize="none"
        keyboardType={props.keyboardType}
        maxLength={props.maxLength}
      />
    </View>
  );
}

function ActionBtn({ label, onPress, tone = 'primary', disabled }: { label: string; onPress: () => void; tone?: 'primary' | 'danger'; disabled?: boolean }) {
  return (
    <Pressable style={[styles.actionBtn, tone === 'danger' && styles.actionBtnDanger, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={disabled}>
      <Text style={[styles.actionBtnText, tone === 'danger' && styles.actionBtnTextDanger]}>{label}</Text>
    </Pressable>
  );
}

function PatternPreview({ pattern }: { pattern: string }) {
  const nodes = pattern.split('-').filter(Boolean);
  return (
    <View style={styles.patternPreview}>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
        const active = nodes.includes(String(n));
        return (
          <View key={n} style={[styles.dot, active && styles.dotActive]}>
            <Text style={[styles.dotText, active && styles.dotTextActive]}>{n}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10 },
  headerIconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: '800' },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  section: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: theme.colors.border },
  sectionTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '800', textAlign: 'left', marginBottom: 10 },
  hint: { color: theme.colors.textMuted, textAlign: 'left', marginBottom: 10, lineHeight: 20, fontSize: 13 },
  hintSmall: { color: theme.colors.textMuted, textAlign: 'left', marginTop: 10, lineHeight: 20, fontSize: 12 },
  warning: { color: theme.colors.warning, textAlign: 'left', lineHeight: 20, marginBottom: 8 },
  inputLabel: { color: theme.colors.textMuted, marginBottom: 6, textAlign: 'left', fontSize: 12 },
  input: { backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, color: theme.colors.text, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, textAlign: 'left' },
  actionBtn: { marginTop: 6, paddingVertical: 12, borderRadius: theme.radius.md, alignItems: 'center', backgroundColor: theme.colors.accentSoft, borderWidth: 1, borderColor: theme.colors.accent + '44' },
  actionBtnDanger: { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger + '44' },
  actionBtnText: { color: theme.colors.accent, fontWeight: '700' },
  actionBtnTextDanger: { color: theme.colors.danger },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 14 },
  patternPreview: { flexDirection: 'row', flexWrap: 'wrap', width: 150, alignSelf: 'center', marginVertical: 8, gap: 8, justifyContent: 'center' },
  dot: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  dotActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  dotText: { color: theme.colors.textMuted, fontWeight: '700', fontSize: 12 },
  dotTextActive: { color: theme.colors.accent },
  footer: { color: theme.colors.textMuted, textAlign: 'center', marginTop: 6, fontSize: 12 },
});

