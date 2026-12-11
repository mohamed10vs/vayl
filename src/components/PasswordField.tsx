import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '../theme';

type Props = {
  label: string;
  value: string;
  onChangeText?: (t: string) => void;
  placeholder?: string;
  editable?: boolean;
  style?: ViewStyle;
  onGenerate?: () => void;
};

export function PasswordField({ label, value, onChangeText, placeholder, editable = true, style, onGenerate }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={style}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textMuted}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          editable={editable}
          textAlign="right"
        />
        {onGenerate ? (
          <Pressable onPress={onGenerate} style={styles.iconBtn} hitSlop={8}>
            <MaterialCommunityIcons name="auto-fix" size={22} color={theme.colors.accent} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => setVisible((v) => !v)} style={styles.iconBtn} hitSlop={8}>
          <MaterialCommunityIcons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={theme.colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: theme.colors.textMuted, marginBottom: 8, textAlign: 'right', fontSize: 13 },
  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: theme.colors.surface2,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    minHeight: 52,
  },
  input: {
    flex: 1,
    color: theme.colors.text,
    fontSize: 16,
    paddingVertical: 10,
    textAlign: 'right',
  },
  iconBtn: { paddingHorizontal: 6, paddingVertical: 6, marginLeft: 4 },
});
