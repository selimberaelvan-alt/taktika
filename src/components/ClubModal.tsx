import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  activeSponsorList,
  FACILITY_META,
  getSponsorOffersForSlot,
  MAX_FACILITY_LEVEL,
  SPONSOR_SLOTS,
  upgradeCost,
  upgradeWeeks,
} from '../game/facilities';
import { DEFAULT_FOREIGN_RULES, formatAnnualWage, formatMoney, squadWeeklyWage, WEEKS_PER_YEAR } from '../game/finance';
import { Facilities, GameState, SponsorDeal, SponsorSlot } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { Button, Card, SectionTitle } from './ui';

export type ClubTab = 'budget' | 'board' | 'facilities' | 'sponsor';

const CLUB_TABS: { id: ClubTab; label: string }[] = [
  { id: 'budget', label: 'Bütçe' },
  { id: 'board', label: 'Yönetim' },
  { id: 'facilities', label: 'Tesisler' },
  { id: 'sponsor', label: 'Sponsor' },
];

export function ClubModal({
  visible,
  initialTab = 'facilities',
  game,
  onUpgrade,
  onSelectSponsor,
  onRequestFunds,
  onShiftBudget,
  onClose,
}: {
  visible: boolean;
  initialTab?: ClubTab;
  game: GameState;
  onUpgrade: (key: keyof Facilities, cost: number, weeks: number) => void;
  onSelectSponsor: (deal: SponsorDeal) => void;
  onRequestFunds: () => void;
  /** deltaMoney: +1M = maaştan bonservise (-€20K/hf), -1M = bonservisten maaşa (+€20K/hf) */
  onShiftBudget: (deltaMoney: number) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ClubTab>(initialTab);
  const [spSlot, setSpSlot] = useState<SponsorSlot>('chest');

  useEffect(() => {
    if (visible) setTab(initialTab);
  }, [visible, initialTab]);

  const fac = game.facilities ?? { stadium: 1, academy: 1, medical: 1 };
  const build = game.facilityBuild;
  const trust = game.boardTrust ?? 72;
  const curWage = squadWeeklyWage(game.players, game.userTeamId);
  const wBudget = game.wageBudget ?? curWage + 0.1;
  const foreignRule = game.foreignRules?.[game.leagueId] ?? DEFAULT_FOREIGN_RULES[game.leagueId];

  const handleUpgrade = (key: keyof Facilities, name: string, lvl: number) => {
    if (lvl >= MAX_FACILITY_LEVEL) return;
    if (build) {
      Alert.alert('İnşaat Sürüyor', 'Aynı anda sadece bir tesis geliştirilebilir. Mevcut inşaatın bitmesini bekle.');
      return;
    }
    const cost = upgradeCost(lvl);
    const weeks = upgradeWeeks(key, lvl);
    if (game.money < cost) {
      Alert.alert('Yetersiz Bütçe', `${name} yükseltmesi için ${formatMoney(cost)} gerekiyor.`);
      return;
    }
    Alert.alert(
      'Tesis İnşaatı Başlat',
      `${name} seviyesini ${lvl} → ${lvl + 1} yapmak için ${formatMoney(cost)} ödenecek.\n\nTahmini inşaat süresi: ${weeks} hafta.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'İnşaatı Başlat', onPress: () => onUpgrade(key, cost, weeks) },
      ],
    );
  };

  const titleByTab: Record<ClubTab, string> = {
    budget: 'Bütçe & Mali Yapı',
    board: 'Yönetim Kurulu',
    facilities: 'Kulüp Tesisleri',
    sponsor: 'Sponsorluklar',
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>KULÜP MERKEZİ</Text>
              <Text style={styles.title}>{titleByTab[tab]}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          {/* Üst Menü: Bütçe | Yönetim | Tesisler | Sponsor */}
          <View style={styles.topTabs}>
            {CLUB_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  style={[styles.topTabBtn, active && styles.topTabActive]}
                >
                  <Text style={[styles.topTabTxt, active && { color: colors.onAccent }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
            {tab === 'budget' && (
              <View style={{ gap: space.md }}>
                <View style={styles.budgetBar}>
                  <View>
                    <Text style={styles.budgetLbl}>TRANSFER BÜTÇESİ</Text>
                    <Text style={styles.budgetVal}>{formatMoney(game.money)}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.budgetLbl}>YILLIK MAAŞ BÜTÇESİ</Text>
                    <Text style={[styles.budgetVal, { fontSize: 14, color: colors.text }]}>
                      {formatMoney(curWage * WEEKS_PER_YEAR)} / {formatMoney(wBudget * WEEKS_PER_YEAR)}
                    </Text>
                  </View>
                </View>

                <Card style={{ gap: 10 }}>
                  <Text style={styles.budgetLbl}>⚖️ BÜTÇE DAĞITIMI (BONSERVİS ⇄ MAAŞ)</Text>
                  <Text style={styles.facDesc}>
                    €1M transfer bütçesi = €1M/yıl maaş bütçesi. Mevcut yıllık maaş yükünün ({formatAnnualWage(curWage)}) altına inilemez.
                  </Text>
                  <View style={{ flexDirection: 'row', gap: space.sm }}>
                    <Pressable
                      disabled={wBudget - curWage < 1 / WEEKS_PER_YEAR}
                      onPress={() => onShiftBudget(1)}
                      style={[styles.shiftBtn, wBudget - curWage < 1 / WEEKS_PER_YEAR && { opacity: 0.4 }]}
                    >
                      <Text style={styles.shiftTxt}>← +€1M Bonservis</Text>
                      <Text style={styles.shiftSub}>-€1M/yıl Maaş</Text>
                    </Pressable>
                    <Pressable
                      disabled={game.money < 1}
                      onPress={() => onShiftBudget(-1)}
                      style={[styles.shiftBtn, game.money < 1 && { opacity: 0.4 }]}
                    >
                      <Text style={styles.shiftTxt}>+€1M/yıl Maaş →</Text>
                      <Text style={styles.shiftSub}>-€1M Bonservis</Text>
                    </Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', gap: space.sm }}>
                    <Pressable
                      disabled={wBudget - curWage < 5 / WEEKS_PER_YEAR}
                      onPress={() => onShiftBudget(5)}
                      style={[styles.shiftBtn, wBudget - curWage < 5 / WEEKS_PER_YEAR && { opacity: 0.4 }]}
                    >
                      <Text style={styles.shiftTxt}>← +€5M Bonservis</Text>
                      <Text style={styles.shiftSub}>-€5M/yıl Maaş</Text>
                    </Pressable>
                    <Pressable
                      disabled={game.money < 5}
                      onPress={() => onShiftBudget(-5)}
                      style={[styles.shiftBtn, game.money < 5 && { opacity: 0.4 }]}
                    >
                      <Text style={styles.shiftTxt}>+€5M/yıl Maaş →</Text>
                      <Text style={styles.shiftSub}>-€5M Bonservis</Text>
                    </Pressable>
                  </View>
                </Card>

                <Card style={{ gap: 6 }}>
                  <Text style={styles.budgetLbl}>LİG YABANCI KURALI</Text>
                  <Text style={styles.facDesc}>
                    Kadroda en fazla <Text style={{ color: colors.text, fontWeight: '800' }}>{foreignRule.maxSquad}</Text> yabancı · İlk 11'de en fazla{' '}
                    <Text style={{ color: colors.text, fontWeight: '800' }}>{foreignRule.maxXI}</Text> yabancı oyuncu oynayabilir.
                  </Text>
                </Card>
              </View>
            )}

            {tab === 'board' && (
              <View style={{ gap: space.md }}>
                <Card style={{ gap: space.sm }}>
                  <View style={styles.facRow}>
                    <Text style={styles.facName}>Yönetim Güveni</Text>
                    <Text
                      style={{
                        color: trust >= 65 ? colors.accent : trust >= 45 ? colors.yellow : colors.red,
                        fontWeight: '800',
                        fontSize: 16,
                      }}
                    >
                      %{trust}
                    </Text>
                  </View>
                  <View style={styles.trustTrack}>
                    <View
                      style={{
                        width: `${trust}%`,
                        height: 7,
                        backgroundColor: trust >= 65 ? colors.accent : trust >= 45 ? colors.yellow : colors.red,
                      }}
                    />
                  </View>
                  <Text style={styles.facDesc}>
                    Sezon Hedefi: <Text style={{ color: colors.text, fontWeight: '800' }}>İlk {game.boardTarget}</Text>
                  </Text>
                  {game.boardWarning && (
                    <View style={styles.warnBox}>
                      <Text style={styles.warnTxt}>{game.boardWarning}</Text>
                    </View>
                  )}
                </Card>

                <Card style={{ gap: space.sm }}>
                  <Text style={styles.budgetLbl}>EK FİNANSAL DESTEK</Text>
                  <Text style={styles.facDesc}>
                    Yönetim güvenin yüksekse başkanlıktan transfer ve kulüp giderleri için ek bütçe talep edebilirsin.
                  </Text>
                  <Button title="💰 Yönetimden Ek Bütçe İste" variant="primary" onPress={onRequestFunds} />
                </Card>
              </View>
            )}

            {tab === 'facilities' && (
              <View style={{ gap: space.sm }}>
                <View style={styles.budgetBar}>
                  <Text style={styles.budgetLbl}>KULÜP KASASI</Text>
                  <Text style={styles.budgetVal}>{formatMoney(game.money)}</Text>
                </View>

                <SectionTitle>Kulüp Tesisleri</SectionTitle>
                {FACILITY_META.map((f) => {
                  const lvl = fac[f.key] ?? 1;
                  const maxed = lvl >= MAX_FACILITY_LEVEL;
                  const cost = upgradeCost(lvl);
                  const weeks = upgradeWeeks(f.key, lvl);
                  const isBuildingThis = build?.key === f.key;
                  const canAfford = game.money >= cost && !build;
                  return (
                    <Card key={f.key} style={isBuildingThis ? { ...styles.facCard, borderColor: colors.yellow } : styles.facCard}>
                      <View style={styles.facRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.facName}>
                            {f.name} <Text style={{ color: colors.accent }}>Sv. {lvl}/{MAX_FACILITY_LEVEL}</Text>
                          </Text>
                          <Text style={styles.facDesc}>
                            {isBuildingThis
                              ? `🏗️ İnşaat sürüyor · ${build!.weeksLeft} hafta kaldı (→ Sv. ${build!.targetLevel})`
                              : `${f.desc(lvl)}${!maxed ? ` · ${weeks} hafta` : ''}`}
                          </Text>
                        </View>
                        {maxed ? (
                          <View style={styles.maxPill}>
                            <Text style={styles.maxTxt}>MAKS</Text>
                          </View>
                        ) : isBuildingThis ? (
                          <View style={[styles.maxPill, { borderColor: colors.yellow }]}>
                            <Text style={[styles.maxTxt, { color: colors.yellow }]}>{build!.weeksLeft} HF</Text>
                          </View>
                        ) : (
                          <Pressable
                            onPress={() => handleUpgrade(f.key, f.name, lvl)}
                            style={[styles.upBtn, !canAfford && styles.upDisabled]}
                          >
                            <Text style={[styles.upPrice, !canAfford && { color: colors.faint }]}>
                              {formatMoney(cost)}
                            </Text>
                            <Text style={[styles.upLbl, !canAfford && { color: colors.faint }]}>İNŞA ET</Text>
                          </Pressable>
                        )}
                      </View>
                      <View style={styles.bars}>
                        {Array.from({ length: MAX_FACILITY_LEVEL }).map((_, i) => (
                          <View
                            key={i}
                            style={[styles.barSeg, { backgroundColor: i < lvl ? colors.accent : colors.border }]}
                          />
                        ))}
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}

            {tab === 'sponsor' && (() => {
              const allActive = activeSponsorList(game);
              const totalWeekly = allActive.reduce((s, sp) => s + sp.weeklyBonus, 0);
              const currentDeal =
                game.sponsors?.[spSlot] ?? (spSlot === 'chest' ? game.sponsor : undefined);
              const { deals: slotDeals, tierLabel, mult } = getSponsorOffersForSlot(game, spSlot);
              const slotMeta = SPONSOR_SLOTS.find((s) => s.key === spSlot)!;

              return (
                <View style={{ gap: space.sm }}>
                  <View style={styles.budgetBar}>
                    <Text style={styles.budgetLbl}>AKTİF SPONSORLAR ({allActive.length}/3)</Text>
                    <Text style={styles.budgetVal}>+{formatMoney(totalWeekly)}/hf</Text>
                  </View>

                  <View style={[styles.topTabs, { paddingHorizontal: 0, paddingTop: 0 }]}>
                    {SPONSOR_SLOTS.map((sl) => {
                      const active = spSlot === sl.key;
                      const signed = Boolean(game.sponsors?.[sl.key] || (sl.key === 'chest' && game.sponsor));
                      return (
                        <Pressable
                          key={sl.key}
                          onPress={() => setSpSlot(sl.key)}
                          style={[styles.topTabBtn, active && styles.topTabActive]}
                        >
                          <Text style={[styles.topTabTxt, active && { color: colors.onAccent }]}>
                            {sl.icon} {sl.label} {signed ? '✓' : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <SectionTitle>{slotMeta.icon} {slotMeta.label} Sponsoru</SectionTitle>
                  {currentDeal ? (
                    <Card style={{ borderColor: colors.accentDim, gap: 6 }}>
                      <Text style={styles.spActive}>AKTİF {slotMeta.label.toUpperCase()} SPONSORU</Text>
                      <Text style={styles.facName}>{currentDeal.name}</Text>
                      <Text style={styles.facDesc}>{currentDeal.tagline}</Text>
                      <Text style={styles.spNums}>
                        Haftalık: +{formatMoney(currentDeal.weeklyBonus)} · Şampiyonluk: +{formatMoney(currentDeal.titleBonus)} ·
                        Avrupa: +{formatMoney(currentDeal.euroBonus)}
                      </Text>
                    </Card>
                  ) : (
                    <View style={{ gap: space.sm }}>
                      <Text style={styles.facDesc}>
                        📊 {tierLabel} · <Text style={{ color: mult >= 0.9 ? colors.accent : mult >= 0.7 ? colors.yellow : colors.red, fontWeight: '800' }}>{slotDeals.length} teklif (%{Math.round(mult * 100)} değer)</Text>
                      </Text>
                      {slotDeals.map((sp) => (
                        <Pressable
                          key={sp.id}
                          onPress={() => {
                            onSelectSponsor(sp);
                            Alert.alert('Sponsor İmzalandı', `${sp.name} ile ${slotMeta.label.toLowerCase()} sponsorluğu imzalandı!`);
                          }}
                        >
                          <Card style={{ gap: 4 }}>
                            <View style={styles.facRow}>
                              <Text style={styles.facName}>{sp.name}</Text>
                              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '800' }}>İMZALA ›</Text>
                            </View>
                            <Text style={styles.facDesc}>{sp.tagline}</Text>
                            <Text style={styles.spNums}>
                              Haftalık: +{formatMoney(sp.weeklyBonus)} · Lig Şamp: +{formatMoney(sp.titleBonus)} · Avrupa: +
                              {formatMoney(sp.euroBonus)}
                            </Text>
                          </Card>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              );
            })()}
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
  topTabs: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: 4,
  },
  topTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  topTabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  topTabTxt: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  budgetBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
  },
  budgetLbl: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  budgetVal: { color: colors.accent, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  facCard: { gap: space.sm },
  facRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  facName: { color: colors.text, fontSize: 15, fontWeight: '800' },
  facDesc: { color: colors.muted, fontSize: 12, marginTop: 2 },
  upBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accent,
    alignItems: 'center',
  },
  upDisabled: { backgroundColor: colors.bg, borderColor: colors.border },
  upPrice: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  upLbl: { color: colors.text, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  maxPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.accentDim,
  },
  maxTxt: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  bars: { flexDirection: 'row', gap: 5 },
  barSeg: { flex: 1, height: 4, borderRadius: 2 },
  trustTrack: { height: 7, backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' },
  warnBox: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.red,
    borderRadius: radius.sm,
    padding: space.sm,
  },
  warnTxt: { color: '#FF9F43', fontSize: 12, fontWeight: '700' },
  shiftBtn: {
    flex: 1,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.sm,
    paddingVertical: 9,
    alignItems: 'center',
  },
  shiftTxt: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  shiftSub: { color: colors.faint, fontSize: 10, marginTop: 2 },
  spActive: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  spNums: { color: colors.text, fontSize: 11, fontWeight: '700', marginTop: 4 },
}));
