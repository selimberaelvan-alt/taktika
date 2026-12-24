import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { formatMoney, playerTraits, playerValue, playerWage, WEEKS_PER_YEAR } from '../game/finance';
import { playerSeasonDelta } from '../game/fmDepth';
import { playerRoleFull } from '../game/positions';
import { Player, Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Button, Card } from './ui';

export function PlayerProfileModal({
  player,
  team,
  shortlisted,
  onToggleShortlist,
  onToggleForSale,
  onClose,
}: {
  player: Player | null;
  team: Team | null;
  shortlisted?: boolean;
  onToggleShortlist?: (playerId: string) => void;
  onToggleForSale?: (playerId: string) => void;
  onClose: () => void;
}) {
  if (!player) return null;

  const val = playerValue(player);
  const wage = playerWage(player);
  const traits = playerTraits(player);
  const stam = player.stamina ?? 100;
  const morale = player.morale ?? 75;
  const form = player.form ?? 0;
  const delta = playerSeasonDelta(player);
  const potGap = Math.max(0, (player.potential ?? player.rating) - player.rating);
  const devRatio = Math.min(1, player.rating / Math.max(1, player.potential ?? player.rating));

  return (
    <Modal visible={!!player} animationType="fade" transparent onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <Card style={styles.card}>
            <View style={styles.top}>
              {team ? (
                <TeamBadge team={team} size={46} />
              ) : (
                <View style={styles.freeBadge}>
                  <Text style={styles.freeTxt}>FREE</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{player.name}</Text>
                <Text style={styles.sub}>
                  {team ? team.name : 'Serbest Oyuncu'} · {playerRoleFull(player)} · {player.age} yaş
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={10}>
                <Text style={styles.x}>✕</Text>
              </Pressable>
            </View>

            {traits.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {traits.map((tr) => (
                  <View key={tr} style={styles.traitPill}>
                    <Text style={styles.traitTxt}>{tr}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.grid}>
              <Box label="GÜÇ" value={`${player.rating}`} color={colors.accent} />
              <Box label="POTANSİYEL" value={`${player.potential ?? player.rating}`} color={colors.blue} />
              <Box label="KONDİSYON" value={`%${stam}`} color={stam >= 75 ? colors.accent : stam >= 50 ? colors.yellow : colors.red} />
              <Box label="MORAL" value={`%${morale}`} color={morale >= 60 ? colors.text : '#FF9F43'} />
            </View>

            <View style={styles.grid}>
              <Box label="DEĞER" value={player.teamId === 'FREE' ? '€0' : formatMoney(val)} />
              <Box label="MAAŞ / YIL" value={formatMoney(wage * WEEKS_PER_YEAR)} />
              <Box
                label="SÖZLEŞME"
                value={player.teamId === 'FREE' ? 'Serbest' : `${player.contractYears} yıl`}
                color={player.contractYears === 1 ? colors.red : colors.text}
              />
              <Box
                label="FORM"
                value={form > 0 ? `+${form} ↑` : form < 0 ? `${form} ↓` : 'Normal'}
                color={form > 0 ? colors.accent : form < 0 ? colors.red : colors.muted}
              />
            </View>

            <View style={styles.statsBar}>
              <StatMini label="Gol" value={player.goals} />
              <StatMini label="Asist" value={player.assists ?? 0} />
              <StatMini label="Sarı" value={player.yellows} color={colors.yellow} />
              <StatMini label="Kırmızı" value={player.reds} color={colors.red} />
            </View>

            {/* Gelişim & Antrenman Raporu */}
            <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 10, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>
                  GELİŞİM RAPORU
                </Text>
                <Text
                  style={{
                    color: delta > 0 ? colors.accent : delta < 0 ? colors.red : colors.muted,
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  {delta > 0 ? `+${delta} Gelişim` : delta < 0 ? `${delta} Düşüş` : 'Sabit'}
                  {potGap > 0 ? ` · Potansiyel +${potGap}` : ' · Zirvede'}
                </Text>
              </View>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(devRatio * 100)}%`, height: '100%', backgroundColor: colors.accent }} />
              </View>
            </View>

            {(player.benchStreak ?? 0) >= 4 && (
              <Text style={{ color: colors.yellow, fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                Oynama süresi talep ediyor ({player.benchStreak} haftadır ilk 11 dışında)
              </Text>
            )}

            {player.releaseClause && player.releaseClause > 0 && (
              <Text style={{ color: colors.yellow, fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                Serbest Kalma Maddesi: {formatMoney(player.releaseClause)}
              </Text>
            )}

            {(player.injured > 0 || player.suspended > 0) && (
              <Text style={styles.warn}>
                {player.injured > 0
                  ? `✚ ${player.injuryType ?? 'Sakat'} (${player.injured} hf)  `
                  : ''}
                {player.suspended > 0 ? `🟥 Cezalı (${player.suspended} maç)` : ''}
              </Text>
            )}

            {onToggleForSale && (
              <Button
                title={player.forSale ? '🏷️ Satılık Listesinden Çıkar' : '🏷️ Satılık Listesine Ekle'}
                variant={player.forSale ? 'ghost' : 'primary'}
                onPress={() => onToggleForSale(player.id)}
              />
            )}
            {onToggleShortlist && (
              <Button
                title={shortlisted ? '⭐ Takip Listesinden Çıkar' : '☆ Takip Listesine Ekle'}
                variant={shortlisted ? 'ghost' : 'primary'}
                onPress={() => onToggleShortlist(player.id)}
              />
            )}
            <Button title="Kapat" variant="ghost" onPress={onClose} />
          </Card>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function Box({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.box}>
      <Text style={styles.boxLbl}>{label}</Text>
      <Text style={[styles.boxVal, color ? { color } : null]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function StatMini({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={[styles.miniVal, color ? { color } : null]}>{value}</Text>
      <Text style={styles.miniLbl}>{label}</Text>
    </View>
  );
}

const styles = makeStyles(() => ({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: space.lg },
  card: { gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  freeBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeTxt: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  name: { color: colors.text, fontSize: 20, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  x: { color: colors.muted, fontSize: 18, fontWeight: '700' },
  grid: { flexDirection: 'row', gap: 6 },
  box: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  boxLbl: { color: colors.faint, fontSize: 8, fontWeight: '700', letterSpacing: 0.6 },
  boxVal: { color: colors.text, fontSize: 13, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
  },
  miniVal: { color: colors.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  miniLbl: { color: colors.faint, fontSize: 10, marginTop: 2 },
  warn: { color: '#FF9F43', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  traitPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
  },
  traitTxt: { color: colors.accent, fontSize: 10.5, fontWeight: '800' },
}));
