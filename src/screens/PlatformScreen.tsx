import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { IconBadge } from '../components/IconBadge';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';
import { resolvePlatform } from '../utils/platform';
import { VaultEntry } from '../types';
import { CLIPBOARD_CLEAR_MS, COPIED_FEEDBACK_MS } from '../constants';
import type { RootNavigation, ScreenRoute } from '../navigation';

export function PlatformScreen() {
  const { entries, deleteEntry } = useVault();
  const nav = useNavigation<RootNavigation>();
  const route = useRoute<ScreenRoute<'Platform'>>();
  const platformKey = route.params.platformKey;
  const platformNameParam = route.params.platformName;

  const [visibleIds, setVisibleIds] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const wipeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drop pending timers when the screen closes, so nothing fires after unmount.
  useEffect(
    () => () => {
      if (wipeTimer.current) clearTimeout(wipeTimer.current);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    },
    [],
  );

  const list = useMemo(() => entries.filter((e) => e.platformKey === platformKey).sort((a, b) => b.updatedAt - a.updatedAt), [entries, platformKey]);
  const resolved = useMemo(() => {
    const sample = list[0];
    return resolvePlatform(sample?.link || sample?.platformName || platformNameParam || platformKey);
  }, [list, platformNameParam, platformKey]);

  const displayName = platformNameParam || resolved.name;

  const copy = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    setCopied(label);
    if (wipeTimer.current) clearTimeout(wipeTimer.current);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    // Clear the clipboard shortly after a copy so a secret does not sit there.
    wipeTimer.current = setTimeout(async () => {
      try {
        await Clipboard.setStringAsync('');
      } catch {
        // Clipboard access can fail while the app is in the background; nothing to clear then.
      }
      setCopied(null);
    }, CLIPBOARD_CLEAR_MS);
    feedbackTimer.current = setTimeout(() => setCopied((c) => (c === label ? null : c)), COPIED_FEEDBACK_MS);
  };

  const toggleVisible = (id: string) => setVisibleIds((p) => ({ ...p, [id]: !p[id] }));

  const confirmDelete = (entry: VaultEntry) => {
    Alert.alert('Delete account', `Delete "${entry.username}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void deleteEntry(entry.id); } },
    ]);
  };

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => nav.goBack()} style={styles.headerIconBtn} hitSlop={8}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.colors.text} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.title} numberOfLines={1}>{displayName}</Text>
          <Text style={styles.sub}>{list.length} {list.length === 1 ? 'account' : 'accounts'}</Text>
        </View>
        <IconBadge name={displayName} icon={resolved.icon} color={resolved.color} size={46} />
      </View>

      <FlatList
        data={list}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No accounts in this platform.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const visible = !!visibleIds[item.id];
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.username} numberOfLines={1}>{item.username || '(no username)'}</Text>
                  {item.link ? <Text style={styles.link} numberOfLines={1}>{item.link}</Text> : null}
                </View>
                <View style={styles.cardActions}>
                  <Pressable onPress={() => nav.navigate('AddEdit', { entryId: item.id })} style={styles.iconBtn} hitSlop={8}>
                    <MaterialCommunityIcons name="pencil-outline" size={20} color={theme.colors.textMuted} />
                  </Pressable>
                  <Pressable onPress={() => confirmDelete(item)} style={styles.iconBtn} hitSlop={8}>
                    <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.colors.danger} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.passwordRow}>
                <Text style={styles.passwordText} numberOfLines={1}>
                  {visible ? item.password : '•'.repeat(Math.min(Math.max(item.password.length, 8), 16))}
                </Text>
                <View style={styles.passActions}>
                  <Pressable onPress={() => copy(`pw-${item.id}`, item.password)} style={styles.iconBtn} hitSlop={8}>
                    <MaterialCommunityIcons name={copied === `pw-${item.id}` ? 'check' : 'content-copy'} size={20} color={copied === `pw-${item.id}` ? theme.colors.success : theme.colors.accent} />
                  </Pressable>
                  <Pressable onPress={() => toggleVisible(item.id)} style={styles.iconBtn} hitSlop={8}>
                    <MaterialCommunityIcons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.copyRow}>
                <Pressable style={styles.copyBtn} onPress={() => copy(`user-${item.id}`, item.username)}>
                  <MaterialCommunityIcons name={copied === `user-${item.id}` ? 'check' : 'content-copy'} size={16} color={theme.colors.accent} />
                  <Text style={styles.copyBtnText}>Copy username</Text>
                </Pressable>
                <Pressable style={styles.copyBtn} onPress={() => copy(`pw-${item.id}`, item.password)}>
                  <MaterialCommunityIcons name={copied === `pw-${item.id}` ? 'check' : 'key-outline'} size={16} color={theme.colors.accent} />
                  <Text style={styles.copyBtnText}>Copy password</Text>
                </Pressable>
              </View>

              {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
            </View>
          );
        }}
      />

      <Pressable
        style={styles.fab}
        onPress={() => nav.navigate('AddEdit', { platformName: displayName, link: list[0]?.link || '' })}
      >
        <MaterialCommunityIcons name="plus" size={30} color="#062B2A" />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10, gap: 12 },
  headerIconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  headerCenter: { flex: 1 },
  title: { color: theme.colors.text, fontSize: 24, fontWeight: '800', textAlign: 'left' },
  sub: { color: theme.colors.textMuted, marginTop: 2, textAlign: 'left' },
  list: { paddingHorizontal: 20, paddingBottom: 100, paddingTop: 6 },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: theme.colors.border },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start' },
  cardActions: { flexDirection: 'row', gap: 4 },
  username: { color: theme.colors.text, fontSize: 16, fontWeight: '700', textAlign: 'left' },
  link: { color: theme.colors.textMuted, fontSize: 12, marginTop: 3, textAlign: 'left' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: theme.colors.surface2, borderRadius: theme.radius.sm, paddingHorizontal: 10, minHeight: 46, borderWidth: 1, borderColor: theme.colors.border },
  passActions: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { padding: 8 },
  passwordText: { flex: 1, color: theme.colors.text, fontSize: 15, textAlign: 'left' },
  copyRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  copyBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: theme.radius.sm, backgroundColor: theme.colors.accentSoft, borderWidth: 1, borderColor: theme.colors.accent + '33' },
  copyBtnText: { color: theme.colors.accent, fontWeight: '700', fontSize: 12 },
  notes: { color: theme.colors.textMuted, marginTop: 10, textAlign: 'left', lineHeight: 20, fontSize: 13 },
  empty: { paddingTop: 60, alignItems: 'center' },
  emptyText: { color: theme.colors.textMuted },
  fab: { position: 'absolute', right: 24, bottom: 28, width: 62, height: 62, borderRadius: 20, backgroundColor: theme.colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
});
