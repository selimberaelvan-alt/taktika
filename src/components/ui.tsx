import React from 'react';
import { Pressable, Text, View, ViewStyle } from 'react-native';
import { cardShadow, colors, makeStyles, radius, space } from '../theme';

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionBar} />
      <Text style={styles.section}>{children}</Text>
    </View>
  );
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
        (pressed || disabled) && { opacity: 0.65 },
      ]}
    >
      <Text
        style={[
          styles.btnText,
          variant === 'primary' ? { color: colors.onAccent } : { color: colors.text },
        ]}
      >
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
    ...cardShadow(),
  },
  sectionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: space.sm,
    marginTop: space.lg,
  },
  sectionBar: {
    width: 3,
    height: 13,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  section: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  btn: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: {
    backgroundColor: colors.accent,
  },
  btnGhost: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnText: { fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  cardIcon: { width: 9, height: 12, borderRadius: 2 },
}));
