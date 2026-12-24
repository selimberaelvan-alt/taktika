import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { namePoolFor } from '../data/names';
import { getLeague } from '../data/teams';
import { isTransferWindowOpen } from '../game/career';
import { formatMoney, MIN_GK, playerValue, SQUAD_MAX, SQUAD_MIN, squadWeeklyWage } from '../game/finance';
import { aiFormation, POSITIONS } from '../game/lineup';
import { NegotiationSession, startNegotiation } from '../game/negotiation';
import { aiTactic, getTactic } from '../game/tactics';
import { GameState, Player, Position, Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { ContractModal } from './ContractModal';
import { NegotiationModal } from './NegotiationModal';
import { PlayerProfileModal } from './PlayerProfileModal';
import { TeamBadge } from './TeamBadge';
import { Card, SectionTitle } from './ui';

function managerForTeam(team: Team, season: number): { name: string; age: number } {
  const pool = namePoolFor(team.leagueId);
  let h = season * 17;
  for (const ch of team.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const first = pool.first[h % pool.first.length];
  const last = pool.last[(h >>> 4) % pool.last.length];
  const age = 38 + (h % 25); // 38..62
  return { name: `${first} ${last}`, age };
}

export function ClubProfileModal({
  team,
  rank,
  points,
  game,
  onBuy,
  onSignBosman,
  onToggleShortlist,
  onBlockTransfer,
  onClose,
}: {
  team: Team | null;
  rank?: number;
  points?: number;
  game: GameState;
  onBuy: (playerId: string, cashPrice: number, contractYears: number, wage: number, swapPlayerId?: string, releaseClause?: number) => void;
  onSignBosman: (playerId: string, years: number, wage: number, releaseClause?: number) => void;
  onToggleShortlist: (playerId: string) => void;
  onBlockTransfer: (playerId: string) => void;
  onClose: () => void;
}) {
  const [posFilter, setPosFilter] = useState<Position | 'ALL'>('ALL');
  const [session, setSession] = useState<NegotiationSession | null>(null);
  const [bosmanTarget, setBosmanTarget] = useState<Player | null>(null);
  const [profileTarget, setProfileTarget] = useState<Player | null>(null);

  const squad = useMemo(() => {
    if (!team) return [];
    return game.players
      .filter((p) => p.teamId === team.id)
      .sort((a, b) => b.rating - a.rating || POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos));
  }, [game.players, team]);

  const filtered = useMemo(
    () => (posFilter === 'ALL' ? squad : squad.filter((p) => p.pos === posFilter)),
    [squad, posFilter],
  );

  if (!team) return null;

  const isMine = team.id === game.userTeamId;
  const league = getLeague(team.leagueId);
  const userTeam = game.teams.find((t) => t.id === game.userTeamId) ?? null;
  const userSquad = game.players.filter((p) => p.teamId === game.userTeamId);
  const transferWin = isTransferWindowOpen(game.currentWeek, game.totalWeeks);
  const bosmanOpen = game.currentWeek >= Math.floor(game.totalWeeks * 0.5);
  const preSet = new Set((game.preContracts ?? []).map((pc) => pc.playerId));
  const shortSet = new Set(game.shortlist ?? []);
  const blocked = game.blockedTransfers ?? {};

  const avgRtg = squad.length
    ? Math.round(squad.slice(0, 11).reduce((s, p) => s + p.rating, 0) / Math.min(11, squad.length))
    : team.baseStrength;
  const totalVal = squad.reduce((s, p) => s + playerValue(p), 0);
  const formation = isMine ? game.formation : aiFormation(team.id);
  const tactic = getTactic(isMine ? game.tactic : aiTactic(team.id, team.baseStrength));
  const coach = isMine
    ? { name: game.manager?.name ?? 'Sen (Menajer)', age: game.manager?.age ?? 0 }
    : managerForTeam(team, game.season);
  const rivals = (team.rivals ?? [])
    .map((rid) => game.teams.find((t) => t.id === rid)?.short)
    .filter(Boolean);

  const handleOpenOffer = (p: Player) => {
    if (!transferWin.open) {
      Alert.alert('Transfer Dönemi Kapalı', `${transferWin.label}. Oyuncuyu ⭐ Takip Listesine ekleyebilirsin.`);
      return;
    }
    if (userSquad.length >= SQUAD_MAX) {
      Alert.alert('Kadro Dolu', `Kadroda en fazla ${SQUAD_MAX} oyuncu olabilir.`);
      return;
    }
    if ((blocked[p.id] ?? 0) > game.currentWeek) {
      Alert.alert('Görüşme Kilitli', 'Bu oyuncuyla pazarlık masadan kalktı, biraz beklemen gerekiyor.');
      return;
    }
    if (squad.length <= SQUAD_MIN) {
      Alert.alert('Kulüp Satmıyor', 'Rakip kulübün kadrosu minimum sınırda.');
      return;
    }
    if (p.pos === 'KL' && squad.filter((x) => x.pos === 'KL').length <= MIN_GK) {
      Alert.alert('Kulüp Satmıyor', 'Rakip kulüp yedek kalecisi kalmayacağı için satmıyor.');
      return;
    }
    if (!userTeam) return;
    setSession(startNegotiation(p, team, userTeam));
  };

  return (
    <Modal visible={!!team} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <TeamBadge team={team} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>
                {league.name.toUpperCase()} · {team.city.toUpperCase()}
              </Text>
              <Text style={styles.title} numberOfLines={1}>{team.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
            {/* Özet İstatistikler */}
            <View style={styles.statsRow}>
              <StatBox label="SIRA" value={rank ? `${rank}.` : '-'} />
              <StatBox label="PUAN" value={points !== undefined ? `${points}` : '-'} />
              <StatBox label="İLK 11 ORT" value={`${avgRtg}`} accent />
              <StatBox label="KADRO DEĞERİ" value={formatMoney(totalVal)} />
            </View>

            {/* Teknik Direktör & Oyun Planı */}
            <SectionTitle>Teknik Direktör & Oyun Planı</SectionTitle>
            <Card style={{ gap: 6 }}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLbl}>Teknik Direktör</Text>
                <Text style={styles.infoVal}>
                  {coach.name}
                  {coach.age > 0 ? ` (${coach.age})` : ''}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLbl}>Diziliş</Text>
                <Text style={[styles.infoVal, { color: colors.accent }]}>{formation}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLbl}>Oyun Felsefesi</Text>
                <Text style={styles.infoVal}>{tactic.name}</Text>
              </View>
              <Text style={styles.tacticNote}>{tactic.tagline}</Text>
              {rivals.length > 0 && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLbl}>Ezeli Rakipler</Text>
                  <Text style={[styles.infoVal, { color: colors.yellow }]}>{rivals.join(' · ')}</Text>
                </View>
              )}
            </Card>

            {/* Kadro & Doğrudan Teklif */}
            <SectionTitle>Kadro ({squad.length} Oyuncu)</SectionTitle>
            <View style={styles.filterRow}>
              {(['ALL', 'KL', 'DEF', 'OS', 'FV'] as const).map((f) => {
                const active = posFilter === f;
                return (
                  <Pressable
                    key={f}
                    onPress={() => setPosFilter(f)}
                    style={[styles.fChip, active && styles.fChipActive]}
                  >
                    <Text style={[styles.fChipTxt, active && { color: colors.onAccent }]}>
                      {f === 'ALL' ? 'Tümü' : f}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Card style={{ padding: 0, marginTop: space.sm }}>
              {filtered.map((p, i) => {
                const val = playerValue(p);
                const canBosman = !isMine && bosmanOpen && p.contractYears === 1 && !preSet.has(p.id);
                const hasPre = preSet.has(p.id);
                const starred = shortSet.has(p.id);
                return (
                  <View
                    key={p.id}
                    style={[
                      styles.pRow,
                      i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={styles.posPill}>
                      <Text style={styles.posTxt}>{p.pos}</Text>
                    </View>
                    <Pressable onPress={() => setProfileTarget(p)} style={{ flex: 1 }}>
                      <Text style={styles.pName} numberOfLines={1}>
                        {p.name}{' '}
                        <Text style={{ color: colors.accent, fontWeight: '800' }}>{p.rating}</Text>
                        {p.potential > p.rating && (
                          <Text style={{ color: colors.blue, fontSize: 11 }}> (Pot {p.potential})</Text>
                        )}
                      </Text>
                      <Text style={styles.pMeta}>
                        {p.age}y · {formatMoney(val)} ·{' '}
                        <Text style={{ color: p.contractYears === 1 ? colors.yellow : colors.faint }}>
                          {p.contractYears}y sözl.
                        </Text>
                        {p.goals > 0 || (p.assists ?? 0) > 0 ? ` · ${p.goals}G ${p.assists ?? 0}A` : ''}
                      </Text>
                    </Pressable>

                    {!isMine && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Pressable onPress={() => onToggleShortlist(p.id)} hitSlop={6} style={styles.starBtn}>
                          <Text style={{ fontSize: 13 }}>{starred ? '⭐' : '☆'}</Text>
                        </Pressable>
                        {canBosman && (
                          <Pressable onPress={() => setBosmanTarget(p)} style={styles.bosmanBtn}>
                            <Text style={styles.bosmanTxt}>Bosman</Text>
                          </Pressable>
                        )}
                        {hasPre ? (
                          <View style={[styles.bosmanBtn, { opacity: 0.65 }]}>
                            <Text style={styles.bosmanTxt}>Anlaşıldı</Text>
                          </View>
                        ) : (
                          <Pressable onPress={() => handleOpenOffer(p)} style={styles.offerBtn}>
                            <Text style={styles.offerTxt}>Teklif</Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          </ScrollView>

          <NegotiationModal
            session={session}
            budget={game.money}
            remainingWageBudget={(game.wageBudget ?? 1) - squadWeeklyWage(game.players, game.userTeamId)}
            mySquad={userSquad}
            onChange={setSession}
            onAccept={(playerId, cashPrice, contractYears, wage, swapPlayerId, releaseClause) => {
              onBuy(playerId, cashPrice, contractYears, wage, swapPlayerId, releaseClause);
              setSession(null);
            }}
            onClose={(collapsedId) => {
              if (collapsedId) onBlockTransfer(collapsedId);
              setSession(null);
            }}
          />

          <ContractModal
            player={bosmanTarget}
            mode="bosman"
            buyerTeam={userTeam}
            currentTeam={team}
            availableWageSpace={(game.wageBudget ?? 1) - squadWeeklyWage(game.players, game.userTeamId)}
            onSign={onSignBosman}
            onClose={() => setBosmanTarget(null)}
          />

          <PlayerProfileModal
            player={profileTarget}
            team={team}
            shortlisted={profileTarget ? shortSet.has(profileTarget.id) : false}
            onToggleShortlist={profileTarget && !isMine ? onToggleShortlist : undefined}
            onClose={() => setProfileTarget(null)}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function StatBox({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.statBox}>
      <Text style={[styles.statVal, accent && { color: colors.accent }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 1 },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', gap: 6 },
  statBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  statVal: { color: colors.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLbl: { color: colors.faint, fontSize: 8.5, fontWeight: '700', letterSpacing: 0.7, marginTop: 2 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoLbl: { color: colors.muted, fontSize: 12 },
  infoVal: { color: colors.text, fontSize: 13, fontWeight: '800' },
  tacticNote: { color: colors.faint, fontSize: 11, marginTop: 2 },
  filterRow: { flexDirection: 'row', gap: 6 },
  fChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  fChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  fChipTxt: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  pRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  posPill: {
    width: 32,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  posTxt: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  pName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  pMeta: { color: colors.faint, fontSize: 11, marginTop: 2 },
  starBtn: { paddingHorizontal: 4, paddingVertical: 4 },
  offerBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
  },
  offerTxt: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  bosmanBtn: {
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.infoBg,
    borderWidth: 1,
    borderColor: '#9B6BFF',
  },
  bosmanTxt: { color: '#9B6BFF', fontSize: 10, fontWeight: '800' },
}));
