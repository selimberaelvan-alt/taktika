import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { listSlotSummaries, SaveSlot, SlotSummary } from '../game/storage';
import { colors, makeStyles, radius, space, ThemeMode } from '../theme';
import { Button, Card } from '../components/ui';

const APP_ICON = require('../../assets/icon.png');

export function MainMenuScreen({
  activeSlot,
  hasActiveGame,
  themeMode,
  onToggleTheme,
  onContinue,
  onNewCareer,
  onLoadSlot,
  onDeleteSlot,
}: {
  activeSlot: SaveSlot;
  hasActiveGame: boolean;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onContinue: () => void;
  onNewCareer: (targetSlot: SaveSlot) => void;
  onLoadSlot: (slot: SaveSlot) => void;
  onDeleteSlot: (slot: SaveSlot) => Promise<void>;
}) {
  const [slots, setSlots] = useState<(SlotSummary | null)[]>([null, null, null]);

  const refresh = () => {
    listSlotSummaries().then(setSlots);
  };

  useEffect(() => {
    refresh();
  }, [activeSlot, hasActiveGame]);

  const activeMeta = slots[activeSlot - 1];
  const firstEmptySlot = ([1, 2, 3] as SaveSlot[]).find((s) => !slots[s - 1]) ?? activeSlot;

  const handleNewPress = () => {
    const empty = ([1, 2, 3] as SaveSlot[]).find((s) => !slots[s - 1]);
    if (empty) {
      onNewCareer(empty);
      return;
    }
    Alert.alert(
      'Tüm Slotlar Dolu',
      `3 kayıt slotu da dolu. Yeni kariyer Slot ${activeSlot} üzerine yazılsın mı?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: `Slot ${activeSlot} Üzerine Yaz`, style: 'destructive', onPress: () => onNewCareer(activeSlot) },
      ],
    );
  };

  const handleDelete = (s: SaveSlot, teamName: string) => {
    Alert.alert('Kariyeri Sil', `Slot ${s} (${teamName}) kalıcı olarak silinsin mi?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          await onDeleteSlot(s);
          refresh();
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Üst Bar: Tema Değiştirici */}
      <View style={styles.topRow}>
        <View style={styles.verPill}>
          <Text style={styles.verTxt}>TAKTİKA · 2026/27</Text>
        </View>
        <Pressable onPress={onToggleTheme} style={styles.themeBtn}>
          <Text style={styles.themeTxt}>{themeMode === 'dark' ? '☀️ Aydınlık' : '🌙 Koyu'}</Text>
        </Pressable>
      </View>

      {/* Logo & Başlık */}
      <View style={styles.hero}>
        <View style={styles.logoFrame}>
          <Image source={APP_ICON} style={styles.logoImg} resizeMode="cover" />
        </View>
        <Text style={styles.title}>TAKTİKA</Text>
        <Text style={styles.subtitle}>Mobil Futbol Menajerlik · 12 Lig · 324 Kulüp</Text>
      </View>

      {/* Ana Aksiyonlar */}
      <View style={{ gap: space.sm }}>
        {hasActiveGame && activeMeta && (
          <Card style={styles.continueCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.kicker}>SON OYNANAN KARİYER · SLOT {activeSlot}</Text>
              <Text style={styles.seasonTag}>
                {activeMeta.season}/{String(activeMeta.season + 1).slice(-2)} · {activeMeta.week}. Hf
              </Text>
            </View>
            <Text style={styles.activeTeam}>{activeMeta.teamName}</Text>
            <Text style={styles.activeLeague}>{activeMeta.leagueName}</Text>
            <View style={{ marginTop: space.xs }}>
              <Button title="▶ Kariyere Devam Et" onPress={onContinue} />
            </View>
          </Card>
        )}

        <Button
          title={hasActiveGame ? `🆕 Yeni Kariyer Başlat (Slot ${firstEmptySlot})` : '🆕 Yeni Kariyer Başlat'}
          variant={hasActiveGame ? 'ghost' : 'primary'}
          onPress={handleNewPress}
        />
      </View>

      {/* Kayıtlı Kariyerler (3 Slot) */}
      <View style={{ gap: space.sm, marginTop: space.sm }}>
        <Text style={styles.sectionLbl}>💾 KAYITLI KARİYERLER</Text>
        {([1, 2, 3] as SaveSlot[]).map((s) => {
          const info = slots[s - 1];
          const isCur = s === activeSlot && hasActiveGame;
          return (
            <View key={s} style={[styles.slotRow, isCur && styles.slotRowActive]}>
              <View style={styles.slotBadge}>
                <Text style={[styles.slotNum, isCur && { color: colors.accent }]}>{s}</Text>
              </View>
              <View style={{ flex: 1 }}>
                {info ? (
                  <>
                    <Text style={styles.slotTeam} numberOfLines={1}>
                      {info.teamName}
                    </Text>
                    <Text style={styles.slotMeta} numberOfLines={1}>
                      {info.leagueName} · {info.season}/{String(info.season + 1).slice(-2)} · {info.week}. Hafta
                    </Text>
                  </>
                ) : (
                  <Text style={styles.slotEmpty}>Boş Kayıt Slotu</Text>
                )}
              </View>
              {info ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable onPress={() => onLoadSlot(s)} style={styles.loadBtn}>
                    <Text style={styles.loadTxt}>Yükle</Text>
                  </Pressable>
                  <Pressable onPress={() => handleDelete(s, info.teamName)} style={styles.delBtn}>
                    <Text style={styles.delTxt}>Sil</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => onNewCareer(s)} style={styles.newSlotBtn}>
                  <Text style={styles.newSlotTxt}>Başlat</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>

      <Text style={styles.footer}>2D Fizik Maç Motoru · 36 Takımlı Avrupa Kupaları · 12 Oynanabilir Lig</Text>
    </ScrollView>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: space.lg,
    paddingTop: space.md,
    paddingBottom: 36,
    gap: space.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  verPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  verTxt: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  themeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  themeTxt: { color: colors.text, fontSize: 11, fontWeight: '700' },
  hero: {
    alignItems: 'center',
    paddingVertical: space.md,
    gap: 8,
  },
  logoFrame: {
    width: 104,
    height: 104,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: '#07130D',
  },
  logoImg: { width: '100%', height: '100%' },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 4,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  continueCard: {
    borderColor: colors.accentDim,
    gap: 4,
  },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  seasonTag: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  activeTeam: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 2 },
  activeLeague: { color: colors.muted, fontSize: 12, marginBottom: 4 },
  sectionLbl: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  slotRowActive: {
    borderColor: colors.accentDim,
    backgroundColor: colors.accentBg,
  },
  slotBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotNum: { color: colors.text, fontSize: 13, fontWeight: '900' },
  slotTeam: { color: colors.text, fontSize: 14, fontWeight: '800' },
  slotMeta: { color: colors.muted, fontSize: 11, marginTop: 1 },
  slotEmpty: { color: colors.faint, fontSize: 13, fontStyle: 'italic' },
  loadBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  loadTxt: { color: '#06120B', fontSize: 11.5, fontWeight: '800' },
  delBtn: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  delTxt: { color: colors.red, fontSize: 11.5, fontWeight: '700' },
  newSlotBtn: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  newSlotTxt: { color: colors.accent, fontSize: 11.5, fontWeight: '800' },
  footer: {
    color: colors.faint,
    fontSize: 10.5,
    textAlign: 'center',
    marginTop: space.md,
  },
}));
