import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../components/Screen';
import { IconBadge } from '../components/IconBadge';
import { useVault } from '../context/VaultContext';
import { theme } from '../theme';
import { resolvePlatform } from '../utils/platform';
import { VaultEntry } from '../types';

export type PlatformGroupItem = {
  key: string;
  name: string;
  icon: string | null;
  color: string;
  count: number;
};

export function HomeScreen() {
  const { entries, lock } = useVault();
  const nav = useNavigation<any>();
  const [q, setQ] = useState('');

  const groups = useMemo(() => {
    const query = q.trim().toLowerCase();
    const filtered = query
      ? entries.filter((e) => {
          const hay = `${e.platformName} ${e.username} ${e.link || ''} ${e.notes || ''}`.toLowerCase();
          return hay.includes(query);
        })
      : entries;

    const map = new Map<string, PlatformGroupItem>();
    for (const e of filtered) {
      const existing = map.get(e.platformKey);
      if (existing) {
        existing.count += 1;
      } else {
        const resolved = resolvePlatform(e.link || e.platformName);
        map.set(e.platformKey, {
          key: e.platformKey,
          name: e.platformName || resolved.name,
          icon: resolved.icon,
          color: resolved.color,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [entries, q]);

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Pressable onPress={lock} style={styles.headerIconBtn} hitSlop={8}>
            <MaterialCommunityIcons name="lock-outline" size={24} color={theme.colors.text} />
          </Pressable>
          <Text style={styles.title}>خزنتي</Text>
          <Pressable onPress={() => nav.navigate('Settings')} style={styles.headerIconBtn} hitSlop={8}>
            <MaterialCommunityIcons name="cog-outline" size={24} color={theme.colors.text} />
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <MaterialCommunityIcons name="magnify" size={22} color={theme.colors.textMuted} />
          <TextInput
            style={styles.search}
            value={q}
            onChangeText={setQ}
            placeholder="ابحث عن منصة أو حساب..."
            placeholderTextColor={theme.colors.textMuted}
            textAlign="right"
          />
          {q.length > 0 && (
            <Pressable onPress={() => setQ('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color={theme.colors.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={groups}
        keyExtractor={(item) => item.key}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="shield-key-outline" size={54} color={theme.colors.textMuted} />
            <Text style={styles.emptyTitle}>لا توجد حسابات بعد</Text>
            <Text style={styles.emptyText}>اضغط على زر + لإضافة أول حساب.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => nav.navigate('Platform', { platformKey: item.key, platformName: item.name })}>
            <View style={styles.cardLeft}>
              <MaterialCommunityIcons name="chevron-left" size={22} color={theme.colors.textMuted} />
              <View style={styles.countPill}>
                <Text style={styles.countText}>{item.count}</Text>
              </View>
            </View>
            <View style={styles.cardMid}>
              <Text style={styles.cardTitle} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.cardSub}>{item.count} {item.count === 1 ? 'حساب' : 'حسابات'}</Text>
            </View>
            <IconBadge name={item.name} icon={item.icon} color={item.color} />
          </Pressable>
        )}
      />

      <Pressable style={styles.fab} onPress={() => nav.navigate('AddEdit', {})}>
        <MaterialCommunityIcons name="plus" size={30} color="#062B2A" />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  headerTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  headerIconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '800' },
  searchWrap: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, minHeight: 50 },
  search: { flex: 1, color: theme.colors.text, fontSize: 15, paddingVertical: 10, marginHorizontal: 8, textAlign: 'right' },
  list: { paddingHorizontal: 20, paddingBottom: 100, paddingTop: 6 },
  card: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: theme.colors.border },
  cardMid: { flex: 1, marginHorizontal: 12 },
  cardTitle: { color: theme.colors.text, fontSize: 17, fontWeight: '700', textAlign: 'right' },
  cardSub: { color: theme.colors.textMuted, marginTop: 4, textAlign: 'right', fontSize: 13 },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  countPill: { minWidth: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.accentSoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  countText: { color: theme.colors.accent, fontWeight: '800', fontSize: 12 },
  empty: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 30 },
  emptyTitle: { color: theme.colors.text, fontSize: 20, fontWeight: '700', marginTop: 16 },
  emptyText: { color: theme.colors.textMuted, marginTop: 8, textAlign: 'center', lineHeight: 22 },
  fab: { position: 'absolute', left: 24, bottom: 28, width: 62, height: 62, borderRadius: 20, backgroundColor: theme.colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
});
