import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { initials } from '../utils/platform';
import { theme } from '../theme';

type Props = {
  name: string;
  icon: string | null;
  color: string;
  size?: number;
};

export function IconBadge({ name, icon, color, size = 48 }: Props) {
  const radius = size * 0.32;
  const iconSize = size * 0.52;
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: radius, backgroundColor: color + '22', borderColor: color + '55' }]}>
      {icon ? (
        <MaterialCommunityIcons name={icon as any} size={iconSize} color={color} />
      ) : (
        <Text style={[styles.letter, { color, fontSize: size * 0.42 }]}>{initials(name)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  letter: {
    fontWeight: '800',
  },
});
