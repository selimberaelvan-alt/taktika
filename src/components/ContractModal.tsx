import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { formatAnnualWage, formatMoney, playerValue, renewalWageDemand } from '../game/finance';
import { Player, Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { Button, Card } from './ui';

/**
 * Mevcut oyuncu sözleşmesi yenileme, Serbest Oyuncu (FREE) ve Bosman ön sözleşme ekranı.
 * Bosman ve Serbest transferlerde kulüp prestij farkı / ezeli rakip direnci uygulanır.
 */
export function ContractModal({
  player,
  mode,
  buyerTeam,
  currentTeam,
  availableWageSpace,
  onSign,
  onClose,
}: {
  player: Player | null;
  mode: 'renew' | 'freeAgent' | 'bosman';
  buyerTeam?: Team | null;
  currentTeam?: Team | null;
  availableWageSpace?: number;
  onSign: (playerId: string, years: number, wage: number, releaseClause?: number) => void;
  onClose: () => void;
}) {
  const [years, setYears] = useState(3);
  const [wage, setWage] = useState(0.01);
  const [includeClause, setIncludeClause] = useState(false);

  // Oyuncu serbest kalma maddesi talep ediyor mu? (İspanya'da zorunlu, diğer liglerde yıldız/genç yeteneklerin bazıları ister)
  const idHash = player
    ? player.id.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 100, 7)
    : 0;
  const clubStr = buyerTeam?.baseStrength ?? currentTeam?.baseStrength ?? 72;
  const wantsClause = Boolean(
    player &&
      (buyerTeam?.leagueId === 'esp' ||
        (player.rating >= clubStr + 1 && idHash < 42) ||
        (player.age <= 23 && (player.potential ?? player.rating) >= 84 && idHash < 48)),
  );
  const clauseAmount = player
    ? Math.max(
        1,
        Math.round(playerValue({ ...player, teamId: buyerTeam?.id ?? 'club', contractYears: years }) * 1.65 * 10) / 10,
      )
    : 0;

  // Prestij farkı & ezeli rakip hesabı
  let refusedReason: string | null = null;
  let wageMult = 1;
  let premiumNote: string | null = null;

  if (player && mode !== 'renew' && buyerTeam) {
    const buyerStr = buyerTeam.baseStrength;
    const clubGap = currentTeam ? currentTeam.baseStrength - buyerStr : 0;
    const ratingGap = player.rating - buyerStr;
    const isRival = Boolean(currentTeam && currentTeam.rivals?.includes(buyerTeam.id));

    if (mode === 'bosman' && (ratingGap >= 11 || (clubGap >= 10 && player.rating >= 80))) {
      refusedReason = `${player.name}, kariyer hedefleri doğrultusunda ${buyerTeam.name} ile ön sözleşme görüşmeyi reddetti. (Daha yüksek prestijli bir kulüp arıyor)`;
    } else if (mode === 'freeAgent' && ratingGap >= 14) {
      refusedReason = `${player.name}, şu aşamada daha büyük bir kulüpten teklif bekliyor ve görüşmeyi reddetti.`;
    } else {
      if (mode === 'bosman') wageMult = 1.15; // Bonservissiz imza primi
      const gap = Math.max(ratingGap, clubGap);
      if (gap > 2) {
        wageMult += Math.min(1.15, gap * 0.11);
        premiumNote = `Prestij farkı: ${player.name}, ${buyerTeam.name} seviyesine gelmek için normalin çok üzerinde maaş talep ediyor.`;
      }
      if (mode === 'bosman' && isRival) {
        wageMult += 0.4;
        premiumNote = `Ezeli rakip direnci: ${player.name}, rakip kulübe bedelsiz geçmek için ekstra yüksek maaş istiyor!`;
      }
    }
  }

  const baseDemand = player ? renewalWageDemand(player) : 0.01;
  // Oyuncu madde isterken kaldırırsan +%14 maaş ister; istemezken sen eklersen -%6 indirim yapar
  const clauseWageMult = wantsClause ? (includeClause ? 1 : 1.14) : includeClause ? 0.94 : 1;
  const demand = Math.round(baseDemand * wageMult * clauseWageMult * 10000) / 10000;

  useEffect(() => {
    if (player) {
      setYears(player.age >= 32 ? 2 : 3);
      setIncludeClause(wantsClause);
    }
  }, [player?.id, wantsClause]);

  useEffect(() => {
    if (player) {
      setWage(demand);
    }
  }, [player?.id, demand]);

  if (!player) return null;

  const step = Math.max(0.001, Math.round(demand * 0.08 * 10000) / 10000);
  const adjust = (delta: number) =>
    setWage((prev) => Math.max(0.002, Math.round((prev + delta) * 10000) / 10000));

  const handleSubmit = () => {
    if (availableWageSpace !== undefined && wage > availableWageSpace + 0.0005) {
      Alert.alert(
        'Maaş Bütçesi Yetersiz',
        `Bu teklif için yıllık ${formatAnnualWage(wage)} boşluk gerekiyor (Mevcut boşluk: ${formatAnnualWage(Math.max(0, availableWageSpace))}). Kulüp → Bütçe ekranından bonservisten maaşa bütçe aktarabilirsin.`,
      );
      return;
    }
    if (wage >= demand * 0.92) {
      const finalClause = includeClause ? clauseAmount : undefined;
      onSign(player.id, years, wage, finalClause);
      const clauseText = finalClause ? ` · Serbest kalma: ${formatMoney(finalClause)}` : ' · Serbest kalma maddesi yok';
      Alert.alert(
        mode === 'renew' ? 'Sözleşme Yenilendi' : mode === 'bosman' ? 'Bosman Ön Sözleşmesi İmzalandı' : 'Transfer Tamamlandı',
        mode === 'bosman'
          ? `${player.name} ile ${years} yıllık (${formatAnnualWage(wage)}${clauseText}) ön sözleşme imzalandı! Gelecek sezon başında bonservissiz katılacak.`
          : `${player.name} ile ${years} yıllık (${formatAnnualWage(wage)}${clauseText}) sözleşme imzalandı!`,
      );
      onClose();
    } else {
      Alert.alert(
        'Teklif Reddedildi',
        `${player.name} bu maaşı yetersiz buldu. Beklentisi yıllık yaklaşık ${formatAnnualWage(demand)}.`,
      );
    }
  };

  return (
    <Modal visible={!!player} animationType="slide" transparent onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <Card style={styles.card}>
            <Text style={styles.kicker}>
              {mode === 'renew'
                ? 'SÖZLEŞME YENİLEME'
                : mode === 'bosman'
                  ? 'BOSMAN KURALI · ÖN SÖZLEŞME (€0)'
                  : 'SERBEST OYUNCU İMZASI (€0 BONSERVİS)'}
            </Text>
            <Text style={styles.title}>{player.name}</Text>
            <Text style={styles.meta}>
              {player.pos} · Güç {player.rating} · {player.age} yaş
              {currentTeam ? ` · ${currentTeam.name}` : ''}
              {mode === 'renew' ? ` · Mevcut: ${player.contractYears} yıl` : ''}
            </Text>

            {refusedReason ? (
              <View style={{ gap: space.md, marginTop: space.sm }}>
                <View style={styles.refusedBox}>
                  <Text style={styles.refusedTitle}>🚫 Görüşme Reddedildi</Text>
                  <Text style={styles.refusedTxt}>{refusedReason}</Text>
                </View>
                <Button title="Kapat" variant="ghost" onPress={onClose} />
              </View>
            ) : (
              <>
                {premiumNote && (
                  <View style={styles.warnBox}>
                    <Text style={styles.warnTxt}>⚠️ {premiumNote}</Text>
                  </View>
                )}

                <Text style={styles.hint}>
                  Oyuncunun maaş beklentisi yıllık yaklaşık{' '}
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{formatAnnualWage(demand)}</Text>.
                  {availableWageSpace !== undefined
                    ? ` (Kalan maaş bütçen: ${formatAnnualWage(Math.max(0, availableWageSpace))})`
                    : ''}
                </Text>

                <Text style={styles.lbl}>SÖZLEŞME SÜRESİ</Text>
                <View style={styles.yearsRow}>
                  {[2, 3, 4, 5].map((y) => {
                    const active = years === y;
                    return (
                      <Pressable
                        key={y}
                        onPress={() => setYears(y)}
                        style={[styles.yearBtn, active && styles.yearActive]}
                      >
                        <Text style={[styles.yearTxt, active && { color: colors.onAccent }]}>{y} Yıl</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.lbl}>
                  SERBEST KALMA MADDESİ {wantsClause ? '(OYUNCU TALEP EDİYOR)' : '(İSTEĞE BAĞLI)'}
                </Text>
                <View style={styles.yearsRow}>
                  <Pressable
                    onPress={() => setIncludeClause(false)}
                    style={[styles.yearBtn, !includeClause && styles.yearActive]}
                  >
                    <Text style={[styles.yearTxt, !includeClause && { color: colors.onAccent }]}>
                      {wantsClause ? '🚫 Kaldır (+%14 Maaş)' : '🚫 Madde Yok'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setIncludeClause(true)}
                    style={[styles.yearBtn, includeClause && styles.yearActive]}
                  >
                    <Text style={[styles.yearTxt, includeClause && { color: colors.onAccent }]}>
                      📜 {formatMoney(clauseAmount)}{!wantsClause ? ' (-%6 Maaş)' : ''}
                    </Text>
                  </Pressable>
                </View>

                <Text style={styles.lbl}>YILLIK MAAŞ TEKLİFİ</Text>
                <View style={styles.stepper}>
                  <Pressable onPress={() => adjust(-step * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>--</Text>
                  </Pressable>
                  <Pressable onPress={() => adjust(-step)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>-</Text>
                  </Pressable>
                  <Text style={styles.wageVal}>{formatAnnualWage(wage)}</Text>
                  <Pressable onPress={() => adjust(step)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => adjust(step * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>++</Text>
                  </Pressable>
                </View>

                <View style={{ gap: space.sm, marginTop: space.md }}>
                  <Button
                    title={
                      mode === 'renew'
                        ? 'Sözleşmeyi Yenile'
                        : mode === 'bosman'
                          ? 'Ön Sözleşme İmzala (Gelecek Sezon)'
                          : 'Ücretsiz Transfer Et'
                    }
                    onPress={handleSubmit}
                  />
                  <Button title="Vazgeç" variant="ghost" onPress={onClose} />
                </View>
              </>
            )}
          </Card>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = makeStyles(() => ({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: space.lg },
  card: { gap: space.sm },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 13 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  refusedBox: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.red,
    borderRadius: radius.md,
    padding: space.md,
    gap: 6,
  },
  refusedTitle: { color: colors.red, fontSize: 14, fontWeight: '800' },
  refusedTxt: { color: colors.text, fontSize: 12, lineHeight: 18 },
  warnBox: {
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.yellow,
    borderRadius: radius.sm,
    padding: space.sm,
  },
  warnTxt: { color: colors.yellow, fontSize: 11, fontWeight: '700', lineHeight: 16 },
  lbl: { color: colors.faint, fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: space.sm, textAlign: 'center' },
  yearsRow: { flexDirection: 'row', gap: space.sm },
  yearBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  yearActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  yearTxt: { color: colors.text, fontSize: 13, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTxt: { color: colors.text, fontSize: 14, fontWeight: '800' },
  wageVal: { flex: 1, color: colors.accent, fontSize: 18, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
}));
