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

export function SettingsScreen() {
  const nav = useNavigation<any>();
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
  const [autoLock, setAutoLock] = useState(String(meta?.autoLockSeconds ?? 30));
  const [backupPw, setBackupPw] = useState('');
  const [importPw, setImportPw] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { void refreshBiometricStatus(); }, [refreshBiometricStatus]);
  useEffect(() => { setAutoLock(String(meta?.autoLockSeconds ?? 30)); }, [meta?.autoLockSeconds]);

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
    if (!currentPw || !newPw) { Alert.alert('تنبيه', 'أدخل كلمة المرور الحالية والجديدة.'); return; }
    if (newPw.length < 10) { Alert.alert('تنبيه', 'كلمة المرور الجديدة يجب أن تكون 10 أحرف على الأقل.'); return; }
    if (newPw !== newPw2) { Alert.alert('تنبيه', 'تأكيد كلمة المرور غير مطابق.'); return; }
    setBusy(true);
    const ok = await changeMasterPassword(currentPw, newPw);
    setBusy(false);
    if (!ok) { Alert.alert('خطأ', 'كلمة المرور الحالية غير صحيحة.'); return; }
    setCurrentPw(''); setNewPw(''); setNewPw2('');
    Alert.alert('تم', 'تم تغيير كلمة المرور الرئيسية. النسخ الاحتياطية القديمة تحتاج كلمة المرور القديمة لفتحها.');
  };

  const onSavePin = async () => {
    if (!/^\d{4,8}$/.test(pin)) { Alert.alert('تنبيه', 'رمز PIN يجب أن يكون من 4 إلى 8 أرقام.'); return; }
    await setPin(pin);
    setPinValue('');
    Alert.alert('تم', 'تم حفظ رمز PIN.');
  };

  const onRemovePin = async () => {
    await setPin(null);
    Alert.alert('تم', 'تم حذف رمز PIN.');
  };

  const onSavePattern = async () => {
    const nodes = pattern.replace(/[^0-8-]/g, '').split('-').filter(Boolean);
    if (nodes.length < 4) { Alert.alert('تنبيه', 'النمط يجب أن يحتوي 4 نقاط على الأقل. مثال: 0-4-8-5-2'); return; }
    await setPattern(nodes.join('-'));
    setPatternValue('');
    Alert.alert('تم', 'تم حفظ النمط.');
  };

  const onRemovePattern = async () => {
    await setPattern(null);
    Alert.alert('تم', 'تم حذف النمط.');
  };

  const onToggleBio = async () => {
    await refreshBiometricStatus();
    if (meta?.biometricEnabled) {
      await setBiometricEnabled(false);
      Alert.alert('تم', 'تم إيقاف البصمة.');
      return;
    }
    if (!biometricAvailable) { Alert.alert('غير متاح', 'لا يوجد عتاد بصمة على هذا الجهاز.'); return; }
    if (!biometricEnrolled) {
      Alert.alert('لا توجد بصمة مسجلة', 'لم يتم تسجيل أي بصمة على الجهاز. افتح إعدادات الأمان لتسجيل بصمة أولاً.', [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'فتح الإعدادات', onPress: openSecuritySettings },
      ]);
      return;
    }
    await setBiometricEnabled(true);
    Alert.alert('تم', `تم تفعيل ${biometricSupportedName}.`);
  };

  const onSaveAutoLock = async () => {
    const n = parseInt(autoLock, 10);
    if (Number.isNaN(n) || n < 10 || n > 600) { Alert.alert('تنبيه', 'أدخل مدة بين 10 و 600 ثانية.'); return; }
    await setAutoLockSeconds(n);
    Alert.alert('تم', 'تم حفظ مدة القفل التلقائي.');
  };

  const onExport = async () => {
    if (!backupPw) { Alert.alert('تنبيه', 'أدخل كلمة المرور الرئيسية لتصدير النسخة الاحتياطية.'); return; }
    setBusy(true);
    try {
      const json = await exportBackup(backupPw);
      const name = `password-pro-backup-${new Date().toISOString().slice(0, 10)}.ppvault`;
      const path = FileSystem.cacheDirectory + name;
      await FileSystem.writeAsStringAsync(path, json);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(path, { mimeType: 'application/octet-stream', dialogTitle: 'تصدير النسخة الاحتياطية', UTI: 'public.data' });
      } else {
        Alert.alert('تم', `تم إنشاء الملف: ${path}`);
      }
      setBackupPw('');
    } catch (e: any) {
      Alert.alert('خطأ', 'تعذر التصدير. تأكد من كلمة المرور الرئيسية.');
    } finally {
      setBusy(false);
    }
  };

  const onImport = async () => {
    if (!importPw) { Alert.alert('تنبيه', 'أدخل كلمة المرور الرئيسية الخاصة بالنسخة الاحتياطية.'); return; }
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]?.uri) { setBusy(false); return; }
      const json = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const ok = await importBackup(importPw, json);
      setBusy(false);
      if (!ok) { Alert.alert('خطأ', 'تعذر استيراد النسخة. تأكد من الملف وكلمة المرور.'); return; }
      setImportPw('');
      Alert.alert('تم', 'تم استيراد النسخة الاحتياطية. يرجى إعداد PIN/النمط/البصمة لهذا الجهاز من الإعدادات.', [
        { text: 'حسناً' },
      ]);
    } catch {
      setBusy(false);
      Alert.alert('خطأ', 'تعذر قراءة الملف.');
    }
  };

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} style={styles.headerIconBtn} hitSlop={8}>
          <MaterialCommunityIcons name="arrow-right" size={24} color={theme.colors.text} />
        </Pressable>
        <Text style={styles.title}>الإعدادات</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="كلمة المرور الرئيسية">
          <Input label="كلمة المرور الحالية" value={currentPw} onChangeText={setCurrentPw} secure />
          <Input label="كلمة المرور الجديدة" value={newPw} onChangeText={setNewPw} secure />
          <Input label="تأكيد الجديدة" value={newPw2} onChangeText={setNewPw2} secure />
          <ActionBtn label="تغيير كلمة المرور" onPress={onChangePassword} disabled={busy} />
        </Section>

        <Section title="رمز PIN">
          <Text style={styles.hint}>الحالة: {meta?.hasPin ? 'مفعّل' : 'غير مفعّل'} (4-8 أرقام)</Text>
          <Input label="PIN جديد" value={pin} onChangeText={(t) => setPinValue(t.replace(/[^0-9]/g, ''))} secure keyboardType="number-pad" maxLength={8} />
          <ActionBtn label="حفظ PIN" onPress={onSavePin} />
          {meta?.hasPin ? <ActionBtn label="حذف PIN" onPress={onRemovePin} tone="danger" /> : null}
        </Section>

        <Section title="النمط">
          <Text style={styles.hint}>الحالة: {meta?.hasPattern ? 'مفعّل' : 'غير مفعّل'}. أدخل النمط كنقاط 0-8 مفصولة بـ - (مثال: 0-4-8-5-2)</Text>
          <Input label="نمط جديد" value={pattern} onChangeText={setPatternValue} placeholder="0-4-8-5-2" />
          <PatternPreview pattern={pattern} />
          <ActionBtn label="حفظ النمط" onPress={onSavePattern} />
          {meta?.hasPattern ? <ActionBtn label="حذف النمط" onPress={onRemovePattern} tone="danger" /> : null}
        </Section>

        <Section title={biometricSupportedName}>
          {!biometricAvailable ? (
            <Text style={styles.warning}>لا يوجد عتاد بصمة على هذا الجهاز. خيار البصمة مخفي من شاشة القفل.</Text>
          ) : !biometricEnrolled ? (
            <View>
              <Text style={styles.warning}>لم يتم تسجيل بصمة على الجهاز بعد.</Text>
              <ActionBtn label="فتح إعدادات الأمان لتسجيل بصمة" onPress={openSecuritySettings} />
            </View>
          ) : (
            <View>
              <Text style={styles.hint}>الحالة: {meta?.biometricEnabled ? 'مفعّل' : 'غير مفعّل'}</Text>
              <ActionBtn label={meta?.biometricEnabled ? `إيقاف ${biometricSupportedName}` : `تفعيل ${biometricSupportedName}`} onPress={onToggleBio} tone={meta?.biometricEnabled ? 'danger' : 'primary'} />
            </View>
          )}
          <Text style={styles.hintSmall}>ملاحظة: تُستخدم البصمة المسجلة على الجهاز فقط، ولا يُستخدم PIN/نمط الشاشة كبديل.</Text>
        </Section>

        <Section title="القفل التلقائي">
          <Text style={styles.hint}>قفل الخزنة بعد مغادرة التطبيق (بالثواني). الافتراضي: 30</Text>
          <Input label="الثواني (10 - 600)" value={autoLock} onChangeText={setAutoLock} keyboardType="number-pad" />
          <ActionBtn label="حفظ" onPress={onSaveAutoLock} />
        </Section>

        <Section title="النسخ الاحتياطي">
          <Text style={styles.hint}>يتم تصدير ملف مشفر (AES-256-GCM) بكلمة المرور الرئيسية. يمكنك حفظه أو مشاركته.</Text>
          <Input label="كلمة المرور الرئيسية للتصدير" value={backupPw} onChangeText={setBackupPw} secure />
          <ActionBtn label="تصدير نسخة احتياطية" onPress={onExport} disabled={busy} />
          <View style={styles.divider} />
          <Text style={styles.hint}>الاستيراد يستبدل البيانات الحالية على هذا الجهاز. بعد الاستيراد ستحتاج لإعداد PIN/النمط/البصمة لهذا الجهاز.</Text>
          <Input label="كلمة المرور الرئيسية للنسخة الاحتياطية" value={importPw} onChangeText={setImportPw} secure />
          <ActionBtn label="استيراد نسخة احتياطية" onPress={onImport} disabled={busy} />
        </Section>

        <Section title="الجلسة">
          <ActionBtn label="قفل الخزنة الآن" onPress={lock} tone="danger" />
        </Section>

        <Text style={styles.footer}>Password Pro — تخزين محلي مشفر بالكامل، بدون اتصال.</Text>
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
        textAlign="right"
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
  header: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10 },
  headerIconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: '800' },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  section: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: theme.colors.border },
  sectionTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '800', textAlign: 'right', marginBottom: 10 },
  hint: { color: theme.colors.textMuted, textAlign: 'right', marginBottom: 10, lineHeight: 20, fontSize: 13 },
  hintSmall: { color: theme.colors.textMuted, textAlign: 'right', marginTop: 10, lineHeight: 20, fontSize: 12 },
  warning: { color: theme.colors.warning, textAlign: 'right', lineHeight: 20, marginBottom: 8 },
  inputLabel: { color: theme.colors.textMuted, marginBottom: 6, textAlign: 'right', fontSize: 12 },
  input: { backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, color: theme.colors.text, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, textAlign: 'right' },
  actionBtn: { marginTop: 6, paddingVertical: 12, borderRadius: theme.radius.md, alignItems: 'center', backgroundColor: theme.colors.accentSoft, borderWidth: 1, borderColor: theme.colors.accent + '44' },
  actionBtnDanger: { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger + '44' },
  actionBtnText: { color: theme.colors.accent, fontWeight: '700' },
  actionBtnTextDanger: { color: theme.colors.danger },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 14 },
  patternPreview: { flexDirection: 'row', flexWrap: 'wrap', width: 150, alignSelf: 'center', marginVertical: 8, gap: 8, justifyContent: 'center', direction: 'ltr' },
  dot: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  dotActive: { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
  dotText: { color: theme.colors.textMuted, fontWeight: '700', fontSize: 12 },
  dotTextActive: { color: theme.colors.accent },
  footer: { color: theme.colors.textMuted, textAlign: 'center', marginTop: 8, marginBottom: 20, fontSize: 12 },
});
