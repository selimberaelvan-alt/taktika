import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, radius, space, makeStyles } from '../theme';

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        variant === 'primary' ? styles.btnPrimary : styles.btnGhost,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[styles.btnText, variant === 'primary' ? { color: '#06120B' } : { color: colors.text }]}>
        {title}
      </Text>
    </Pressable>
  );
}

/** Sarı / kırmızı kart ikonu */
export function CardIcon({ type }: { type: 'yellow' | 'red' | 'secondYellow' }) {
  if (type === 'secondYellow') {
    return (
      <View style={{ width: 14, height: 14 }}>
        <View style={[styles.cardIcon, { backgroundColor: colors.yellow, position: 'absolute', left: 0, top: 0 }]} />
        <View style={[styles.cardIcon, { backgroundColor: colors.red, position: 'absolute', left: 4, top: 2 }]} />
      </View>
    );
  }
  return (
    <View style={{ width: 14, height: 14, justifyContent: 'center' }}>
      <View style={[styles.cardIcon, { backgroundColor: type === 'yellow' ? colors.yellow : colors.red }]} />
    </View>
  );
}

const styles = makeStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
  },
  section: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: space.sm,
    marginTop: space.lg,
  },
  btn: {
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  btnPrimary: { backgroundColor: colors.accent },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  btnText: { fontSize: 16, fontWeight: '700' },
  cardIcon: { width: 9, height: 12, borderRadius: 2 },
}));
