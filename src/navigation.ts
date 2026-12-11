import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

/**
 * Every screen the app can navigate to and the params it takes.
 * Typing this map removes the `any` from useNavigation()/useRoute() in the screens.
 */
export type RootStackParamList = {
  Home: undefined;
  Platform: { platformKey: string; platformName?: string };
  AddEdit: { entryId?: string; platformName?: string; link?: string };
  Settings: undefined;
};

export type RootNavigation = NativeStackNavigationProp<RootStackParamList>;

export type ScreenRoute<T extends keyof RootStackParamList> = RouteProp<RootStackParamList, T>;
