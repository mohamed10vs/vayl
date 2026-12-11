import React, { useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as IntentLauncher from 'expo-intent-launcher';
import { Screen } from '../components/Screen';
import { PasswordField } from '../components/PasswordField';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';
import { passwordStrength } from '../utils/password';
import {
  MIN_MASTER_PASSWORD_LENGTH,
  MIN_PATTERN_DOTS,
  MIN_PIN_LENGTH,
  MAX_PIN_LENGTH,
  RECOMMENDED_MASTER_PASSWORD_LENGTH,
} from '../constants';

type Step = 'master' | 'quick';

export function SetupScreen() {
  const { setupMasterPassword, finishSetup, setPin, setPattern, setBiometricEnabled, biometricAvailable, biometricEnrolled, biometricSupportedName, refreshBiometricStatus } = useVault();
  const [step, setStep] = useState<Step>('master');
  const [master, setMaster] = useState('');
  const [master2, setMaster2] = useState('');
  const [pin, setPinValue] = useState('');
  const [pattern, setPatternValue] = useState('');
  const [busy, setBusy] = useState(false);

  const strength = useMemo(() => passwordStrength(master), [master]);

  const onCreate = async () => {
    if (master.length < MIN_MASTER_PASSWORD_LENGTH) {
      Alert.alert(
        'Weak master password',
        `Use at least ${MIN_MASTER_PASSWORD_LENGTH} characters (${RECOMMENDED_MASTER_PASSWORD_LENGTH}+ recommended).`,
      );
      return;
    }
    if (master !== master2) {
      Alert.alert('Passwords do not match', 'Please re-enter the same master password.');
      return;
    }
    if (strength.score < 2) {
      Alert.alert('Password too weak', 'Add uppercase/lowercase letters, numbers, and symbols to make it stronger.');
      return;
    }
    setBusy(true);
    try {
      // Let the UI render the loading state before heavy PBKDF2 work blocks JS thread.
      await new Promise<void>((r) => setTimeout(r, 80));
      await setupMasterPassword(master);
      setStep('quick');
    } catch (e: any) {
      Alert.alert('Error', `Could not create the vault.\n\n${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const savePin = async () => {
    if (!new RegExp(`^\\d{${MIN_PIN_LENGTH},${MAX_PIN_LENGTH}}$`).test(pin)) {
      Alert.alert('Invalid PIN', `PIN must be ${MIN_PIN_LENGTH} to ${MAX_PIN_LENGTH} digits.`);
      return;
    }
    await setPin(pin);
    Alert.alert('Saved', 'PIN saved.');
  };

  const savePattern = async () => {
    const normalized = pattern.replace(/[^0-8-]/g, '');
    const nodes = normalized.split('-').filter(Boolean);
    if (nodes.length < MIN_PATTERN_DOTS) {
      Alert.alert('Invalid pattern', `Pattern must contain at least ${MIN_PATTERN_DOTS} dots. Example: 0-4-8-5-2`);
      return;
    }
    await setPattern(nodes.join('-'));
    Alert.alert('Saved', 'Pattern saved.');
  };

  const enableBio = async () => {
    await refreshBiometricStatus();
    if (!biometricAvailable) {
      Alert.alert('Not available', 'This device has no biometric hardware.');
      return;
    }
    if (!biometricEnrolled) {
      Alert.alert(
        'No fingerprint enrolled',
        'No fingerprint is enrolled on this device. Open security settings to enroll one first.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open settings', onPress: openSecuritySettings },
        ],
      );
      return;
    }
    await setBiometricEnabled(true);
    Alert.alert('Enabled', `${biometricSupportedName} has been enabled.`);
  };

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

  if (step === 'master') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <MaterialCommunityIcons name="shield-lock" size={42} color={theme.colors.accent} />
            </View>
            <Text style={styles.brand}>VAYL</Text>
            <Text style={styles.title}>Create your vault</Text>
            <Text style={styles.subtitle}>
              Your master password is the only key to decrypt your data. It cannot be recovered if you forget it.
            </Text>
          </View>

          <PasswordField
            label="Master password"
            value={master}
            onChangeText={setMaster}
            placeholder="Enter a strong password"
          />
          <View style={styles.strengthRow}>
            <View style={styles.strengthBars}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={[styles.strengthBar, { backgroundColor: i <= strength.score - 1 ? strengthColor(strength.score) : theme.colors.border }]}
                />
              ))}
            </View>
            <Text style={[styles.strengthText, { color: strengthColor(strength.score) }]}>{strength.label}</Text>
          </View>

          <PasswordField
            label="Confirm password"
            value={master2}
            onChangeText={setMaster2}
            placeholder="Re-enter master password"
            style={{ marginTop: 16 }}
          />
          {master2.length > 0 && master !== master2 ? <Text style={styles.error}>Passwords do not match.</Text> : null}

          <View style={styles.tips}>
            <Text style={styles.tipsTitle}>Tips</Text>
            <Text style={styles.tip}>• At least {MIN_MASTER_PASSWORD_LENGTH} characters ({RECOMMENDED_MASTER_PASSWORD_LENGTH}+ recommended)</Text>
            <Text style={styles.tip}>• Mix uppercase, lowercase, numbers, and symbols</Text>
            <Text style={styles.tip}>• Do not reuse a password from another service</Text>
          </View>

          <Pressable style={[styles.primaryBtn, busy && styles.btnDisabled]} onPress={onCreate} disabled={busy}>
            <Text style={styles.primaryBtnText}>{busy ? 'Creating vault...' : 'Create vault'}</Text>
          </Pressable>
          {busy ? <Text style={styles.busyNote}>Securing your vault, this may take a few seconds...</Text> : null}

          <Text style={styles.copyright}>© Mohamed Morsi</Text>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons name="lock-check" size={42} color={theme.colors.accent} />
          </View>
          <Text style={styles.title}>Quick unlock options</Text>
          <Text style={styles.subtitle}>
            Optional quick unlock methods for this device. Your master password always works.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>PIN</Text>
          <Text style={styles.cardHint}>4 to 8 digits. Quick unlock only.</Text>
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={setPinValue}
            placeholder="Example: 2468"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={8}
          />
          <Pressable style={styles.secondaryBtn} onPress={savePin}>
            <Text style={styles.secondaryBtnText}>Save PIN</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pattern</Text>
          <Text style={styles.cardHint}>
            Enter the pattern as dot numbers from 0 to 8 (left-to-right, top-to-bottom). Example: 0-4-8-5-2
          </Text>
          <TextInput
            style={styles.input}
            value={pattern}
            onChangeText={setPatternValue}
            placeholder="0-4-8-5-2"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="none"
          />
          <View style={styles.patternPreview}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
              const active = pattern.split('-').includes(String(n));
              return (
                <View key={n} style={[styles.dot, active && styles.dotActive]}>
                  <Text style={[styles.dotText, active && styles.dotTextActive]}>{n}</Text>
                </View>
              );
            })}
          </View>
          <Pressable style={styles.secondaryBtn} onPress={savePattern}>
            <Text style={styles.secondaryBtnText}>Save pattern</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{biometricSupportedName}</Text>
          <Text style={styles.cardHint}>
            Uses only fingerprints enrolled on this device (strong biometrics). The phone screen PIN/pattern is never used as a fallback.
          </Text>
          {!biometricAvailable ? (
            <Text style={styles.warning}>This device has no biometric hardware. The fingerprint option will be hidden.</Text>
          ) : !biometricEnrolled ? (
            <View>
              <Text style={styles.warning}>No fingerprint is enrolled on this device.</Text>
              <Pressable style={styles.secondaryBtn} onPress={openSecuritySettings}>
                <Text style={styles.secondaryBtnText}>Open security settings</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable style={styles.secondaryBtn} onPress={enableBio}>
              <Text style={styles.secondaryBtnText}>Enable {biometricSupportedName}</Text>
            </Pressable>
          )}
        </View>

        <Pressable style={styles.primaryBtn} onPress={() => { void finishSetup(); }}>
          <Text style={styles.primaryBtnText}>Enter vault</Text>
        </Pressable>
        <Text style={styles.footerNote}>You can change these options later in Settings.</Text>
        <Text style={styles.copyright}>© Mohamed Morsi</Text>
      </ScrollView>
    </Screen>
  );
}

function strengthColor(score: number) {
  if (score <= 1) return theme.colors.danger;
  if (score === 2) return theme.colors.warning;
  return theme.colors.success;
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 40 },
  hero: { alignItems: 'center', marginTop: 20, marginBottom: 24 },
  heroIcon: {
    width: 84, height: 84, borderRadius: 26, backgroundColor: theme.colors.accentSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    borderWidth: 1, borderColor: theme.colors.accent + '44',
  },
  brand: { color: theme.colors.accent, fontSize: 14, fontWeight: '800', letterSpacing: 4, marginBottom: 6 },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 10, paddingHorizontal: 10 },
  strengthRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 },
  strengthBars: { flexDirection: 'row', gap: 6, flex: 1 },
  strengthBar: { flex: 1, height: 5, borderRadius: 99 },
  strengthText: { fontSize: 12, fontWeight: '700', minWidth: 70, textAlign: 'right' },
  error: { color: theme.colors.danger, marginTop: 8, textAlign: 'left' },
  tips: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, padding: 14, marginTop: 20, borderWidth: 1, borderColor: theme.colors.border },
  tipsTitle: { color: theme.colors.text, fontWeight: '700', marginBottom: 8, textAlign: 'left' },
  tip: { color: theme.colors.textMuted, lineHeight: 22, textAlign: 'left' },
  primaryBtn: { backgroundColor: theme.colors.accent, paddingVertical: 15, borderRadius: theme.radius.md, alignItems: 'center', marginTop: 24 },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#062B2A', fontWeight: '800', fontSize: 16 },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: theme.colors.border },
  cardTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '700', textAlign: 'left' },
  cardHint: { color: theme.colors.textMuted, marginTop: 6, marginBottom: 12, lineHeight: 20, textAlign: 'left' },
  input: { backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, color: theme.colors.text, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, textAlign: 'left' },
  secondaryBtn: { marginTop: 12, paddingVertical: 12, borderRadius: theme.radius.md, alignItems: 'center', backgroundColor: theme.colors.accentSoft, borderWidth: 1, borderColor: theme.colors.accent + '44' },
  secondaryBtnText: { color: theme.colors.accent, fontWeight: '700' },
  warning: { color: theme.colors.warning, textAlign: 'left', lineHeight: 20 },
  patternPreview: { flexDirection: 'row', flexWrap: 'wrap', width: 180, alignSelf: 'center', marginTop: 10, gap: 10, justifyContent: 'center' },
  dot: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  dotActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  dotText: { color: theme.colors.textMuted, fontWeight: '700' },
  dotTextActive: { color: theme.colors.accent },
  footerNote: { color: theme.colors.textMuted, textAlign: 'center', marginTop: 8 },
  busyNote: { color: theme.colors.accent, textAlign: 'center', marginTop: 10, fontSize: 13 },
  copyright: { color: theme.colors.textMuted, textAlign: 'center', marginTop: 24, fontSize: 12, opacity: 0.8 },
});
