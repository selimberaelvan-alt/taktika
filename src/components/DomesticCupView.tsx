import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GameState, Match } from '../game/types';
import { colors, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Card, SectionTitle } from './ui';

export function DomesticCupView({
  game,
  onOpenMatch,
}: {
  game: GameState;
  onOpenMatch: (m: Match) => void;
}) {
  const cup = game.domesticCup;
  const team = (id: string) => game.teams.find((t) => t.id === id)!;

  if (!cup) {
    return (
      <Card>
        <Text style={styles.empty}>Ülke kupası verisi bulunamadı.</Text>
      </Card>
    );
  }

  const rounds = new Map<string, Match[]>();
  for (const m of cup.matches) {
    const key = `${m.roundName ?? 'Tur'} · ${m.week}. Hafta`;
    const list = rounds.get(key) ?? [];
    list.push(m);
    rounds.set(key, list);
  }
  const roundEntries = [...rounds.entries()].reverse();

  return (
    <View>
      {cup.formatNote && (
        <Card style={{ marginBottom: space.md, paddingVertical: space.sm }}>
          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
            🏆 {cup.formatNote}
          </Text>
        </Card>
      )}
      {cup.winnerId && (
        <Card style={styles.champCard}>
          <Text style={styles.champKicker}>🏆 {cup.name.toUpperCase()} ŞAMPİYONU</Text>
          <TeamBadge team={team(cup.winnerId)} size={54} />
          <Text style={styles.champName}>{team(cup.winnerId).name}</Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>Gelecek sezon Avrupa Kupası bileti kazandı!</Text>
        </Card>
      )}

      {roundEntries.map(([title, matches]) => (
        <View key={title}>
          <SectionTitle>{title}</SectionTitle>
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
                    <Text style={[styles.name, m.homeId === game.userTeamId && { color: colors.accent }]} numberOfLines={1}>
                      {team(m.homeId).name}
                    </Text>
                    <TeamBadge team={team(m.homeId)} size={20} />
                  </View>
                  <View style={{ alignItems: 'center', minWidth: 58 }}>
                    <Text style={[styles.score, !m.played && { color: colors.faint }]}>
                      {m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}
                    </Text>
                    {m.penaltyScore && <Text style={styles.pen}>P: {m.penaltyScore}</Text>}
                  </View>
                  <View style={styles.side}>
                    <TeamBadge team={team(m.awayId)} size={20} />
                    <Text style={[styles.name, m.awayId === game.userTeamId && { color: colors.accent }]} numberOfLines={1}>
                      {team(m.awayId).name}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = makeStyles(() => ({
  champCard: { alignItems: 'center', gap: space.sm, marginTop: space.md, borderColor: colors.accentDim },
  champKicker: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  champName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: space.sm },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { color: colors.text, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  score: { color: colors.text, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pen: { color: colors.accent, fontSize: 9, fontWeight: '700', marginTop: 1 },
  empty: { color: colors.faint, textAlign: 'center' },
}));
