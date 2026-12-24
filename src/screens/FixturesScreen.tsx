import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TeamBadge } from '../components/TeamBadge';
import { Card } from '../components/ui';
import { GameState, Match } from '../game/types';
import { colors, space, makeStyles } from '../theme';

export function FixturesScreen({ game, onOpenMatch }: { game: GameState; onOpenMatch: (m: Match) => void }) {
  const [week, setWeek] = useState(Math.min(Math.max(1, game.currentWeek), game.totalWeeks));
  const team = (id: string) => game.teams.find((t) => t.id === id)!;
  const matches = game.matches.filter((m) => m.week === week);

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
      <Text style={styles.title}>Fikstür</Text>

      <View style={styles.weekNav}>
        <Pressable onPress={() => setWeek((w) => Math.max(1, w - 1))} hitSlop={12} style={styles.navBtn}>
          <Text style={styles.navTxt}>‹</Text>
        </Pressable>
        <Text style={styles.weekTxt}>{week}. Hafta</Text>
        <Pressable onPress={() => setWeek((w) => Math.min(game.totalWeeks, w + 1))} hitSlop={12} style={styles.navBtn}>
          <Text style={styles.navTxt}>›</Text>
        </Pressable>
      </View>

      <Card style={{ padding: 0 }}>
        {matches.map((m, i) => {
          const mine = m.homeId === game.userTeamId || m.awayId === game.userTeamId;
          return (
            <Pressable
              key={m.id}
              disabled={!m.played}
              onPress={() => onOpenMatch(m)}
              style={[
                styles.row,
                i < matches.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                mine && { backgroundColor: colors.surfaceAlt },
              ]}
            >
              <View style={[styles.side, { justifyContent: 'flex-end' }]}>
                <Text style={styles.name} numberOfLines={1}>{team(m.homeId).name}</Text>
                <TeamBadge team={team(m.homeId)} size={22} />
              </View>
              <Text style={[styles.score, !m.played && { color: colors.faint }]}>
                {m.played ? `${m.homeGoals} - ${m.awayGoals}` : '- : -'}
              </Text>
              <View style={styles.side}>
                <TeamBadge team={team(m.awayId)} size={22} />
                <Text style={styles.name} numberOfLines={1}>{team(m.awayId).name}</Text>
              </View>
            </Pressable>
          );
        })}
      </Card>
      <Text style={styles.hint}>Oynanmış maça dokunarak detayını gör.</Text>
    </ScrollView>
  );
}

const styles = makeStyles(() => ({
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  weekNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: space.lg },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  navTxt: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  weekTxt: { color: colors.text, fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, paddingHorizontal: space.sm },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: colors.text, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  score: { color: colors.text, fontSize: 15, fontWeight: '800', minWidth: 56, textAlign: 'center', fontVariant: ['tabular-nums'] },
  hint: { color: colors.faint, fontSize: 12, marginTop: space.sm, textAlign: 'center' },
}));
