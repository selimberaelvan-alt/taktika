import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { formatMoney, playerValue } from '../game/finance';
import { counterIncomingOffer } from '../game/negotiation';
import { IncomingOffer, Player, Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Button, Card } from './ui';

export function IncomingOfferModal({
  offer,
  player,
  buyer,
  onUpdate,
  onAccept,
  onReject,
  onClose,
}: {
  offer: IncomingOffer | null;
  player: Player | null;
  buyer: Team | null;
  onUpdate: (next: IncomingOffer) => void;
  onAccept: (offer: IncomingOffer) => void;
  onReject: (offerId: string) => void;
  onClose: () => void;
}) {
  const [demand, setDemand] = useState(0);

  useEffect(() => {
    if (offer) {
      setDemand(Math.max(0.05, Math.round(offer.currentOffer * 1.15 * 100) / 100));
    }
  }, [offer?.id]);

  if (!offer || !player || !buyer) return null;

  const val = playerValue(player);
  const step = Math.max(0.05, Math.round(val * 0.05 * 100) / 100);
  const adjust = (delta: number) =>
    setDemand((prev) => Math.max(offer.currentOffer, Math.round((prev + delta) * 100) / 100));

  const handleCounter = () => {
    const next = counterIncomingOffer(offer, demand);
    onUpdate(next);
  };

  return (
    <Modal visible={!!offer} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>GELEN TRANSFER TEKLİFİ</Text>
              <Text style={styles.title}>{player.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 30 }}>
            <Card style={{ gap: space.md }}>
              <View style={styles.topRow}>
                <TeamBadge team={buyer} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.buyerName}>{buyer.name}</Text>
                  <Text style={styles.meta}>
                    {player.pos} · Güç {player.rating} · {player.age} yaş · Sözleşme: {player.contractYears} yıl
                  </Text>
                </View>
              </View>

              <View style={styles.grid}>
                <View style={styles.box}>
                  <Text style={styles.boxLbl}>PİYASA DEĞERİ</Text>
                  <Text style={styles.boxVal}>{formatMoney(val)}</Text>
                </View>
                <View style={styles.box}>
                  <Text style={styles.boxLbl}>GELEN TEKLİF</Text>
                  <Text style={[styles.boxVal, { color: colors.accent }]}>{formatMoney(offer.currentOffer)}</Text>
                </View>
              </View>

              <View style={styles.patienceRow}>
                <Text style={styles.patienceLbl}>ALICI SABRI</Text>
                <View style={styles.dots}>
                  {Array.from({ length: offer.maxPatience }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.dot,
                        {
                          backgroundColor:
                            i < offer.patience
                              ? offer.patience === 1
                                ? colors.red
                                : colors.accent
                              : colors.border,
                        },
                      ]}
                    />
                  ))}
                </View>
              </View>
            </Card>

            <View style={{ gap: 8 }}>
              {offer.logs.map((l, i) => (
                <View
                  key={i}
                  style={[styles.bubble, l.from === 'user' ? styles.bubbleUser : styles.bubbleBuyer]}
                >
                  <Text style={styles.bubbleWho}>{l.from === 'user' ? 'Sen' : buyer.short}</Text>
                  <Text style={styles.bubbleTxt}>{l.text}</Text>
                </View>
              ))}
            </View>

            {offer.status === 'active' && (
              <Card style={{ gap: space.md }}>
                <Text style={styles.offerLbl}>KARŞI TEKLİF (PAZARLIK)</Text>
                <View style={styles.stepper}>
                  <Pressable onPress={() => adjust(-step * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>--</Text>
                  </Pressable>
                  <Pressable onPress={() => adjust(-step)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>-</Text>
                  </Pressable>
                  <Text style={styles.offerVal}>{formatMoney(demand)}</Text>
                  <Pressable onPress={() => adjust(step)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => adjust(step * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>++</Text>
                  </Pressable>
                </View>

                <Button title={`Karşı Teklif Gönder (${formatMoney(demand)})`} onPress={handleCounter} />
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={`Kabul Et (${formatMoney(offer.currentOffer)})`}
                      variant="ghost"
                      onPress={() => onAccept(offer)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="Reddet" variant="ghost" onPress={() => onReject(offer.id)} />
                  </View>
                </View>
              </Card>
            )}

            {offer.status === 'accepted' && (
              <Button
                title={`Satışı Onayla (+${formatMoney(offer.currentOffer)})`}
                onPress={() => onAccept(offer)}
              />
            )}

            {offer.status === 'collapsed' && (
              <Button title="Görüşme Çöktü — Kapat" variant="ghost" onPress={() => onReject(offer.id)} />
            )}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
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
  topRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  buyerName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  grid: { flexDirection: 'row', gap: space.sm },
  box: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.sm,
    alignItems: 'center',
  },
  boxLbl: { color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  boxVal: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  patienceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  patienceLbl: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 6, borderRadius: 3 },
  bubble: { padding: space.md, borderRadius: radius.md, borderWidth: 1, maxWidth: '92%' },
  bubbleBuyer: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.border },
  bubbleUser: { alignSelf: 'flex-end', backgroundColor: colors.accentBg, borderColor: colors.accentDim },
  bubbleWho: { color: colors.faint, fontSize: 10, fontWeight: '800', marginBottom: 3 },
  bubbleTxt: { color: colors.text, fontSize: 13, lineHeight: 18 },
  offerLbl: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTxt: { color: colors.text, fontSize: 15, fontWeight: '800' },
  offerVal: { flex: 1, color: colors.accent, fontSize: 22, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
}));
