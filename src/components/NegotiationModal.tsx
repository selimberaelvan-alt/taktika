import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { formatAnnualWage, formatMoney, playerValue, playerWage } from '../game/finance';
import { evaluateLoanOffer, NegotiationSession, submitOffer } from '../game/negotiation';
import { Player } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Button, Card } from './ui';

export function NegotiationModal({
  session,
  budget,
  remainingWageBudget = 99,
  mySquad = [],
  onChange,
  onAccept,
  onLoanIn,
  onClose,
}: {
  session: NegotiationSession | null;
  budget: number;
  remainingWageBudget?: number;
  mySquad?: Player[];
  onChange: (next: NegotiationSession) => void;
  onAccept: (
    playerId: string,
    cashPrice: number,
    contractYears: number,
    wage: number,
    swapPlayerId?: string,
    releaseClause?: number,
  ) => void;
  onLoanIn?: (
    playerId: string,
    loanFee: number,
    wagePct: number,
    buyOption?: number,
    mandatory?: boolean,
  ) => void;
  onClose: (collapsedPlayerId?: string) => void;
}) {
  const [dealTab, setDealTab] = useState<'buy' | 'loan'>('buy');
  const [offer, setOffer] = useState(0);
  const [swapId, setSwapId] = useState<string | null>(null);
  const [showSwapPicker, setShowSwapPicker] = useState(false);
  const [wageOffer, setWageOffer] = useState(0.01);
  const [contractYears, setContractYears] = useState(3);
  const [includeClause, setIncludeClause] = useState(false);
  const [loanWagePct, setLoanWagePct] = useState(60);
  const [loanFee, setLoanFee] = useState(0);
  const [loanOptMode, setLoanOptMode] = useState<'none' | 'optional' | 'mandatory'>('optional');
  const [loanOptPrice, setLoanOptPrice] = useState(0);
  const [loanFeedback, setLoanFeedback] = useState<string | null>(null);

  const idHash = session
    ? session.player.id.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 100, 7)
    : 0;
  const wantsClause = Boolean(
    session &&
      (session.buyer.leagueId === 'esp' ||
        (session.player.rating >= session.buyer.baseStrength + 1 && idHash < 42) ||
        (session.player.age <= 23 && (session.player.potential ?? session.player.rating) >= 84 && idHash < 48)),
  );
  const clauseAmount = session
    ? Math.max(
        1,
        Math.round(playerValue({ ...session.player, contractYears }) * 1.65 * 10) / 10,
      )
    : 0;
  const clauseWageMult = wantsClause ? (includeClause ? 1 : 1.14) : includeClause ? 0.94 : 1;
  const effectiveWageDemand = session
    ? Math.max(0.004, Math.round(session.playerWageDemand * clauseWageMult * 10000) / 10000)
    : 0.01;

  useEffect(() => {
    if (session) {
      const suggested = Math.round(((session.marketValue + session.currentAsk) / 2) * 100) / 100;
      setOffer(Math.max(0.05, Math.min(suggested, Math.max(0.05, Math.floor(budget * 100) / 100))));
      setSwapId(null);
      setShowSwapPicker(false);
      setContractYears(session.player.age >= 31 ? 2 : 3);
      setIncludeClause(wantsClause);
      setDealTab(session.player.forLoan && !session.player.forSale && onLoanIn ? 'loan' : 'buy');
      setLoanWagePct(session.player.forLoan ? 50 : 70);
      setLoanFee(Math.max(0, Math.round(session.marketValue * 0.06 * 10) / 10));
      setLoanOptMode('optional');
      setLoanOptPrice(Math.max(0.5, Math.round(session.marketValue * 1.15 * 10) / 10));
      setLoanFeedback(null);
    }
  }, [session?.player.id, wantsClause]);

  useEffect(() => {
    if (session) {
      setWageOffer(effectiveWageDemand);
    }
  }, [session?.player.id, effectiveWageDemand]);

  if (!session) return null;

  const { player, seller } = session;
  const swapPlayer = swapId ? mySquad.find((p) => p.id === swapId) ?? null : null;
  const swapCredit = swapPlayer ? Math.round(playerValue(swapPlayer) * 0.9 * 100) / 100 : 0;
  const swapWageFreed = swapPlayer ? playerWage(swapPlayer) : 0;
  const effectiveWageRoom = remainingWageBudget + swapWageFreed;
  const totalPackage = Math.round((offer + swapCredit) * 100) / 100;
  const step = Math.max(0.05, Math.round(session.marketValue * 0.05 * 100) / 100);
  const wageStep = Math.max(0.002, Math.round(session.playerWageDemand * 0.08 * 10000) / 10000);
  const adjust = (delta: number) => {
    setOffer((prev) => Math.max(0, Math.round((prev + delta) * 100) / 100));
  };
  const adjustWage = (delta: number) => {
    setWageOffer((prev) => Math.max(0.002, Math.round((prev + delta) * 10000) / 10000));
  };

  const canAffordOffer = offer <= budget + 0.001;
  const canAffordWage = wageOffer <= effectiveWageRoom + 0.0005;
  const relColor =
    session.reluctance === 'rival' || session.reluctance === 'giant'
      ? colors.red
      : session.reluctance === 'expiring'
        ? colors.accent
        : session.reluctance === 'leagueRival'
          ? '#FF9F43'
          : colors.yellow;

  const handleSend = () => {
    const next = submitOffer(session, totalPackage);
    onChange(next);
  };

  const loanWeeklyCost = Math.round(playerWage(player) * (loanWagePct / 100) * 10000) / 10000;
  const canAffordLoanFee = loanFee <= budget + 0.001;
  const canAffordLoanWage = loanWeeklyCost <= remainingWageBudget + 0.0005;

  const handleSendLoan = () => {
    if (!onLoanIn) return;
    if (!canAffordLoanFee) {
      Alert.alert('Bütçe Yetersiz', `Kiralama bedeli (${formatMoney(loanFee)}) bütçeni aşıyor.`);
      return;
    }
    if (!canAffordLoanWage) {
      Alert.alert(
        'Maaş Bütçesi Yetersiz',
        `Bu maaş payı için yıllık ${formatAnnualWage(loanWeeklyCost)} boşluk gerekiyor.`,
      );
      return;
    }
    const buyOption = loanOptMode === 'none' ? undefined : loanOptPrice;
    const mandatory = loanOptMode === 'mandatory';
    const res = evaluateLoanOffer(player, seller, session.buyer, {
      wagePct: loanWagePct,
      loanFee,
      buyOption,
      mandatory,
    });
    if (res.accepted) {
      onLoanIn(player.id, loanFee, loanWagePct, buyOption, mandatory);
      Alert.alert('Kiralama Tamamlandı', res.reason);
      onClose();
    } else {
      setLoanFeedback(res.reason);
    }
  };

  const handleSignPlayer = () => {
    if (!canAffordWage) {
      Alert.alert('Maaş Bütçesi Yetersiz', `Kalan yıllık maaş bütçen: ${formatAnnualWage(effectiveWageRoom)}.`);
      return;
    }
    if (wageOffer < effectiveWageDemand * 0.92) {
      Alert.alert(
        'Oyuncu Maaşı Reddetti',
        `${player.name} bu maaşla gelmek istemiyor! Beklentisi yıllık yaklaşık ${formatAnnualWage(effectiveWageDemand)}.`,
      );
      return;
    }
    onAccept(
      player.id,
      swapPlayer ? offer : session.finalPrice!,
      contractYears,
      wageOffer,
      swapPlayer?.id,
      includeClause ? clauseAmount : undefined,
    );
  };

  return (
    <Modal
      visible={!!session}
      animationType="slide"
      onRequestClose={() => onClose(session.status === 'collapsed' ? player.id : undefined)}
    >
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>TRANSFER PAZARLIĞI</Text>
              <Text style={styles.title}>{player.name}</Text>
            </View>
            <Pressable
              onPress={() => onClose(session.status === 'collapsed' ? player.id : undefined)}
              style={styles.closeBtn}
            >
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 30 }}>
            {/* Oyuncu & Kulüp Özeti */}
            <Card style={{ gap: space.md }}>
              <View style={styles.playerTop}>
                <TeamBadge team={seller} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.clubName}>{seller.name}</Text>
                  <Text style={styles.meta}>
                    {player.pos} · Güç {player.rating} · {player.age} yaş · Maaş {formatAnnualWage(playerWage(player))}
                  </Text>
                </View>
                {session.reluctanceLabel && (
                  <View style={[styles.relBadge, { borderColor: relColor }]}>
                    <Text style={[styles.relTxt, { color: relColor }]}>{session.reluctanceLabel}</Text>
                  </View>
                )}
              </View>

              <View style={styles.priceGrid}>
                <View style={styles.priceBox}>
                  <Text style={styles.priceLbl}>PİYASA DEĞERİ</Text>
                  <Text style={styles.priceVal}>{formatMoney(session.marketValue)}</Text>
                </View>
                <View style={styles.priceBox}>
                  <Text style={styles.priceLbl}>KULÜP TALEBİ</Text>
                  <Text style={[styles.priceVal, { color: relColor }]}>{formatMoney(session.currentAsk)}</Text>
                </View>
                <View style={styles.priceBox}>
                  <Text style={styles.priceLbl}>BÜTÇEN</Text>
                  <Text style={[styles.priceVal, { color: colors.accent }]}>{formatMoney(budget)}</Text>
                </View>
              </View>

              {/* Kulüp Sabrı */}
              <View style={styles.patienceRow}>
                <Text style={styles.patienceLbl}>KULÜP SABRI</Text>
                <View style={styles.dots}>
                  {Array.from({ length: session.maxPatience }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.dot,
                        {
                          backgroundColor:
                            i < session.patience
                              ? session.patience === 1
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

            {/* Pazarlık Tipi Seçici: Satın Alma vs Kiralama */}
            {session.status === 'active' && onLoanIn && (
              <View style={styles.dealTabs}>
                <Pressable
                  onPress={() => setDealTab('buy')}
                  style={[styles.dealTabBtn, dealTab === 'buy' && styles.dealTabActive]}
                >
                  <Text style={[styles.dealTabTxt, dealTab === 'buy' && { color: colors.onAccent }]}>
                    💰 Satın Alma
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setDealTab('loan')}
                  style={[styles.dealTabBtn, dealTab === 'loan' && styles.dealTabActive]}
                >
                  <Text style={[styles.dealTabTxt, dealTab === 'loan' && { color: colors.onAccent }]}>
                    🤝 Kiralama (1 Sezon)
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Görüşme Kaydı */}
            {(dealTab === 'buy' || session.status !== 'active') && (
              <View style={{ gap: 8 }}>
                {session.logs.map((l, i) => (
                  <View
                    key={i}
                    style={[
                      styles.bubble,
                      l.from === 'user' ? styles.bubbleUser : styles.bubbleClub,
                    ]}
                  >
                    <Text style={styles.bubbleWho}>
                      {l.from === 'user' ? 'Sen' : seller.short}
                    </Text>
                    <Text style={styles.bubbleTxt}>{l.text}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Teklif Ayarlayıcı — SATIN ALMA */}
            {session.status === 'active' && dealTab === 'buy' && (
              <Card style={{ gap: space.md }}>
                <Text style={styles.offerLbl}>BONSERVİS TEKLİFİN</Text>

                <View style={styles.stepper}>
                  <Pressable onPress={() => adjust(-step * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>--</Text>
                  </Pressable>
                  <Pressable onPress={() => adjust(-step)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>-</Text>
                  </Pressable>
                  <Text style={[styles.offerVal, !canAffordOffer && { color: colors.red }]}>
                    {formatMoney(offer)}
                  </Text>
                  <Pressable onPress={() => adjust(step)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => adjust(step * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>++</Text>
                  </Pressable>
                </View>

                <View style={styles.presets}>
                  <Pressable onPress={() => setOffer(Math.max(0, Math.round((session.marketValue - swapCredit) * 100) / 100))} style={styles.preset}>
                    <Text style={styles.presetTxt}>Piyasa ({formatMoney(session.marketValue)})</Text>
                  </Pressable>
                  <Pressable onPress={() => setOffer(Math.max(0, Math.round((session.currentAsk - swapCredit) * 100) / 100))} style={styles.preset}>
                    <Text style={styles.presetTxt}>Talep ({formatMoney(session.currentAsk)})</Text>
                  </Pressable>
                </View>

                {/* Takas (Oyuncu + Para) */}
                {mySquad.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Pressable onPress={() => setShowSwapPicker((v) => !v)} style={styles.preset}>
                      <Text style={{ color: swapPlayer ? colors.accent : colors.text, fontSize: 12, fontWeight: '700' }}>
                        {swapPlayer
                          ? `⇄ Takas: ${swapPlayer.name} (+${formatMoney(swapCredit)}) · Değiştir`
                          : '⇄ Takas Oyuncusu Ekle (Para + Oyuncu)'}
                      </Text>
                    </Pressable>
                    {showSwapPicker && (
                      <View style={{ maxHeight: 150 }}>
                        <ScrollView nestedScrollEnabled contentContainerStyle={{ gap: 5 }}>
                          {swapPlayer && (
                            <Pressable
                              onPress={() => {
                                setSwapId(null);
                                setShowSwapPicker(false);
                              }}
                              style={styles.preset}
                            >
                              <Text style={{ color: colors.red, fontSize: 11, fontWeight: '700' }}>Takas Oyuncusunu Kaldır</Text>
                            </Pressable>
                          )}
                          {mySquad
                            .filter((p) => p.pos !== 'KL' && p.injured === 0)
                            .sort((a, b) => playerValue(b) - playerValue(a))
                            .map((p) => (
                              <Pressable
                                key={p.id}
                                onPress={() => {
                                  setSwapId(p.id);
                                  setShowSwapPicker(false);
                                }}
                                style={[styles.preset, swapId === p.id && { borderColor: colors.accent }]}
                              >
                                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>
                                  {p.pos} · {p.name} ({p.rating}) → +{formatMoney(Math.round(playerValue(p) * 0.9 * 100) / 100)}
                                </Text>
                              </Pressable>
                            ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>
                )}

                {!canAffordOffer && (
                  <Text style={styles.warn}>Nakit teklif mevcut bütçeni ({formatMoney(budget)}) aşıyor.</Text>
                )}

                <Button
                  title={
                    swapPlayer
                      ? `Teklif Gönder (${formatMoney(offer)} + ${swapPlayer.name.split(' ')[1] ?? swapPlayer.name})`
                      : `Teklif Gönder (${formatMoney(offer)})`
                  }
                  disabled={!canAffordOffer}
                  onPress={handleSend}
                />
              </Card>
            )}

            {/* Teklif Ayarlayıcı — KİRALAMA */}
            {session.status === 'active' && dealTab === 'loan' && onLoanIn && (
              <Card style={{ gap: space.md, borderColor: colors.blue }}>
                <Text style={[styles.offerLbl, { color: colors.blue }]}>KİRALAMA ŞARTLARI (1 SEZON)</Text>

                {loanFeedback && (
                  <View style={[styles.bubble, styles.bubbleClub, { borderColor: colors.red }]}>
                    <Text style={styles.bubbleWho}>{seller.short}</Text>
                    <Text style={styles.bubbleTxt}>{loanFeedback}</Text>
                  </View>
                )}

                <View style={{ gap: 6 }}>
                  <Text style={styles.meta}>
                    Maaş Payı (Senin Ödeyeceğin):{' '}
                    <Text style={{ color: canAffordLoanWage ? colors.text : colors.red, fontWeight: '800' }}>
                      %{loanWagePct} ({formatAnnualWage(loanWeeklyCost)})
                    </Text>
                  </Text>
                  <View style={styles.presets}>
                    {[20, 40, 60, 80, 100].map((pct) => (
                      <Pressable
                        key={pct}
                        onPress={() => setLoanWagePct(pct)}
                        style={[
                          styles.preset,
                          loanWagePct === pct && { backgroundColor: colors.accent, borderColor: colors.accent },
                        ]}
                      >
                        <Text style={[styles.presetTxt, loanWagePct === pct && { color: colors.onAccent }]}>%{pct}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={styles.meta}>
                    Kiralama Bedeli:{' '}
                    <Text style={{ color: colors.text, fontWeight: '800' }}>{formatMoney(loanFee)}</Text>
                  </Text>
                  <View style={styles.stepper}>
                    <Pressable
                      onPress={() => setLoanFee((v) => Math.max(0, Math.round((v - 0.5) * 10) / 10))}
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepTxt}>-0.5</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setLoanFee((v) => Math.max(0, Math.round((v - 0.1) * 10) / 10))}
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepTxt}>-0.1</Text>
                    </Pressable>
                    <Text style={[styles.offerVal, !canAffordLoanFee && { color: colors.red }]}>
                      {formatMoney(loanFee)}
                    </Text>
                    <Pressable
                      onPress={() => setLoanFee((v) => Math.round((v + 0.1) * 10) / 10)}
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepTxt}>+0.1</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setLoanFee((v) => Math.round((v + 0.5) * 10) / 10)}
                      style={styles.stepBtn}
                    >
                      <Text style={styles.stepTxt}>+0.5</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={styles.meta}>Satın Alma Opsiyonu:</Text>
                  <View style={styles.presets}>
                    {(
                      [
                        ['none', '🚫 Yok'],
                        ['optional', '📋 İsteğe Bağlı'],
                        ['mandatory', '🔒 Zorunlu'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <Pressable
                        key={k}
                        onPress={() => setLoanOptMode(k)}
                        style={[
                          styles.preset,
                          loanOptMode === k && { backgroundColor: colors.accent, borderColor: colors.accent },
                        ]}
                      >
                        <Text style={[styles.presetTxt, loanOptMode === k && { color: colors.onAccent }]}>{lbl}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {loanOptMode !== 'none' && (
                    <View style={styles.stepper}>
                      <Pressable
                        onPress={() => setLoanOptPrice((v) => Math.max(0.2, Math.round((v - step * 2) * 10) / 10))}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepTxt}>--</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setLoanOptPrice((v) => Math.max(0.2, Math.round((v - step) * 10) / 10))}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepTxt}>-</Text>
                      </Pressable>
                      <Text style={styles.offerVal}>{formatMoney(loanOptPrice)}</Text>
                      <Pressable
                        onPress={() => setLoanOptPrice((v) => Math.round((v + step) * 10) / 10)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepTxt}>+</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setLoanOptPrice((v) => Math.round((v + step * 2) * 10) / 10)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepTxt}>++</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                <Button
                  title={`Kiralama Teklifi Gönder (Maaş %${loanWagePct}${loanFee > 0 ? ` · ${formatMoney(loanFee)}` : ''})`}
                  disabled={!canAffordLoanFee || !canAffordLoanWage}
                  onPress={handleSendLoan}
                />
              </Card>
            )}

            {session.status === 'accepted' && session.finalPrice !== undefined && (
              <Card style={{ gap: space.md, borderColor: colors.accentDim }}>
                <Text style={styles.kicker}>2. AŞAMA · OYUNCU MAAŞ PAZARLIĞI</Text>
                <Text style={styles.meta}>
                  Kulüp bonservisi kabul etti! Şimdi {player.name} ile yıllık maaşta anlaş. Beklentisi: ~
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{formatAnnualWage(effectiveWageDemand)}</Text>.
                  {'\n'}Kalan yıllık maaş bütçen:{' '}
                  <Text style={{ color: canAffordWage ? colors.accent : colors.red, fontWeight: '700' }}>
                    {formatAnnualWage(Math.max(0, effectiveWageRoom))}
                  </Text>
                </Text>

                <View style={styles.presets}>
                  {[2, 3, 4, 5].map((y) => (
                    <Pressable
                      key={y}
                      onPress={() => setContractYears(y)}
                      style={[styles.preset, contractYears === y && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                    >
                      <Text style={[styles.presetTxt, contractYears === y && { color: colors.onAccent }]}>{y} Yıl</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.presets}>
                  <Pressable
                    onPress={() => setIncludeClause(false)}
                    style={[styles.preset, !includeClause && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                  >
                    <Text style={[styles.presetTxt, !includeClause && { color: colors.onAccent }]}>
                      {wantsClause ? '🚫 Serbest Kalma Yok (+%14)' : '🚫 Serbest Kalma Yok'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setIncludeClause(true)}
                    style={[styles.preset, includeClause && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                  >
                    <Text style={[styles.presetTxt, includeClause && { color: colors.onAccent }]}>
                      📜 {formatMoney(clauseAmount)}{!wantsClause ? ' (-%6)' : ''}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.stepper}>
                  <Pressable onPress={() => adjustWage(-wageStep * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>--</Text>
                  </Pressable>
                  <Pressable onPress={() => adjustWage(-wageStep)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>-</Text>
                  </Pressable>
                  <Text style={[styles.offerVal, !canAffordWage && { color: colors.red }]}>
                    {formatAnnualWage(wageOffer)}
                  </Text>
                  <Pressable onPress={() => adjustWage(wageStep)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>+</Text>
                  </Pressable>
                  <Pressable onPress={() => adjustWage(wageStep * 2)} style={styles.stepBtn}>
                    <Text style={styles.stepTxt}>++</Text>
                  </Pressable>
                </View>

                {!canAffordWage && (
                  <Text style={styles.warn}>Maaş bütçen yetersiz! Önce oyuncu sat veya maaş bütçeni artır.</Text>
                )}

                <Button
                  title={
                    swapPlayer
                      ? `İmzala (${formatMoney(offer)} + ${swapPlayer.name.split(' ')[1] ?? swapPlayer.name} · ${formatAnnualWage(wageOffer)})`
                      : `İmzala (${formatMoney(session.finalPrice)} · ${formatAnnualWage(wageOffer)})`
                  }
                  disabled={!canAffordWage}
                  onPress={handleSignPlayer}
                />
              </Card>
            )}

            {session.status === 'collapsed' && (
              <Button
                title="Görüşme Çöktü — Kapat"
                variant="ghost"
                onPress={() => onClose(player.id)}
              />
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
  dealTabs: { flexDirection: 'row', gap: 8 },
  dealTabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  dealTabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  dealTabTxt: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
  playerTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  clubName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  relBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  relTxt: { fontSize: 10, fontWeight: '800' },
  priceGrid: { flexDirection: 'row', gap: space.sm },
  priceBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.sm,
    alignItems: 'center',
  },
  priceLbl: { color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  priceVal: { color: colors.text, fontSize: 14, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  patienceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  patienceLbl: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 6, borderRadius: 3 },
  bubble: {
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    maxWidth: '92%',
  },
  bubbleClub: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.accentBg,
    borderColor: colors.accentDim,
  },
  bubbleWho: { color: colors.faint, fontSize: 10, fontWeight: '800', marginBottom: 3 },
  bubbleTxt: { color: colors.text, fontSize: 13, lineHeight: 18 },
  offerLbl: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  stepBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTxt: { color: colors.text, fontSize: 16, fontWeight: '800' },
  offerVal: {
    color: colors.accent,
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flex: 1,
    textAlign: 'center',
  },
  presets: { flexDirection: 'row', gap: space.sm },
  preset: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  presetTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  warn: { color: colors.red, fontSize: 12, textAlign: 'center' },
}));
