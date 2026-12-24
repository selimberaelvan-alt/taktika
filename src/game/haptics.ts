import { Platform, Vibration } from 'react-native';

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean) {
  hapticsEnabled = enabled;
}

/** Hafif dokunsal geri bildirim (Expo Go ve Android APK uyumlu, ek bağımlılık yok) */
export function hapticTap() {
  if (hapticsEnabled && Platform.OS !== 'web') Vibration.vibrate(15);
}

export function hapticSuccess() {
  if (hapticsEnabled && Platform.OS !== 'web') Vibration.vibrate([0, 25, 40, 35]);
}

export function hapticGoal() {
  if (hapticsEnabled && Platform.OS !== 'web') Vibration.vibrate([0, 40, 50, 70]);
}
