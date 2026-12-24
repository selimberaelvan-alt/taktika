import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MatchDetail } from '../components/MatchDetail';
import { NewspaperIcon } from '../components/NavIcons';
import { Button, Card, SectionTitle } from '../components/ui';
import { buildPostMatchHeadline } from '../game/pressAndTalk';
import { GameState, Match } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

/** Maç sonu ekranı: skor + goller, sarı/kırmızı kartlar ve dakikaları + haftanın diğer sonuçları */
export function MatchResultScreen({
  game,
  match,
  onContinue,
  onOpenMatch,
  continueLabel = 'Devam',
}: {
  game: GameState;
  match: Match;
  onContinue: () => void;
  onOpenMatch: (m: Match) => void;
  continueLabel?: string;
}) {
  const team = (id: string) => game.teams.find((t) => t.id === id)!;
  const isSuperCup = match.cupId === 'superCup';
  const isFriendly = match.cupId === 'friendly';
  const isDomestic = match.cupId === 'domestic';
  const euroCup = match.cupId && !isDomestic && !isSuperCup && !isFriendly ? (game.euroCups ?? []).find((c) => c.id === match.cupId) : null;
  const others = isSuperCup || isFriendly
    ? []
    : isDomestic
      ? (game.domesticCup?.matches ?? []).filter((m) => m.week === match.week && m.id !== match.id && m.played)
      : euroCup
        ? euroCup.matches.filter((m) => m.week === match.week && m.id !== match.id && m.played)
        : game.matches.filter((m) => m.week === match.week && m.id !== match.id && m.played);

  const headerText = isSuperCup
    ? 'SÜPER KUPA FİNALİ'
    : isFriendly
      ? `${match.roundName?.toUpperCase() ?? 'HAZIRLIK MAÇI'}`
      : isDomestic
        ? `${(game.domesticCup?.name ?? 'ÜLKE KUPASI').toUpperCase()} · ${match.roundName?.toUpperCase() ?? ''}`
        : euroCup
          ? `${euroCup.name.toUpperCase()} · ${match.roundName?.toUpperCase() ?? ''}`
          : `${match.week}. HAFTA`;

  const headline = buildPostMatchHeadline(game, match);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xl }}>
        <Text style={styles.week}>{headerText}</Text>

        {/* Maç Sonu Gazete Manşeti */}
        <View style={styles.paperBox}>
          <View style={styles.paperHeader}>
            <NewspaperIcon size={13} color={colors.accent} />
            <Text style={styles.paperTag}>{headline.paper}</Text>
          </View>
          <Text style={styles.paperTitle}>{headline.headline}</Text>
        </View>

        <MatchDetail match={match} home={team(match.homeId)} away={team(match.awayId)} />

        {others.length > 0 && (
          <>
            <SectionTitle>Haftanın Diğer Sonuçları</SectionTitle>
            <Card style={{ padding: 0 }}>
              {others.map((m, i) => (
                <Pressable
                  key={m.id}
                  onPress={() => onOpenMatch(m)}
                  style={[styles.row, i < others.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}
                >
                  <Text style={[styles.name, { textAlign: 'right' }]} numberOfLines={1}>{team(m.homeId).name}</Text>
                  <Text style={styles.score}>{m.homeGoals} - {m.awayGoals}</Text>
                  <Text style={styles.name} numberOfLines={1}>{team(m.awayId).name}</Text>
                </Pressable>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Button title={continueLabel} onPress={onContinue} />
      </View>
    </View>
  );
}

const styles = makeStyles(() => ({
  week: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textAlign: 'center', marginBottom: space.sm },
  paperBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3.5,
    borderLeftColor: colors.accent,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 11,
    marginBottom: space.md,
    gap: 4,
  },
  paperHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  paperTag: { color: colors.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, textTransform: 'uppercase' },
  paperTitle: { color: colors.text, fontSize: 13.5, fontWeight: '800', lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: space.md },
  name: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '600' },
  score: { color: colors.text, fontWeight: '800', minWidth: 56, textAlign: 'center', fontVariant: ['tabular-nums'] },
  footer: { padding: space.lg, borderTopWidth: 1, borderTopColor: colors.border },
}));
