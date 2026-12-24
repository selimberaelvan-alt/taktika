import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { listSlotSummaries, SaveSlot, SlotSummary } from '../game/storage';
import { colors, radius, space, makeStyles } from '../theme';
import { Button, Card } from './ui';

export function SaveSlotsModal({
  visible,
  activeSlot,
  onSelectSlot,
  onDeleteSlot,
  onClose,
}: {
  visible: boolean;
  activeSlot: SaveSlot;
  onSelectSlot: (slot: SaveSlot) => void;
  onDeleteSlot: (slot: SaveSlot) => void;
  onClose: () => void;
}) {
  const [summaries, setSummaries] = useState<(SlotSummary | null)[]>([null, null, null]);

  useEffect(() => {
    if (visible) {
      listSlotSummaries().then(setSummaries);
    }
  }, [visible, activeSlot]);

  const confirmDelete = (slot: SaveSlot) => {
    Alert.alert(`Kayıt ${slot} Sil`, 'Bu slottaki kariyer kalıcı olarak silinecek. Emin misin?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          onDeleteSlot(slot);
          setTimeout(() => listSlotSummaries().then(setSummaries), 150);
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <Card style={styles.card}>
            <Text style={styles.kicker}>ÇOKLU KAYIT YUVALARI</Text>
            <Text style={styles.title}>Kariyer Slotları</Text>
            <Text style={styles.sub}>3 farklı kariyeri aynı anda saklayıp istediğin zaman geçiş yapabilirsin.</Text>

            <View style={{ gap: space.sm, marginVertical: space.sm }}>
              {([1, 2, 3] as SaveSlot[]).map((slot, idx) => {
                const info = summaries[idx];
                const isActive = slot === activeSlot;
                return (
                  <View
                    key={slot}
                    style={[styles.slotRow, isActive && { borderColor: colors.accent, backgroundColor: colors.accentBg }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.slotTitle}>
                        Slot {slot} {isActive ? '· AKTİF' : ''}
                      </Text>
                      {info ? (
                        <Text style={styles.slotMeta} numberOfLines={1}>
                          {info.teamName} · {info.leagueName} · {info.season} ({info.week}. Hf)
                        </Text>
                      ) : (
                        <Text style={styles.slotEmpty}>Boş — Yeni kariyer başlat</Text>
                      )}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {!isActive && (
                        <Pressable
                          onPress={() => {
                            onSelectSlot(slot);
                            onClose();
                          }}
                          style={styles.loadBtn}
                        >
                          <Text style={styles.loadTxt}>{info ? 'Yükle' : 'Aç'}</Text>
                        </Pressable>
                      )}
                      {info && (
                        <Pressable onPress={() => confirmDelete(slot)} style={styles.delBtn}>
                          <Text style={styles.delTxt}>Sil</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>

            <Button title="Kapat" variant="ghost" onPress={onClose} />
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
  sub: { color: colors.muted, fontSize: 12 },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  slotTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  slotMeta: { color: colors.muted, fontSize: 11, marginTop: 2 },
  slotEmpty: { color: colors.faint, fontSize: 11, marginTop: 2 },
  loadBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  loadTxt: { color: colors.onAccent, fontSize: 12, fontWeight: '800' },
  delBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  delTxt: { color: colors.red, fontSize: 12, fontWeight: '700' },
}));
