import React, { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { marchWeek, monthForWeek } from '../game/academy';
import { formatAnnualWage } from '../game/finance';
import { AcademyProspect, GameState } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { Button, Card, SectionTitle } from './ui';

export function AcademyView({
  game,
  onOfferContract,
}: {
  game: GameState;
  onOfferContract: (prospectId: string, wageOffer: number) => { accepted: boolean; reason?: string };
}) {
  const [selected, setSelected] = useState<AcademyProspect | null>(null);
  const [wageOffer, setWageOffer] = useState(0.005);

  const mWeek = marchWeek(game.totalWeeks);
  const curMonth = monthForWeek(game.currentWeek, game.totalWeeks);
  const prospects = game.academy ?? [];
  const news = game.academyNews ?? [];

  const openModal = (p: AcademyProspect) => {
    setSelected(p);
    setWageOffer(p.desiredWage);
  };

  const adjustWage = (deltaK: number) => {
    setWageOffer((prev) => Math.max(0.001, Math.round((prev + deltaK / 1000) * 10000) / 10000));
  };

  const handleSubmit = () => {
    if (!selected) return;
    const res = onOfferContract(selected.id, wageOffer);
    if (res.accepted) {
      setSelected(null);
      Alert.alert('Sözleşme İmzalandı', `${selected.name} A Takım kadrosuna katıldı!`);
    } else {
      setSelected(null);
      Alert.alert('Teklif Reddedildi', res.reason ?? 'Oyuncu maaş teklifini kabul etmedi.');
    }
  };

  return (
    <View>
      <Card style={styles.infoCard}>
        <View style={styles.infoRow}>
          <Text style={styles.infoTitle}>Genç Akademi</Text>
          <Text style={styles.monthPill}>{curMonth} · {Math.min(game.currentWeek, game.totalWeeks)}. Hf</Text>
        </View>
        <Text style={styles.infoDesc}>
          Her yıl <Text style={{ color: colors.accent, fontWeight: '700' }}>Mart ayında ({mWeek}. hafta)</Text> yeni gençler
          akademiden çıkar. A Takıma almadığın yetenekleri diğer kulüpler kapabilir!
        </Text>
      </Card>

      <SectionTitle>Altyapı Oyuncuları ({prospects.length})</SectionTitle>
      {prospects.length === 0 ? (
        <Card>
          <Text style={styles.empty}>
            Şu an akademide bekleyen oyuncu yok. Yeni çıkış Mart ayında ({mWeek}. hafta).
          </Text>
        </Card>
      ) : (
        <View style={{ gap: space.sm }}>
          {prospects.map((p) => (
            <Card key={p.id} style={styles.prospectCard}>
              <View style={styles.pTop}>
                <View style={styles.posBox}>
                  <Text style={styles.posTxt}>{p.pos}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pName}>{p.name}</Text>
                  <Text style={styles.pMeta}>
                    {p.age} yaş · Beklenen maaş: ~{formatAnnualWage(p.desiredWage)}
                    {p.rejectedCount > 0 ? ' · Teklif reddetti!' : ''}
                  </Text>
                </View>
              </View>

              <View style={styles.ratingsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statLbl}>GÜNCEL GÜÇ</Text>
                  <Text style={styles.statVal}>{p.rating}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLbl}>POTANSİYEL</Text>
                  <Text
                    style={[
                      styles.statVal,
                      { color: p.potential >= 84 ? colors.accent : p.potential >= 76 ? colors.blue : colors.text },
                    ]}
                  >
                    {p.potential}
                  </Text>
                </View>
                <Pressable onPress={() => openModal(p)} style={styles.promoteBtn}>
                  <Text style={styles.promoteTxt}>A Takıma Al</Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      )}

      {news.length > 0 && (
        <>
          <SectionTitle>Akademi Haberleri</SectionTitle>
          <Card style={{ gap: 8 }}>
            {news.map((n, i) => (
              <Text key={i} style={styles.newsLine}>
                {n}
              </Text>
            ))}
          </Card>
        </>
      )}

      {/* A Takıma Alma & Maaş Önerisi Modalı */}
      <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalOverlay} edges={['top', 'bottom']}>
            {selected && (
              <Card style={styles.modalCard}>
                <Text style={styles.modalKicker}>PROFESYONEL SÖZLEŞME</Text>
                <Text style={styles.modalTitle}>{selected.name}</Text>
                <Text style={styles.modalMeta}>
                  {selected.pos} · {selected.age} yaş · Güncel: {selected.rating} · Potansiyel:{' '}
                  <Text style={{ color: colors.accent, fontWeight: '800' }}>{selected.potential}</Text>
                </Text>

                <Text style={styles.modalHint}>
                  Oyuncunun beklentisi yıllık yaklaşık{' '}
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{formatAnnualWage(selected.desiredWage)}</Text>.
                  Düşük teklif verirsen reddedip başka kulübe gidebilir.
                </Text>

                <Text style={styles.offerLbl}>YILLIK MAAŞ TEKLİFİN</Text>
                <View style={styles.stepper}>
                  <Pressable onPress={() => adjustWage(-2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>--</Text>
                  </Pressable>
                  <Pressable onPress={() => adjustWage(-1)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>-</Text>
                  </Pressable>
                  <Text style={styles.offerVal}>{formatAnnualWage(wageOffer)}</Text>
                  <Pressable onPress={() => adjustWage(1)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => adjustWage(2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>++</Text>
                  </Pressable>
                </View>

                <View style={{ gap: space.sm, marginTop: space.md }}>
                  <Button title="Maaş Öner ve A Takıma Al" onPress={handleSubmit} />
                  <Button title="Vazgeç" variant="ghost" onPress={() => setSelected(null)} />
                </View>
              </Card>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

const styles = makeStyles(() => ({
  infoCard: { gap: 6 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  monthPill: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: colors.accentBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  infoDesc: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  empty: { color: colors.faint, fontSize: 13, textAlign: 'center' },
  prospectCard: { gap: space.md, padding: space.md },
  pTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  posBox: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posTxt: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  pName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  pMeta: { color: colors.muted, fontSize: 11, marginTop: 2 },
  ratingsRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 7,
    alignItems: 'center',
  },
  statLbl: { color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 0.6 },
  statVal: { color: colors.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  promoteBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoteTxt: { color: colors.onAccent, fontSize: 12, fontWeight: '800' },
  newsLine: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: space.lg,
  },
  modalCard: { gap: space.sm },
  modalKicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  modalTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  modalMeta: { color: colors.muted, fontSize: 13 },
  modalHint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  offerLbl: { color: colors.faint, fontSize: 10, fontWeight: '700', letterSpacing: 1, textAlign: 'center', marginTop: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  stepBtn: {
    paddingHorizontal: 9,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  offerVal: {
    flex: 1,
    color: colors.accent,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
}));
