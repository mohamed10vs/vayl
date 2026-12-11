import 'react-native-gesture-handler';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ScreenCapture from 'expo-screen-capture';
import { StatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { VaultProvider, useVault } from './src/context/VaultContext';
import type { RootStackParamList } from './src/navigation';
import { SetupScreen } from './src/screens/SetupScreen';
import { LockScreen } from './src/screens/LockScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { PlatformScreen } from './src/screens/PlatformScreen';
import { AddEditScreen } from './src/screens/AddEditScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { theme } from './src/theme';

// Ensure LTR layout.
if (I18nManager.isRTL) {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.colors.accent,
    background: theme.colors.bg,
    card: theme.colors.surface,
    text: theme.colors.text,
    border: theme.colors.border,
    notification: theme.colors.accent,
  },
};

function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  const glow = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true, easing: Easing.out(Easing.cubic) }),
        Animated.spring(scale, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
      Animated.delay(900),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 350, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1.03, duration: 350, useNativeDriver: true }),
      ]),
    ]).start(() => onDone());
  }, [glow, onDone, opacity, scale]);

  return (
    <View style={splashStyles.wrap}>
      <Animated.View style={[splashStyles.center, { opacity, transform: [{ scale }] }]}>
        <Animated.View style={[splashStyles.glow, { opacity: glow }]} />
        <View style={splashStyles.mark}>
          <MaterialCommunityIcons name="shield-lock-outline" size={54} color={theme.colors.accent} />
        </View>
        <Text style={splashStyles.name}>VAYL</Text>
        <Text style={splashStyles.tag}>YOUR PRIVATE VAULT</Text>
      </Animated.View>
      <Animated.View style={{ opacity }}>
        <Text style={splashStyles.by}>Mohamed Morsi</Text>
        <Text style={splashStyles.copy}>© 2026</Text>
      </Animated.View>
    </View>
  );
}

function Root() {
  const { ready, initialized, locked } = useVault();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    // Block screenshots / screen recording (FLAG_SECURE on Android)
    ScreenCapture.preventScreenCaptureAsync().catch(() => {});
    return () => {
      ScreenCapture.allowScreenCaptureAsync().catch(() => {});
    };
  }, []);

  if (showSplash) {
    return <AnimatedSplash onDone={() => setShowSplash(false)} />;
  }

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={theme.colors.accent} />
      </View>
    );
  }

  if (!initialized) {
    return <SetupScreen />;
  }

  if (locked) {
    return <LockScreen />;
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Platform" component={PlatformScreen} />
        <Stack.Screen name="AddEdit" component={AddEditScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <VaultProvider>
        <StatusBar style="light" backgroundColor={theme.colors.bg} />
        <Root />
      </VaultProvider>
    </SafeAreaProvider>
  );
}

const splashStyles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 70 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: theme.colors.accentSoft, top: '30%' },
  mark: { width: 110, height: 110, borderRadius: 34, backgroundColor: '#132A2B', borderWidth: 1.5, borderColor: theme.colors.accent + '66', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  name: { color: '#ECF2F7', fontSize: 52, fontWeight: '900', letterSpacing: 8 },
  tag: { color: '#7A96A0', fontSize: 12, letterSpacing: 4, marginTop: 10, fontWeight: '600' },
  by: { color: '#B8C7CF', fontSize: 15, textAlign: 'center', fontWeight: '600' },
  copy: { color: '#6E808A', fontSize: 12, textAlign: 'center', marginTop: 6 },
});
