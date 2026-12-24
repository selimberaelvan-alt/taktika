import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LEAGUES } from '../data/teams';
import { computeEuroTable } from '../game/europe';
import { EuroCupId, GameState, Match } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Card, SectionTitle } from './ui';

export function EuropeView({
  game,
  onOpenMatch,
}: {
  game: GameState;
  onOpenMatch: (m: Match) => void;
}) {
  const [cupId, setCupId] = useState<EuroCupId>('ucl');
  const [viewMode, setViewMode] = useState<'table' | 'matches'>('table');
  const cups = game.euroCups ?? [];
  const cup = cups.find((c) => c.id === cupId) ?? cups[0];
  const team = (id: string) => game.teams.find((t) => t.id === id);

  const euroTable = useMemo(() => (cup ? computeEuroTable(cup) : []), [cup]);

  if (!cup) {
    return (
      <Card>
        <Text style={styles.empty}>Avrupa kupaları verisi bulunamadı.</Text>
      </Card>
    );
  }

  const hasLeagueTable = euroTable.length > 0;

  // Turlara göre grupla (en yeni tur üstte)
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
      <View style={styles.chips}>
        {cups.map((c) => {
          const active = c.id === cup.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => setCupId(c.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipTxt, active && { color: colors.onAccent }]}>
                {c.id === 'ucl' ? '🥇 Altın' : c.id === 'uel' ? '🥈 Gümüş' : '🥉 Bronz'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {cup.winnerId && team(cup.winnerId) && (
        <Card style={styles.champCard}>
          <Text style={styles.champKicker}>🏆 {cup.name.toUpperCase()} ŞAMPİYONU</Text>
          <TeamBadge team={team(cup.winnerId)!} size={54} />
          <Text style={styles.champName}>{team(cup.winnerId)!.name}</Text>
        </Card>
      )}

      {hasLeagueTable && (
        <View style={styles.modeRow}>
          <Pressable
            onPress={() => setViewMode('table')}
            style={[styles.modeBtn, viewMode === 'table' && styles.modeActive]}
          >
            <Text style={[styles.modeTxt, viewMode === 'table' && { color: colors.onAccent }]}>
              Lig Tablosu ({euroTable.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode('matches')}
            style={[styles.modeBtn, viewMode === 'matches' && styles.modeActive]}
          >
            <Text style={[styles.modeTxt, viewMode === 'matches' && { color: colors.onAccent }]}>
              Maçlar & Turlar
            </Text>
          </Pressable>
        </View>
      )}

      {hasLeagueTable && viewMode === 'table' && (
        <>
          <SectionTitle>{cup.name} · Lig Aşaması</SectionTitle>
          <Card style={{ padding: 0 }}>
            <View style={[styles.tRow, styles.tHead]}>
              <Text style={[styles.tPos, styles.tHeadTxt]}>#</Text>
              <Text style={[styles.tTeam, styles.tHeadTxt]}>Takım</Text>
              {['O', 'G', 'B', 'M', 'AV', 'P'].map((h) => (
                <Text key={h} style={[styles.tNum, styles.tHeadTxt, h === 'AV' && { width: 28 }]}>
                  {h}
                </Text>
              ))}
            </View>
            {euroTable.map((r, i) => {
              const t = team(r.teamId);
              if (!t) return null;
              const mine = r.teamId === game.userTeamId;
              const zone = i < 8 ? colors.accent : i < 24 ? colors.blue : colors.red;
              return (
                <View key={r.teamId} style={[styles.tRow, mine && { backgroundColor: colors.surfaceAlt }]}>
                  <View style={[styles.zone, { backgroundColor: zone }]} />
                  <Text style={styles.tPos}>{i + 1}</Text>
                  <View style={[styles.tTeam, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                    <TeamBadge team={t} size={16} />
                    <Text style={[styles.tName, mine && { color: colors.accent }]} numberOfLines={1}>
                      {t.name}
                    </Text>
                  </View>
                  <Text style={styles.tNum}>{r.played}</Text>
                  <Text style={styles.tNum}>{r.won}</Text>
                  <Text style={styles.tNum}>{r.drawn}</Text>
                  <Text style={styles.tNum}>{r.lost}</Text>
                  <Text style={[styles.tNum, { width: 28 }]}>{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</Text>
                  <Text style={[styles.tNum, { color: colors.text, fontWeight: '800' }]}>{r.points}</Text>
                </View>
              );
            })}
          </Card>
          <Text style={styles.legendTxt}>
            🟢 İlk 8: Doğrudan Son 16 · 🔵 9–24: Çift Ayaklı Play-Off · 🔴 25–36: Elendi
          </Text>
        </>
      )}

      {(!hasLeagueTable || viewMode === 'matches') &&
        roundEntries.map(([title, matches]) => (
          <View key={title}>
            <SectionTitle>{title}</SectionTitle>
            <Card style={{ padding: 0 }}>
              {matches.map((m, i) => {
                const ht = team(m.homeId);
                const at = team(m.awayId);
                if (!ht || !at) return null;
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
                        {ht.name}
                      </Text>
                      <TeamBadge team={ht} size={18} />
                    </View>
                    <View style={{ alignItems: 'center', minWidth: 54 }}>
                      <Text style={[styles.score, !m.played && { color: colors.faint }]}>
                        {m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}
                      </Text>
                      {m.penaltyScore && <Text style={styles.pen}>P: {m.penaltyScore}</Text>}
                    </View>
                    <View style={styles.side}>
                      <TeamBadge team={at} size={18} />
                      <Text style={[styles.name, m.awayId === game.userTeamId && { color: colors.accent }]} numberOfLines={1}>
                        {at.name}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          </View>
        ))}

      {(cup.q3Seeds?.length ?? 0) > 0 && (
        <>
          <SectionTitle>3. Ön Eleme Seri Başları ({cup.q3Seeds!.length})</SectionTitle>
          <Card style={styles.seedsWrap}>
            {cup.q3Seeds!.map((id) => {
              const t = team(id);
              if (!t) return null;
              const mine = id === game.userTeamId;
              return (
                <View key={id} style={[styles.seedPill, mine && { borderColor: colors.accent }]}>
                  <TeamBadge team={t} size={15} />
                  <Text style={[styles.seedTxt, mine && { color: colors.accent }]}>{t.name}</Text>
                </View>
              );
            })}
          </Card>
        </>
      )}

      {(cup.qpoSeeds?.length ?? 0) > 0 && (
        <>
          <SectionTitle>Play-Off Turu Seri Başları ({cup.qpoSeeds!.length})</SectionTitle>
          <Card style={styles.seedsWrap}>
            {cup.qpoSeeds!.map((id) => {
              const t = team(id);
              if (!t) return null;
              const mine = id === game.userTeamId;
              return (
                <View key={id} style={[styles.seedPill, mine && { borderColor: colors.accent }]}>
                  <TeamBadge team={t} size={15} />
                  <Text style={[styles.seedTxt, mine && { color: colors.accent }]}>{t.name}</Text>
                </View>
              );
            })}
          </Card>
        </>
      )}

      {cup.waitingSeeds.length > 0 && (
        <>
          <SectionTitle>
            {cup.stage === 'ko_po' ? 'Son 16 Seri Başları' : 'Lig Aşamasında Bekleyenler'} ({cup.waitingSeeds.length})
          </SectionTitle>
          <Card style={styles.seedsWrap}>
            {cup.waitingSeeds.map((id) => {
              const t = team(id);
              if (!t) return null;
              const mine = id === game.userTeamId;
              return (
                <View key={id} style={[styles.seedPill, mine && { borderColor: colors.accent }]}>
                  <TeamBadge team={t} size={15} />
                  <Text style={[styles.seedTxt, mine && { color: colors.accent }]}>{t.name}</Text>
                </View>
              );
            })}
          </Card>
        </>
      )}

      <SectionTitle>Oynanabilir Ligler Kontenjanı</SectionTitle>
      <Card style={{ gap: 6 }}>
        {LEAGUES.map((l) => (
          <View key={l.id} style={styles.quotaRow}>
            <Text style={styles.quotaLeague}>{l.name}</Text>
            <Text style={styles.quotaVals}>
              Altın: {l.spots.ucl} · Gümüş: {l.spots.uel} · Bronz: {l.spots.uecl}
            </Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = makeStyles(() => ({
  chips: { flexDirection: 'row', gap: 6, marginTop: space.md },
  chip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTxt: { color: colors.text, fontSize: 12, fontWeight: '800' },
  modeRow: { flexDirection: 'row', gap: 6, marginTop: space.sm },
  modeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  modeActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  modeTxt: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  champCard: { alignItems: 'center', gap: space.sm, marginTop: space.md, borderColor: colors.accentDim },
  champKicker: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  champName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  tRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, paddingRight: space.sm },
  tHead: { borderBottomWidth: 1, borderBottomColor: colors.border },
  tHeadTxt: { color: colors.faint, fontSize: 10, fontWeight: '700' },
  zone: { position: 'absolute', left: 0, top: 5, bottom: 5, width: 3, borderRadius: 2 },
  tPos: { color: colors.muted, width: 24, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  tTeam: { flex: 1 },
  tName: { color: colors.text, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  tNum: { color: colors.muted, width: 21, textAlign: 'center', fontSize: 11, fontVariant: ['tabular-nums'] },
  legendTxt: { color: colors.faint, fontSize: 11, marginTop: 6, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: space.sm },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { color: colors.text, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  score: { color: colors.text, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pen: { color: colors.accent, fontSize: 9, fontWeight: '700', marginTop: 1 },
  seedsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  seedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  seedTxt: { color: colors.text, fontSize: 11, fontWeight: '600' },
  quotaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quotaLeague: { color: colors.text, fontSize: 12, fontWeight: '600' },
  quotaVals: { color: colors.muted, fontSize: 11 },
  empty: { color: colors.faint, textAlign: 'center' },
}));
