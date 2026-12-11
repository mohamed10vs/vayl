import React, { useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as IntentLauncher from 'expo-intent-launcher';
import { Screen } from '../components/Screen';
import { PasswordField } from '../components/PasswordField';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';
import { passwordStrength } from '../utils/password';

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

  const canContinue = master.length >= 10 && master === master2 && strength.score >= 2;

  const onCreate = async () => {
    if (!canContinue) {
      Alert.alert('تنبيه', 'أدخل كلمة مرور رئيسية قوية (10 أحرف على الأقل) مع تأكيد مطابق.');
      return;
    }
    setBusy(true);
    try {
      await setupMasterPassword(master);
      setStep('quick');
    } catch (e) {
      Alert.alert('خطأ', 'تعذر إنشاء الخزنة. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  const savePin = async () => {
    if (!/^\d{4,8}$/.test(pin)) {
      Alert.alert('تنبيه', 'رمز PIN يجب أن يكون من 4 إلى 8 أرقام.');
      return;
    }
    await setPin(pin);
    Alert.alert('تم', 'تم حفظ رمز PIN.');
  };

  const savePattern = async () => {
    // pattern is entered as digits like 0-2-4-6-8 for simplicity
    const normalized = pattern.replace(/[^0-8-]/g, '');
    const nodes = normalized.split('-').filter(Boolean);
    if (nodes.length < 4) {
      Alert.alert('تنبيه', 'النمط يجب أن يحتوي 4 نقاط على الأقل. مثال: 0-4-8-5-2');
      return;
    }
    await setPattern(nodes.join('-'));
    Alert.alert('تم', 'تم حفظ النمط.');
  };

  const enableBio = async () => {
    await refreshBiometricStatus();
    if (!biometricAvailable) {
      Alert.alert('غير متاح', 'لا يوجد عتاد بصمة على هذا الجهاز.');
      return;
    }
    if (!biometricEnrolled) {
      Alert.alert(
        'لا توجد بصمة مسجلة',
        'لم يتم تسجيل أي بصمة على الجهاز. افتح إعدادات الأمان لتسجيل بصمة أولاً.',
        [
          { text: 'إلغاء', style: 'cancel' },
          { text: 'فتح الإعدادات', onPress: openSecuritySettings },
        ],
      );
      return;
    }
    await setBiometricEnabled(true);
    Alert.alert('تم', `تم تفعيل ${biometricSupportedName}.`);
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
            <Text style={styles.title}>أنشئ خزنتك الآمنة</Text>
            <Text style={styles.subtitle}>
              هذه الكلمة هي المفتاح الوحيد لفك تشفير بياناتك. لا يمكن استعادتها إذا نُسيت.
            </Text>
          </View>

          <PasswordField
            label="كلمة المرور الرئيسية"
            value={master}
            onChangeText={setMaster}
            placeholder="أدخل كلمة مرور قوية"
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
            label="تأكيد كلمة المرور"
            value={master2}
            onChangeText={setMaster2}
            placeholder="أعد إدخال كلمة المرور"
            style={{ marginTop: 16 }}
          />
          {master2.length > 0 && master !== master2 ? <Text style={styles.error}>كلمتا المرور غير متطابقتين.</Text> : null}

          <View style={styles.tips}>
            <Text style={styles.tipsTitle}>نصائح:</Text>
            <Text style={styles.tip}>• 10 أحرف على الأقل (يفضل 14+)</Text>
            <Text style={styles.tip}>• مزيج من أحرف كبيرة وصغيرة وأرقام ورموز</Text>
            <Text style={styles.tip}>• لا تستخدم كلمة مرور مستعملة في مكان آخر</Text>
          </View>

          <Pressable style={[styles.primaryBtn, (!canContinue || busy) && styles.btnDisabled]} onPress={onCreate} disabled={!canContinue || busy}>
            <Text style={styles.primaryBtnText}>{busy ? 'جارٍ الإنشاء...' : 'إنشاء الخزنة'}</Text>
          </Pressable>
        </ScrollView>
      </Screen>
    );
  }

  // quick unlock step
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons name="lock-check" size={42} color={theme.colors.accent} />
          </View>
          <Text style={styles.title}>خيارات الفتح السريع</Text>
          <Text style={styles.subtitle}>
            اختر طرق فتح سريعة اختيارية لهذا الجهاز. كلمة المرور الرئيسية ستعمل دائماً.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>رمز PIN</Text>
          <Text style={styles.cardHint}>4 إلى 8 أرقام. للفتح السريع فقط.</Text>
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={setPinValue}
            placeholder="مثال: 2468"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={8}
            textAlign="right"
          />
          <Pressable style={styles.secondaryBtn} onPress={savePin}>
            <Text style={styles.secondaryBtnText}>حفظ PIN</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>النمط</Text>
          <Text style={styles.cardHint}>
            أدخل النمط كسلسلة نقاط من 0 إلى 8 (من اليسار للأعلى إلى اليمين للأسفل). مثال: 0-4-8-5-2
          </Text>
          <TextInput
            style={styles.input}
            value={pattern}
            onChangeText={setPatternValue}
            placeholder="0-4-8-5-2"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="none"
            textAlign="right"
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
            <Text style={styles.secondaryBtnText}>حفظ النمط</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{biometricSupportedName}</Text>
          <Text style={styles.cardHint}>
            تُستخدم البصمة المسجلة على الجهاز فقط (بصمة قوية). لن يُستخدم PIN/نمط الشاشة كبديل.
          </Text>
          {!biometricAvailable ? (
            <Text style={styles.warning}>لا يوجد عتاد بصمة على هذا الجهاز. سيتم إخفاء خيار البصمة.</Text>
          ) : !biometricEnrolled ? (
            <View>
              <Text style={styles.warning}>لا توجد بصمة مسجلة على الجهاز.</Text>
              <Pressable style={styles.secondaryBtn} onPress={openSecuritySettings}>
                <Text style={styles.secondaryBtnText}>فتح إعدادات الأمان</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable style={styles.secondaryBtn} onPress={enableBio}>
              <Text style={styles.secondaryBtnText}>تفعيل {biometricSupportedName}</Text>
            </Pressable>
          )}
        </View>

        <Pressable style={styles.primaryBtn} onPress={() => { void finishSetup(); }}>
          <Text style={styles.primaryBtnText}>الدخول إلى الخزنة</Text>
        </Pressable>
        <Text style={styles.footerNote}>يمكنك تغيير هذه الخيارات لاحقاً من الإعدادات.</Text>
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
  title: { color: theme.colors.text, fontSize: 26, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: theme.colors.textMuted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 10, paddingHorizontal: 10 },
  strengthRow: { flexDirection: 'row-reverse', alignItems: 'center', marginTop: 10, gap: 10 },
  strengthBars: { flexDirection: 'row-reverse', gap: 6, flex: 1 },
  strengthBar: { flex: 1, height: 5, borderRadius: 99 },
  strengthText: { fontSize: 12, fontWeight: '700', minWidth: 70, textAlign: 'left' },
  error: { color: theme.colors.danger, marginTop: 8, textAlign: 'right' },
  tips: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, padding: 14, marginTop: 20, borderWidth: 1, borderColor: theme.colors.border },
  tipsTitle: { color: theme.colors.text, fontWeight: '700', marginBottom: 8, textAlign: 'right' },
  tip: { color: theme.colors.textMuted, lineHeight: 22, textAlign: 'right' },
  primaryBtn: { backgroundColor: theme.colors.accent, paddingVertical: 15, borderRadius: theme.radius.md, alignItems: 'center', marginTop: 24 },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#062B2A', fontWeight: '800', fontSize: 16 },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: theme.colors.border },
  cardTitle: { color: theme.colors.text, fontSize: 18, fontWeight: '700', textAlign: 'right' },
  cardHint: { color: theme.colors.textMuted, marginTop: 6, marginBottom: 12, lineHeight: 20, textAlign: 'right' },
  input: { backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, color: theme.colors.text, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, textAlign: 'right' },
  secondaryBtn: { marginTop: 12, paddingVertical: 12, borderRadius: theme.radius.md, alignItems: 'center', backgroundColor: theme.colors.accentSoft, borderWidth: 1, borderColor: theme.colors.accent + '44' },
  secondaryBtnText: { color: theme.colors.accent, fontWeight: '700' },
  warning: { color: theme.colors.warning, textAlign: 'right', lineHeight: 20 },
  patternPreview: { flexDirection: 'row-reverse', flexWrap: 'wrap', width: 180, alignSelf: 'center', marginTop: 10, gap: 10, justifyContent: 'center' },
  dot: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  dotActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  dotText: { color: theme.colors.textMuted, fontWeight: '700' },
  dotTextActive: { color: theme.colors.accent },
  footerNote: { color: theme.colors.textMuted, textAlign: 'center', marginTop: 8 },
});
