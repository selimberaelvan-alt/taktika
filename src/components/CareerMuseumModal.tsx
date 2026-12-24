import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GameState } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { ManagerAvatar } from './ManagerAvatar';
import { Card, SectionTitle } from './ui';

export function CareerMuseumModal({
  visible,
  game,
  onClose,
}: {
  visible: boolean;
  game: GameState;
  onClose: () => void;
}) {
  const trophies = game.trophies ?? { league: 0, cup: 0, superCup: 0, ucl: 0, uel: 0, uecl: 0 };
  const history = game.careerHistory ?? [];
  const totalTrophies =
    trophies.league + trophies.cup + (trophies.superCup ?? 0) + trophies.ucl + trophies.uel + trophies.uecl;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>MENAJER KARİYERİ</Text>
              <Text style={styles.title}>Kariyer Müzesi</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
            {game.manager && (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md }}>
                <ManagerAvatar avatar={game.manager.avatar} size={58} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{game.manager.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                    {game.manager.age} yaş ·{' '}
                    {game.manager.style === 'tactician'
                      ? '🧠 Taktik Deha'
                      : game.manager.style === 'motivator'
                        ? '🔥 Ateşli Lider'
                        : '🔭 Genç Avcısı'}
                    {(game.managerOfMonthCount ?? 0) > 0 ? ` · 🏅 ${game.managerOfMonthCount}x Ayın Menajeri` : ''}
                  </Text>
                </View>
              </Card>
            )}
            <SectionTitle>Kupa Dolabı ({totalTrophies})</SectionTitle>
            <View style={styles.grid}>
              <TrophyBox label="LİG" count={trophies.league} />
              <TrophyBox label="KUPA" count={trophies.cup} />
              <TrophyBox label="S.KUPA" count={trophies.superCup ?? 0} />
              <TrophyBox label="ALTIN" count={trophies.ucl} />
              <TrophyBox label="GÜMÜŞ" count={trophies.uel} />
              <TrophyBox label="BRONZ" count={trophies.uecl} />
            </View>

            {game.managerStats && game.managerStats.played > 0 && (
              <>
                <SectionTitle>Menajer Karnesi (Hall of Fame)</SectionTitle>
                <Card style={{ gap: 6 }}>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>Toplam Maç / Galibiyet %</Text>
                    <Text style={styles.recVal}>
                      {game.managerStats.played} maç · %{Math.round((game.managerStats.won / Math.max(1, game.managerStats.played)) * 100)}
                    </Text>
                  </View>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>G / B / M</Text>
                    <Text style={styles.recVal}>
                      {game.managerStats.won}G · {game.managerStats.drawn}B · {game.managerStats.lost}M
                    </Text>
                  </View>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>Atılan / Yenilen Gol</Text>
                    <Text style={styles.recVal}>
                      {game.managerStats.gf} - {game.managerStats.ga}
                    </Text>
                  </View>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>Kariyer Puanı</Text>
                    <Text style={[styles.recVal, { color: colors.accent }]}>
                      {game.managerStats.won * 3 + game.managerStats.drawn + totalTrophies * 120 + (game.managerOfMonthCount ?? 0) * 15} puan
                    </Text>
                  </View>
                </Card>
              </>
            )}

            {game.records && (
              <>
                <SectionTitle>Kulüp Rekorları</SectionTitle>
                <Card style={{ gap: 6 }}>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>En Farklı Galibiyet</Text>
                    <Text style={styles.recVal}>
                      {game.records.biggestWin
                        ? `${game.records.biggestWin.score} (${game.records.biggestWin.oppName})`
                        : '-'}
                    </Text>
                  </View>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>En Uzun Galibiyet Serisi</Text>
                    <Text style={styles.recVal}>{game.records.bestWinStreak} maç</Text>
                  </View>
                  <View style={styles.recRow}>
                    <Text style={styles.recLbl}>Sezon Gol Rekoru</Text>
                    <Text style={styles.recVal}>
                      {game.records.topScorer
                        ? `${game.records.topScorer.name} (${game.records.topScorer.goals} gol)`
                        : '-'}
                    </Text>
                  </View>
                </Card>
              </>
            )}

            <SectionTitle>Sezon Geçmişi & Ödüller</SectionTitle>
            {history.length === 0 ? (
              <Card>
                <Text style={styles.empty}>
                  Henüz tamamlanmış sezon yok. İlk sezonunu bitirdiğinde şampiyonlar, yılın oyuncusu ve kupaların burada
                  kaydedilir.
                </Text>
              </Card>
            ) : (
              <View style={{ gap: space.md }}>
                {history.map((h, i) => (
                  <Card key={i} style={{ gap: 6 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.seasonTitle}>
                        {h.season}/{(h.season + 1) % 100} · {h.teamName}
                      </Text>
                      <Text style={styles.posPill}>
                        {h.position}. ({h.points}P)
                      </Text>
                    </View>
                    <Text style={styles.meta}>{h.leagueName}</Text>
                    {h.trophiesWon.length > 0 && (
                      <Text style={styles.trophyLine}>🏆 {h.trophiesWon.join(' · ')}</Text>
                    )}
                    {h.topAssister && (
                      <Text style={styles.line}>
                        🎯 Asist Kralı: <Text style={styles.val}>{h.topAssister}</Text>
                      </Text>
                    )}
                    {h.teamOfSeason && h.teamOfSeason.length > 0 && (
                      <Text style={styles.subLine} numberOfLines={3}>
                        ⭐ Yılın 11&apos;i: {h.teamOfSeason.join(', ')}
                      </Text>
                    )}
                    <Text style={styles.line}>Şampiyon: <Text style={styles.val}>{h.championName}</Text></Text>
                    <Text style={styles.line}>Gol Kralı: <Text style={styles.val}>{h.topScorer}</Text></Text>
                    <Text style={styles.line}>Sezonun Oyuncusu: <Text style={styles.val}>{h.playerOfSeason}</Text></Text>
                    {h.cupWinner && <Text style={styles.line}>Ülke Kupası: <Text style={styles.val}>{h.cupWinner}</Text></Text>}
                    {h.uclWinner && <Text style={styles.line}>Şampiyonlar Kupası: <Text style={styles.val}>{h.uclWinner}</Text></Text>}
                    <Text style={styles.subLine}>
                      Düşenler: {h.relegated.join(', ')}
                    </Text>
                    <Text style={styles.subLine}>
                      Çıkanlar: {h.promoted.join(', ')}
                    </Text>
                  </Card>
                ))}
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function TrophyBox({ label, count }: { label: string; count: number }) {
  return (
    <View style={[styles.tBox, count > 0 && { borderColor: colors.accentDim }]}>
      <Text style={[styles.tCount, count > 0 && { color: colors.accent }]}>{count}</Text>
      <Text style={styles.tLbl}>{label}</Text>
    </View>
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
  grid: { flexDirection: 'row', gap: space.sm },
  tBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.md,
    alignItems: 'center',
  },
  tCount: { color: colors.text, fontSize: 20, fontWeight: '800' },
  tLbl: { color: colors.faint, fontSize: 10, fontWeight: '700', marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  seasonTitle: { color: colors.text, fontSize: 15, fontWeight: '800', flex: 1 },
  posPill: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 12 },
  trophyLine: { color: colors.yellow, fontSize: 12, fontWeight: '700', marginTop: 2 },
  line: { color: colors.muted, fontSize: 12 },
  val: { color: colors.text, fontWeight: '600' },
  subLine: { color: colors.faint, fontSize: 11 },
  recRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  recLbl: { color: colors.muted, fontSize: 12 },
  recVal: { color: colors.text, fontSize: 12, fontWeight: '800', flexShrink: 1, textAlign: 'right' },
  empty: { color: colors.faint, textAlign: 'center', lineHeight: 19 },
}));
