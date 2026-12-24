import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GameState, NewsItem } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { Card } from './ui';

type Filter = 'all' | NewsItem['category'];

const FILTERS: [Filter, string][] = [
  ['all', 'Tümü'],
  ['transfer', 'Transfer'],
  ['injury', 'Sağlık'],
  ['award', 'Ödül'],
  ['euro', 'Avrupa'],
];

export function InboxModal({
  visible,
  game,
  onClose,
}: {
  visible: boolean;
  game: GameState;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const feed = (game.newsFeed ?? []).filter((n) => (filter === 'all' ? true : n.category === filter));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>GELEN KUTUSU</Text>
              <Text style={styles.title}>Haber Akışı</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          <View style={styles.chips}>
            {FILTERS.map(([k, lbl]) => {
              const active = filter === k;
              return (
                <Pressable key={k} onPress={() => setFilter(k)} style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipTxt, active && { color: colors.onAccent }]}>{lbl}</Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 40 }}>
            {feed.length === 0 ? (
              <Card>
                <Text style={styles.empty}>Bu kategoride henüz haber yok.</Text>
              </Card>
            ) : (
              feed.map((n) => (
                <Card key={n.id} style={styles.item}>
                  <Text style={styles.week}>{n.week}. HAFTA</Text>
                  <Text style={styles.text}>{n.text}</Text>
                </Card>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 2 },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: space.lg, paddingTop: space.md },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  item: { gap: 4, padding: space.md },
  week: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  text: { color: colors.text, fontSize: 13, lineHeight: 18 },
  empty: { color: colors.faint, textAlign: 'center' },
}));
