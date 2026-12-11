import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '../components/Screen';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';

type Mode = 'biometric' | 'pin' | 'pattern' | 'master';

export function LockScreen() {
  const {
    meta,
    unlockWithMasterPassword,
    unlockWithPin,
    unlockWithPattern,
    unlockWithBiometric,
    recordFailedAttempt,
    getLockoutMsRemaining,
    biometricAvailable,
    biometricEnrolled,
  } = useVault();

  const hasBio = !!meta?.biometricEnabled && biometricAvailable && biometricEnrolled;
  const hasPin = !!meta?.hasPin;
  const hasPattern = !!meta?.hasPattern;

  const initialMode: Mode = hasBio ? 'biometric' : hasPin ? 'pin' : hasPattern ? 'pattern' : 'master';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [pin, setPin] = useState('');
  const [pattern, setPattern] = useState<number[]>([]);
  const [master, setMaster] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockoutMs, setLockoutMs] = useState(getLockoutMsRemaining());

  useEffect(() => {
    const t = setInterval(() => setLockoutMs(getLockoutMsRemaining()), 500);
    return () => clearInterval(t);
  }, [getLockoutMsRemaining]);

  const lockoutActive = lockoutMs > 0;
  const lockoutText = useMemo(() => {
    if (!lockoutActive) return null;
    const s = Math.ceil(lockoutMs / 1000);
    return `محاولات كثيرة. انتظر ${s} ثانية.`;
  }, [lockoutActive, lockoutMs]);

  const onFail = useCallback(async (msg: string) => {
    setError(msg);
    const res = await recordFailedAttempt();
    if (res.lockedUntil) {
      setLockoutMs(Math.max(0, res.lockedUntil - Date.now()));
    }
  }, [recordFailedAttempt]);

  const tryBiometric = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await unlockWithBiometric();
    setBusy(false);
    if (!res.ok && res.error) setError(res.error);
  }, [busy, unlockWithBiometric]);

  useEffect(() => {
    if (mode === 'biometric' && hasBio) {
      // auto prompt
      const t = setTimeout(() => { void tryBiometric(); }, 350);
      return () => clearTimeout(t);
    }
  }, [mode, hasBio, tryBiometric]);

  const submitPin = async () => {
    if (lockoutActive) return;
    if (!/^\d{4,8}$/.test(pin)) { setError('أدخل رمز PIN.'); return; }
    setBusy(true);
    setError(null);
    const ok = await unlockWithPin(pin);
    setBusy(false);
    if (!ok) { setPin(''); await onFail('رمز PIN غير صحيح.'); }
  };

  const submitPattern = async () => {
    if (lockoutActive) return;
    if (pattern.length < 4) { setError('ارسم النمط (4 نقاط على الأقل).'); return; }
    setBusy(true);
    setError(null);
    const ok = await unlockWithPattern(pattern.join('-'));
    setBusy(false);
    if (!ok) { setPattern([]); await onFail('النمط غير صحيح.'); }
  };

  const submitMaster = async () => {
    if (!master) { setError('أدخل كلمة المرور الرئيسية.'); return; }
    setBusy(true);
    setError(null);
    const ok = await unlockWithMasterPassword(master);
    setBusy(false);
    if (!ok) { setMaster(''); await onFail('كلمة المرور الرئيسية غير صحيحة.'); }
  };

  const togglePatternNode = (n: number) => {
    if (lockoutActive || busy) return;
    setError(null);
    setPattern((prev) => (prev.includes(n) ? prev : [...prev, n]));
  };

  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons name="shield-lock-outline" size={40} color={theme.colors.accent} />
          </View>
          <Text style={styles.title}>الخزنة مقفلة</Text>
          <Text style={styles.subtitle}>أثبت هويتك لفتح كلمات المرور</Text>
        </View>

        {lockoutText ? <Text style={styles.lockout}>{lockoutText}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {mode === 'biometric' && (
          <View style={styles.block}>
            <Pressable style={styles.bioCircle} onPress={tryBiometric} disabled={busy}>
              <MaterialCommunityIcons name="fingerprint" size={56} color={theme.colors.accent} />
            </Pressable>
            <Text style={styles.bioHint}>اضغط للمسح بالبصمة</Text>
          </View>
        )}

        {mode === 'pin' && (
          <View style={styles.block}>
            <Text style={styles.label}>رمز PIN</Text>
            <TextInput
              style={styles.input}
              value={pin}
              onChangeText={(t) => { setPin(t.replace(/[^0-9]/g, '')); setError(null); }}
              placeholder="••••"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={8}
              textAlign="center"
            />
            <Pressable style={[styles.primaryBtn, (busy || lockoutActive) && styles.btnDisabled]} onPress={submitPin} disabled={busy || lockoutActive}>
              <Text style={styles.primaryBtnText}>فتح بـ PIN</Text>
            </Pressable>
          </View>
        )}

        {mode === 'pattern' && (
          <View style={styles.block}>
            <Text style={styles.label}>النمط</Text>
            <View style={styles.patternGrid}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
                const active = pattern.includes(n);
                const order = pattern.indexOf(n);
                return (
                  <Pressable key={n} style={[styles.dot, active && styles.dotActive]} onPress={() => togglePatternNode(n)}>
                    <Text style={[styles.dotText, active && styles.dotTextActive]}>{active ? order + 1 : ''}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.row}>
              <Pressable style={[styles.secondaryBtn, styles.flex]} onPress={() => { setPattern([]); setError(null); }}>
                <Text style={styles.secondaryBtnText}>مسح</Text>
              </Pressable>
              <Pressable style={[styles.primaryBtn, styles.flex, (busy || lockoutActive) && styles.btnDisabled]} onPress={submitPattern} disabled={busy || lockoutActive}>
                <Text style={styles.primaryBtnText}>فتح بالنمط</Text>
              </Pressable>
            </View>
          </View>
        )}

        {mode === 'master' && (
          <View style={styles.block}>
            <Text style={styles.label}>كلمة المرور الرئيسية</Text>
            <TextInput
              style={styles.input}
              value={master}
              onChangeText={(t) => { setMaster(t); setError(null); }}
              placeholder="أدخل كلمة المرور الرئيسية"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textAlign="right"
            />
            <Pressable style={[styles.primaryBtn, busy && styles.btnDisabled]} onPress={submitMaster} disabled={busy}>
              <Text style={styles.primaryBtnText}>فتح</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.switchRow}>
          {hasBio && mode !== 'biometric' && (
            <SwitchBtn icon="fingerprint" label="البصمة" onPress={() => { setMode('biometric'); setError(null); }} />
          )}
          {hasPin && mode !== 'pin' && (
            <SwitchBtn icon="dialpad" label="PIN" onPress={() => { setMode('pin'); setError(null); }} />
          )}
          {hasPattern && mode !== 'pattern' && (
            <SwitchBtn icon="dots-grid" label="النمط" onPress={() => { setMode('pattern'); setError(null); }} />
          )}
          {mode !== 'master' && (
            <SwitchBtn icon="key-variant" label="كلمة المرور" onPress={() => { setMode('master'); setError(null); }} />
          )}
        </View>
      </View>
    </Screen>
  );
}

function SwitchBtn({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.switchBtn} onPress={onPress}>
      <MaterialCommunityIcons name={icon} size={20} color={theme.colors.accent} />
      <Text style={styles.switchBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', paddingBottom: 30 },
  hero: { alignItems: 'center', marginBottom: 22 },
  heroIcon: { width: 84, height: 84, borderRadius: 26, backgroundColor: theme.colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 1, borderColor: theme.colors.accent + '44' },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: theme.colors.textMuted, marginTop: 8, fontSize: 14 },
  block: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 18, borderWidth: 1, borderColor: theme.colors.border },
  label: { color: theme.colors.textMuted, marginBottom: 10, textAlign: 'right' },
  input: { backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, color: theme.colors.text, paddingHorizontal: 14, paddingVertical: 14, fontSize: 18, textAlign: 'right' },
  primaryBtn: { backgroundColor: theme.colors.accent, paddingVertical: 14, borderRadius: theme.radius.md, alignItems: 'center', marginTop: 14 },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#062B2A', fontWeight: '800', fontSize: 16 },
  secondaryBtn: { backgroundColor: theme.colors.surface2, paddingVertical: 14, borderRadius: theme.radius.md, alignItems: 'center', marginTop: 14, borderWidth: 1, borderColor: theme.colors.border },
  secondaryBtnText: { color: theme.colors.text, fontWeight: '700' },
  error: { color: theme.colors.danger, textAlign: 'center', marginBottom: 10 },
  lockout: { color: theme.colors.warning, textAlign: 'center', marginBottom: 10, fontWeight: '700' },
  bioCircle: { width: 110, height: 110, borderRadius: 55, alignSelf: 'center', backgroundColor: theme.colors.accentSoft, borderWidth: 1, borderColor: theme.colors.accent + '55', alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
  bioHint: { color: theme.colors.textMuted, textAlign: 'center', marginTop: 6 },
  patternGrid: { width: 240, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 18, marginVertical: 10, direction: 'ltr' },
  dot: { width: 58, height: 58, borderRadius: 29, backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  dotActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  dotText: { color: theme.colors.textMuted, fontWeight: '800' },
  dotTextActive: { color: theme.colors.accent },
  row: { flexDirection: 'row-reverse', gap: 10 },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 20 },
  switchBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: theme.colors.surface, paddingHorizontal: 14, paddingVertical: 10, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.border },
  switchBtnText: { color: theme.colors.text, fontWeight: '600' },
});
