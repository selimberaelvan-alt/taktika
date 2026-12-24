import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { MoreDotsIcon, PlayIcon, PlusIcon, ThemeIcon } from '../components/NavIcons';
import { listSlotSummaries, SaveSlot, SlotSummary } from '../game/storage';
import { colors, makeStyles, radius, space, ThemeMode } from '../theme';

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
  const firstEmptySlot = ([1, 2, 3] as SaveSlot[]).find((s) => !slots[s - 1]);

  const handleNewPress = () => {
    if (firstEmptySlot) {
      onNewCareer(firstEmptySlot);
      return;
    }
    Alert.alert(
      'Tüm Kayıt Slotları Dolu',
      '3 slot da dolu. Yeni kariyeri hangi slotun üzerine kurmak istersin? (Seçsen bile takım seçip başlatana kadar mevcut kaydın silinmez.)',
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Slot 1', onPress: () => onNewCareer(1) },
        { text: 'Slot 2', onPress: () => onNewCareer(2) },
        { text: 'Slot 3', onPress: () => onNewCareer(3) },
      ],
    );
  };

  const handleSlotMenu = (s: SaveSlot, info: SlotSummary) => {
    Alert.alert(`Slot ${s} · ${info.teamName}`, `${info.leagueName} · ${info.season}/${String(info.season + 1).slice(-2)}`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Kariyeri Yükle', onPress: () => onLoadSlot(s) },
      {
        text: 'Slotu Kalıcı Sil',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Emin misin?',
            `Slot ${s} (${info.teamName}) kalıcı olarak silinecek ve geri alınamayacak.`,
            [
              { text: 'Hayır, Kalsın', style: 'cancel' },
              {
                text: 'Evet, Sil',
                style: 'destructive',
                onPress: async () => {
                  await onDeleteSlot(s);
                  refresh();
                },
              },
            ],
          );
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
      {/* Üst Hero Banner — Hafif Vektör Saha Çizgisi Arka Planı */}
      <View style={styles.heroCard}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 360 220"
          preserveAspectRatio="xMidYMid slice"
          style={styles.heroPitchBg}
          pointerEvents="none"
        >
          <Rect x="14" y="14" width="332" height="192" rx="8" fill="none" stroke={colors.accent} strokeOpacity={0.1} strokeWidth={1.2} />
          <Line x1="180" y1="14" x2="180" y2="206" stroke={colors.accent} strokeOpacity={0.1} strokeWidth={1.2} />
          <Circle cx="180" cy="110" r="38" fill="none" stroke={colors.accent} strokeOpacity={0.11} strokeWidth={1.2} />
          <Circle cx="180" cy="110" r="3" fill={colors.accent} fillOpacity={0.16} />
          <Rect x="14" y="64" width="46" height="92" fill="none" stroke={colors.accent} strokeOpacity={0.09} strokeWidth={1.2} />
          <Rect x="300" y="64" width="46" height="92" fill="none" stroke={colors.accent} strokeOpacity={0.09} strokeWidth={1.2} />
        </Svg>

        <View style={styles.heroTopBar}>
          <View style={styles.seasonBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.seasonBadgeTxt}>SEZON 2026/27</Text>
          </View>
          <Pressable onPress={onToggleTheme} style={styles.themeBtn} hitSlop={8}>
            <ThemeIcon color={colors.text} dark={themeMode === 'dark'} size={15} />
            <Text style={styles.themeTxt}>{themeMode === 'dark' ? 'Açık' : 'Koyu'}</Text>
          </Pressable>
        </View>

        <View style={styles.heroCenter}>
          <View style={styles.logoFrame}>
            <Image source={APP_ICON} style={styles.logoImg} resizeMode="cover" />
          </View>
          <Text style={styles.title}>TAKTİKA</Text>
          <Text style={styles.subtitle}>FOOTBALL MANAGEMENT · 12 LİG · 324 KULÜP</Text>
        </View>
      </View>

      {/* Aktif Kariyer Devam Kartı */}
      {hasActiveGame && activeMeta && (
        <View style={styles.continueCard}>
          <View style={styles.continueStripe} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.continueTop}>
              <Text style={styles.kicker}>AKTİF KARİYER · SLOT {activeSlot}</Text>
              <Text style={styles.weekPill}>
                {activeMeta.season}/{String(activeMeta.season + 1).slice(-2)} · {activeMeta.week}. HAFTA
              </Text>
            </View>
            <Text style={styles.activeTeam} numberOfLines={1}>{activeMeta.teamName}</Text>
            <Text style={styles.activeLeague} numberOfLines={1}>{activeMeta.leagueName}</Text>
            <Pressable onPress={onContinue} style={styles.primaryCta}>
              <PlayIcon color={colors.onAccent} size={14} />
              <Text style={styles.primaryCtaTxt}>KARİYERE DEVAM ET</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Yeni Kariyer Butonu */}
      <Pressable
        onPress={handleNewPress}
        style={[styles.newCareerBtn, !hasActiveGame && styles.primaryCta]}
      >
        <PlusIcon color={hasActiveGame ? colors.text : colors.onAccent} size={16} />
        <Text style={[styles.newCareerTxt, !hasActiveGame && styles.primaryCtaTxt]}>
          {firstEmptySlot ? `YENİ KARİYER BAŞLAT (SLOT ${firstEmptySlot})` : 'YENİ KARİYER BAŞLAT'}
        </Text>
      </Pressable>

      {/* Kayıtlı Kariyer Slotları */}
      <View style={{ gap: 8, marginTop: 4 }}>
        <View style={styles.secHead}>
          <Text style={styles.sectionLbl}>KAYIT SLOTLARI</Text>
          <Text style={styles.secHint}>Güvenli Yerel Kayıt</Text>
        </View>
        {([1, 2, 3] as SaveSlot[]).map((s) => {
          const info = slots[s - 1];
          const isCur = s === activeSlot && hasActiveGame;
          return (
            <Pressable
              key={s}
              onPress={() => (info ? onLoadSlot(s) : onNewCareer(s))}
              style={[styles.slotRow, isCur && styles.slotRowActive]}
            >
              <View style={[styles.slotBadge, isCur && styles.slotBadgeActive]}>
                <Text style={[styles.slotNum, isCur && { color: colors.onAccent }]}>0{s}</Text>
              </View>
              <View style={{ flex: 1 }}>
                {info ? (
                  <>
                    <Text style={styles.slotTeam} numberOfLines={1}>{info.teamName}</Text>
                    <Text style={styles.slotMeta} numberOfLines={1}>
                      {info.leagueName} · {info.season}/{String(info.season + 1).slice(-2)} · {info.week}. Hafta
                    </Text>
                  </>
                ) : (
                  <Text style={styles.slotEmpty}>Boş Slot — Yeni Kariyer Başlat</Text>
                )}
              </View>
              {info ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={styles.loadTag}>
                    <Text style={styles.loadTagTxt}>{isCur ? 'Aktif' : 'Yükle'}</Text>
                  </View>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      handleSlotMenu(s, info);
                    }}
                    style={styles.moreBtn}
                    hitSlop={8}
                  >
                    <MoreDotsIcon color={colors.muted} size={16} />
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.emptyArrow}>+</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.footer}>2D FİZİK MAÇ MOTORU · UEFA 36 TAKIM FORMATI · IFAB KURALLARI</Text>
    </ScrollView>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: space.lg,
    paddingTop: space.md,
    paddingBottom: 36,
    gap: 14,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    padding: space.md,
    paddingBottom: 22,
  },
  heroPitchBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seasonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  seasonBadgeTxt: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  themeTxt: { color: colors.text, fontSize: 11, fontWeight: '700' },
  heroCenter: {
    alignItems: 'center',
    marginTop: 18,
    gap: 6,
  },
  logoFrame: {
    width: 88,
    height: 88,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.accentBg,
  },
  logoImg: { width: '100%', height: '100%' },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4.5,
    marginTop: 6,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  continueCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    overflow: 'hidden',
    padding: 14,
    paddingLeft: 18,
  },
  continueStripe: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: colors.accent,
  },
  continueTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  weekPill: { color: colors.muted, fontSize: 10.5, fontWeight: '700' },
  activeTeam: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 2 },
  activeLeague: { color: colors.muted, fontSize: 12, marginBottom: 8 },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  primaryCtaTxt: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  newCareerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  newCareerTxt: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  secHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  sectionLbl: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  secHint: { color: colors.faint, fontSize: 10.5, fontWeight: '600' },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBadgeActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  slotNum: { color: colors.muted, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  slotTeam: { color: colors.text, fontSize: 14, fontWeight: '800' },
  slotMeta: { color: colors.muted, fontSize: 11, marginTop: 1 },
  slotEmpty: { color: colors.faint, fontSize: 12.5, fontWeight: '600' },
  loadTag: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loadTagTxt: { color: colors.text, fontSize: 11, fontWeight: '800' },
  moreBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyArrow: { color: colors.accent, fontSize: 18, fontWeight: '700', paddingHorizontal: 6 },
  footer: {
    color: colors.faint,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 8,
  },
}));
