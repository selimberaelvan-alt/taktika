import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ClubProfileModal } from '../components/ClubProfileModal';
import { DomesticCupView } from '../components/DomesticCupView';
import { EuropeView } from '../components/EuropeView';
import { TeamBadge } from '../components/TeamBadge';
import { Card, SectionTitle } from '../components/ui';
import { getLeague, LEAGUES } from '../data/teams';
import { computeTable } from '../game/table';
import { GameState, LeagueId, Match, Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

const PURPLE = '#9B6BFF';
const LIME = '#8CE99A';
const CYAN = '#38D9A9';

interface TableZone {
  start: number; // 0-based inclusive
  end: number;   // 0-based inclusive
  label: string;
  color: string;
}

function getZonesForLeague(leagueId: LeagueId, total: number, division: 1 | 2 = 1): TableZone[] {
  const relStart = Math.max(0, total - 3);
  if (division === 2) {
    return [
      { start: 0, end: 1, label: 'Üst Lig (Direkt Yükselme)', color: colors.accent },
      { start: 2, end: 5, label: 'Yükselme Play-Off', color: colors.blue },
      { start: relStart, end: total - 1, label: 'Alt Küme Hattı', color: colors.red },
    ];
  }
  if (leagueId === 'tr') {
    return [
      { start: 0, end: 0, label: 'Avrupa Altın Kupası', color: colors.accent },
      { start: 1, end: 1, label: 'Avrupa Altın Ön Elemeleri', color: LIME },
      { start: 2, end: 2, label: 'Avrupa Gümüş Ön Elemeleri', color: colors.blue },
      { start: 3, end: 4, label: 'Avrupa Bronz Ön Elemeleri', color: CYAN },
      { start: relStart, end: total - 1, label: 'Küme Düşme Hattı', color: colors.red },
    ];
  }
  if (leagueId === 'fra') {
    return [
      { start: 0, end: 2, label: 'Avrupa Altın Kupası', color: colors.accent },
      { start: 3, end: 3, label: 'Avrupa Altın Ön Elemeleri', color: LIME },
      { start: 4, end: 5, label: 'Avrupa Gümüş Kupası', color: colors.blue },
      { start: 6, end: 6, label: 'Avrupa Bronz Play-Off', color: CYAN },
      { start: relStart, end: total - 1, label: 'Küme Düşme Hattı', color: colors.red },
    ];
  }
  // İngiltere, İspanya, İtalya, Almanya
  return [
    { start: 0, end: 3, label: 'Avrupa Altın Kupası', color: colors.accent },
    { start: 4, end: 5, label: 'Avrupa Gümüş Kupası', color: colors.blue },
    { start: 6, end: 6, label: 'Avrupa Bronz Play-Off', color: CYAN },
    { start: relStart, end: total - 1, label: 'Küme Düşme Hattı', color: colors.red },
  ];
}

export function TableScreen({
  game,
  onOpenMatch,
  onBuy,
  onSignBosman,
  onToggleShortlist,
  onBlockTransfer,
}: {
  game: GameState;
  onOpenMatch: (m: Match) => void;
  onBuy: (playerId: string, cashPrice: number, contractYears: number, wage: number, swapPlayerId?: string, releaseClause?: number) => void;
  onSignBosman: (playerId: string, years: number, wage: number, releaseClause?: number) => void;
  onToggleShortlist: (playerId: string) => void;
  onBlockTransfer: (playerId: string) => void;
}) {
  const [subTab, setSubTab] = useState<'league' | 'cup' | 'europe'>('league');
  const [viewLeague, setViewLeague] = useState<LeagueId>(game.leagueId);
  const [viewMyDiv1, setViewMyDiv1] = useState(false);
  const [inspect, setInspect] = useState<{ team: Team; rank?: number; points?: number } | null>(null);
  const myTable = useMemo(() => computeTable(game), [game]);
  const isMyLeague = viewLeague === game.leagueId;
  const userInDiv2 = (game.division ?? 1) === 2;
  const showingOwnDiv1 = isMyLeague && userInDiv2 && viewMyDiv1;
  const activeDiv: 1 | 2 = isMyLeague && !showingOwnDiv1 ? (game.division ?? 1) : 1;
  const table = isMyLeague && !showingOwnDiv1 ? myTable : (game.otherTables?.[viewLeague] ?? []);
  const league = getLeague(viewLeague);
  const team = (id: string) => game.teams.find((t) => t.id === id)!;
  const scorers = useMemo(
    () => [...game.players].filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 10),
    [game],
  );
  const assisters = useMemo(
    () => [...game.players].filter((p) => (p.assists ?? 0) > 0).sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0)).slice(0, 10),
    [game],
  );

  const zones = useMemo(
    () => getZonesForLeague(viewLeague, table.length, activeDiv),
    [viewLeague, table.length, activeDiv],
  );

  // Aktif ligde her takımın son 5 maç formu (G / B / M)
  const formMap = useMemo(() => {
    const map = new Map<string, ('W' | 'D' | 'L')[]>();
    if (!isMyLeague || showingOwnDiv1) return map;
    const played = [...game.matches].filter((m) => m.played).sort((a, b) => a.week - b.week);
    const push = (id: string, res: 'W' | 'D' | 'L') => {
      const arr = map.get(id) ?? [];
      arr.push(res);
      if (arr.length > 5) arr.shift();
      map.set(id, arr);
    };
    for (const m of played) {
      if (m.homeGoals > m.awayGoals) {
        push(m.homeId, 'W');
        push(m.awayId, 'L');
      } else if (m.awayGoals > m.homeGoals) {
        push(m.homeId, 'L');
        push(m.awayId, 'W');
      } else {
        push(m.homeId, 'D');
        push(m.awayId, 'D');
      }
    }
    return map;
  }, [game.matches, isMyLeague, showingOwnDiv1]);

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
      <Text style={styles.title}>
        {subTab === 'league'
          ? `${league.name}${activeDiv === 2 ? ' · 2. Lig' : ''}`
          : subTab === 'cup'
            ? league.cupName
            : 'Avrupa Kupaları'}
      </Text>
      <Text style={styles.sub}>
        {subTab === 'league'
          ? `${game.season}/${(game.season + 1) % 100} Puan Durumu`
          : subTab === 'cup'
            ? (game.domesticCup?.formatNote ?? 'Ulusal Kupa · Kazanan Avrupa Bileti Alır')
            : 'Avrupa Altın · Gümüş · Bronz'}
      </Text>

      <View style={styles.seg}>
        <Pressable
          onPress={() => setSubTab('league')}
          style={[styles.segBtn, subTab === 'league' && styles.segActive]}
        >
          <Text style={[styles.segTxt, subTab === 'league' && { color: colors.onAccent }]}>Lig</Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('cup')}
          style={[styles.segBtn, subTab === 'cup' && styles.segActive]}
        >
          <Text style={[styles.segTxt, subTab === 'cup' && { color: colors.onAccent }]}>Kupa</Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('europe')}
          style={[styles.segBtn, subTab === 'europe' && styles.segActive]}
        >
          <Text style={[styles.segTxt, subTab === 'europe' && { color: colors.onAccent }]}>Avrupa</Text>
        </Pressable>
      </View>

      {subTab === 'europe' ? (
        <EuropeView game={game} onOpenMatch={onOpenMatch} />
      ) : subTab === 'cup' ? (
        <DomesticCupView game={game} onOpenMatch={onOpenMatch} />
      ) : (
        <>
          <View style={styles.leagueChips}>
            {LEAGUES.map((l) => {
              const active = l.id === viewLeague;
              return (
                <Pressable
                  key={l.id}
                  onPress={() => {
                    setViewLeague(l.id);
                    if (l.id !== game.leagueId) setViewMyDiv1(false);
                  }}
                  style={[styles.lChip, active && styles.lChipActive]}
                >
                  <Text style={[styles.lChipTxt, active && { color: colors.onAccent }]}>{l.short}</Text>
                </Pressable>
              );
            })}
          </View>

          {isMyLeague && userInDiv2 && (
            <View style={[styles.seg, { marginTop: space.xs, marginBottom: 0 }]}>
              <Pressable
                onPress={() => setViewMyDiv1(false)}
                style={[styles.segBtn, !viewMyDiv1 && styles.segActive]}
              >
                <Text style={[styles.segTxt, !viewMyDiv1 && { color: colors.onAccent }]}>2. Lig (Senin Ligin)</Text>
              </Pressable>
              <Pressable
                onPress={() => setViewMyDiv1(true)}
                style={[styles.segBtn, viewMyDiv1 && styles.segActive]}
              >
                <Text style={[styles.segTxt, viewMyDiv1 && { color: colors.onAccent }]}>1. Lig (Üst Lig)</Text>
              </Pressable>
            </View>
          )}

          <Card style={{ padding: 0, marginTop: space.sm }}>
            <View style={[styles.row, styles.headRow]}>
              <Text style={[styles.pos, styles.head]}>#</Text>
              <Text style={[styles.teamCell, styles.head]}>Takım</Text>
              {['O', 'G', 'B', 'M', 'AV', 'P'].map((h) => (
                <Text key={h} style={[styles.num, styles.head, h === 'AV' && { width: 32 }]}>{h}</Text>
              ))}
            </View>
            {table.map((r, i) => {
              const t = team(r.teamId);
              const mine = r.teamId === game.userTeamId;
              const z = zones.find((zn) => i >= zn.start && i <= zn.end);
              const isZoneStart = z && i === z.start;
              const isZoneEnd = z && i === z.end;
              return (
                <React.Fragment key={r.teamId}>
                  {isZoneStart && z && (
                    <View style={styles.zoneHeadRow}>
                      <View style={[styles.zoneTopTick, { borderColor: z.color }]} />
                      <Text style={[styles.zoneHeadTxt, { color: z.color }]}>{z.label}</Text>
                    </View>
                  )}
                  <Pressable
                    onPress={() => setInspect({ team: t, rank: i + 1, points: r.points })}
                    style={[styles.row, mine && { backgroundColor: colors.surfaceAlt }]}
                  >
                    {z && (
                      <View
                        style={[
                          styles.zoneBracket,
                          {
                            borderLeftColor: z.color,
                            borderBottomWidth: isZoneEnd ? 2 : 0,
                            borderBottomColor: isZoneEnd ? z.color : 'transparent',
                          },
                        ]}
                      />
                    )}
                    <Text style={styles.pos}>{i + 1}</Text>
                    <View style={[styles.teamCell, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <TeamBadge team={t} size={18} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.teamName, mine && { color: colors.accent }]} numberOfLines={1}>{t.name}</Text>
                        {formMap.get(r.teamId) && (
                          <View style={{ flexDirection: 'row', gap: 3, marginTop: 2 }}>
                            {formMap.get(r.teamId)!.map((f, fi) => (
                              <View
                                key={fi}
                                style={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: 3,
                                  backgroundColor:
                                    f === 'W' ? colors.accent : f === 'D' ? colors.yellow : colors.red,
                                }}
                              />
                            ))}
                          </View>
                        )}
                      </View>
                    </View>
                    <Text style={styles.num}>{r.played}</Text>
                    <Text style={styles.num}>{r.won}</Text>
                    <Text style={styles.num}>{r.drawn}</Text>
                    <Text style={styles.num}>{r.lost}</Text>
                    <Text style={[styles.num, { width: 32 }]}>{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</Text>
                    <Text style={[styles.num, { color: colors.text, fontWeight: '800' }]}>{r.points}</Text>
                  </Pressable>
                </React.Fragment>
              );
            })}
          </Card>

          <Text style={styles.tapHint}>Kulüp detayı, teknik direktör ve transfer için bir takıma dokun.</Text>

          <SectionTitle>Gol Krallığı</SectionTitle>
          <Card style={{ padding: 0 }}>
            {scorers.length === 0 && <Text style={styles.empty}>Henüz gol atılmadı</Text>}
            {scorers.map((p, i) => (
              <View key={p.id} style={[styles.row, { paddingVertical: 10 }]}>
                <Text style={styles.pos}>{i + 1}</Text>
                <TeamBadge team={team(p.teamId)} size={18} />
                <Text style={[styles.teamName, { flex: 1, marginLeft: 8 }]} numberOfLines={1}>{p.name}</Text>
                <Text style={[styles.num, { color: colors.text, fontWeight: '800' }]}>{p.goals}</Text>
              </View>
            ))}
          </Card>

          <SectionTitle>Asist Krallığı</SectionTitle>
          <Card style={{ padding: 0 }}>
            {assisters.length === 0 && <Text style={styles.empty}>Henüz asist yapılmadı</Text>}
            {assisters.map((p, i) => (
              <View key={p.id} style={[styles.row, { paddingVertical: 10 }]}>
                <Text style={styles.pos}>{i + 1}</Text>
                <TeamBadge team={team(p.teamId)} size={18} />
                <Text style={[styles.teamName, { flex: 1, marginLeft: 8 }]} numberOfLines={1}>{p.name}</Text>
                <Text style={[styles.num, { color: colors.accent, fontWeight: '800' }]}>{p.assists ?? 0}</Text>
              </View>
            ))}
          </Card>
        </>
      )}
      <ClubProfileModal
        team={inspect?.team ?? null}
        rank={inspect?.rank}
        points={inspect?.points}
        game={game}
        onBuy={onBuy}
        onSignBosman={onSignBosman}
        onToggleShortlist={onToggleShortlist}
        onBlockTransfer={onBlockTransfer}
        onClose={() => setInspect(null)}
      />
    </ScrollView>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

const styles = makeStyles(() => ({
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginTop: space.md,
  },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
  segActive: { backgroundColor: colors.accent },
  segTxt: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  leagueChips: { flexDirection: 'row', gap: 6, marginTop: space.md },
  lChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  lChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  lChipTxt: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingRight: space.sm },
  headRow: { borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { color: colors.faint, fontSize: 11, fontWeight: '700' },
  zoneHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 2,
    paddingLeft: 6,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  zoneTopTick: {
    width: 6,
    height: 8,
    borderLeftWidth: 2,
    borderTopWidth: 2,
    marginTop: 4,
  },
  zoneHeadTxt: { fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
  zoneBracket: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 2,
    width: 6,
    borderLeftWidth: 2,
  },
  pos: { color: colors.muted, width: 28, textAlign: 'center', fontSize: 12, fontWeight: '700' },
  teamCell: { flex: 1 },
  teamName: { color: colors.text, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  num: { color: colors.muted, width: 24, textAlign: 'center', fontSize: 12, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: space.sm, paddingHorizontal: 4 },
  tapHint: { color: colors.faint, fontSize: 11, marginTop: 6, paddingHorizontal: 4 },
  empty: { color: colors.faint, textAlign: 'center', padding: space.lg },
}));
