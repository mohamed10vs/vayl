import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { IconBadge } from '../components/IconBadge';
import { PasswordField } from '../components/PasswordField';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';
import { resolvePlatform, normalizePlatformKey } from '../utils/platform';
import { generatePassword, passwordStrength } from '../utils/password';
import type { RootNavigation, ScreenRoute } from '../navigation';

export function AddEditScreen() {
  const { entries, addEntry, updateEntry } = useVault();
  const nav = useNavigation<RootNavigation>();
  const route = useRoute<ScreenRoute<'AddEdit'>>();
  const entryId: string | undefined = route.params?.entryId;
  const existing = useMemo(() => entries.find((e) => e.id === entryId), [entries, entryId]);

  const [platformInput, setPlatformInput] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existing) {
      setPlatformInput(existing.link || existing.platformName);
      setUsername(existing.username);
      setPassword(existing.password);
      setNotes(existing.notes || '');
    } else {
      const pName = route.params?.platformName || '';
      const pLink = route.params?.link || '';
      setPlatformInput(pLink || pName);
    }
  }, [existing, route.params]);

  const resolved = useMemo(() => resolvePlatform(platformInput || 'Account'), [platformInput]);
  const strength = useMemo(() => passwordStrength(password), [password]);

  const onGenerate = () => {
    setPassword(generatePassword({ length: 20, upper: true, lower: true, digits: true, symbols: true }));
  };

  const onSave = async () => {
    const nameOrLink = platformInput.trim();
    if (!nameOrLink) { Alert.alert('Missing info', 'Enter the platform name or link.'); return; }
    if (!username.trim()) { Alert.alert('Missing info', 'Enter the username or email.'); return; }
    if (!password) { Alert.alert('Missing info', 'Enter the password.'); return; }

    setSaving(true);
    try {
      const r = resolvePlatform(nameOrLink);
      const link = nameOrLink.includes('.') || nameOrLink.startsWith('http') ? nameOrLink : (existing?.link || '');
      const payload = {
        platformName: r.name,
        platformKey: r.key || normalizePlatformKey(nameOrLink),
        link: link || undefined,
        username: username.trim(),
        password,
        notes: notes.trim() || undefined,
      };
      if (existing) {
        await updateEntry(existing.id, payload);
      } else {
        await addEntry(payload);
      }
      nav.goBack();
    } catch (e) {
      Alert.alert('Error', 'Could not save the account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} style={styles.headerIconBtn} hitSlop={8}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.colors.text} />
        </Pressable>
        <Text style={styles.title}>{existing ? 'Edit account' : 'Add account'}</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.preview}>
          <IconBadge name={resolved.name} icon={resolved.icon} color={resolved.color} size={58} />
          <View style={{ marginLeft: 12, flex: 1 }}>
            <Text style={styles.previewName}>{resolved.name}</Text>
            <Text style={styles.previewHint}>Icon is detected automatically from the name or link</Text>
          </View>
        </View>

        <Text style={styles.label}>Platform link or app name</Text>
        <TextInput
          style={styles.input}
          value={platformInput}
          onChangeText={setPlatformInput}
          placeholder="e.g. tiktok.com or TikTok"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
        />

        <Text style={[styles.label, { marginTop: 16 }]}>Username / email</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          placeholder="name@example.com"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
        />

        <PasswordField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter password"
          style={{ marginTop: 16 }}
          onGenerate={onGenerate}
        />
        {password.length > 0 && (
          <View style={styles.strengthRow}>
            <View style={styles.strengthBars}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.strengthBar, { backgroundColor: i <= strength.score - 1 ? strengthColor(strength.score) : theme.colors.border }]} />
              ))}
            </View>
            <Text style={[styles.strengthText, { color: strengthColor(strength.score) }]}>{strength.label}</Text>
          </View>
        )}

        <Text style={[styles.label, { marginTop: 16 }]}>Notes (optional)</Text>
        <TextInput
          style={[styles.input, styles.notes]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Any extra notes..."
          placeholderTextColor={theme.colors.textMuted}
          multiline
          textAlignVertical="top"
        />

        <Pressable style={[styles.primaryBtn, saving && styles.btnDisabled]} onPress={onSave} disabled={saving}>
          <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : (existing ? 'Save changes' : 'Save account')}</Text>
        </Pressable>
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10 },
  headerIconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: '800' },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  preview: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 14, borderWidth: 1, borderColor: theme.colors.border, marginBottom: 18 },
  previewName: { color: theme.colors.text, fontSize: 18, fontWeight: '700', textAlign: 'left' },
  previewHint: { color: theme.colors.textMuted, fontSize: 12, marginTop: 4, textAlign: 'left' },
  label: { color: theme.colors.textMuted, marginBottom: 8, textAlign: 'left', fontSize: 13 },
  input: { backgroundColor: theme.colors.surface2, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, color: theme.colors.text, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, textAlign: 'left' },
  notes: { minHeight: 96, paddingTop: 12 },
  strengthRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 },
  strengthBars: { flexDirection: 'row', gap: 6, flex: 1 },
  strengthBar: { flex: 1, height: 5, borderRadius: 99 },
  strengthText: { fontSize: 12, fontWeight: '700', minWidth: 70, textAlign: 'right' },
  primaryBtn: { backgroundColor: theme.colors.accent, paddingVertical: 15, borderRadius: theme.radius.md, alignItems: 'center', marginTop: 24 },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#062B2A', fontWeight: '800', fontSize: 16 },
});
