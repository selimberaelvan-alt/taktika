import React, { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ClipboardIcon, PauseIcon, PlayIcon, TacticsIcon } from '../components/NavIcons';
import { ScoreHeader } from '../components/MatchDetail';
import { MiniPitchRadar } from '../components/MiniPitchRadar';
import { PenaltyShootoutModal, ShootoutKicker } from '../components/PenaltyShootoutModal';
import { Button, CardIcon } from '../components/ui';
import { createEngine2D, Engine2D, startSecondHalfKickoff, stepEngine2D } from '../game/engine2d';
import { hapticGoal } from '../game/haptics';
import { resolveMatchKits, visibleBarColor } from '../game/kits';
import {
  applySub,
  currentTick,
  effectiveRating,
  finishLive,
  formatMinute,
  isExtraTimeHalfTime,
  isFinished,
  isHalfTime,
  isTieLevel,
  LiveMatch,
  liveMatchRating,
  liveStamina,
  needsExtraTime,
  runToEnd,
  sideOf,
  startExtraTime,
  stepLiveAuxOnly,
} from '../game/simulate';
import { FORMATIONS } from '../game/lineup';
import { getHalftimeTalkOptions } from '../game/pressAndTalk';
import { getTactic, presetSettingsForTactic, TACTICS } from '../game/tactics';
import { Formation, Match, MatchShout, Tactic, TacticSettings, Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

const SPEED_MS = { normal: 185, fast: 75 };

const SHOUTS: { id: MatchShout; label: string }[] = [
  { id: 'attackAll', label: 'Hücum' },
  { id: 'wasteTime', label: 'Zaman Geçir' },
  { id: 'playHard', label: 'Sert Oyna' },
  { id: 'encourage', label: 'Motive Et' },
];

/**
 * Canlı maç ekranı:
 * - Duraklat / Devam / Hız (1x - 2x) / Atla
 * - Devre arası duraklaması ve maç içi oyuncu değişikliği (en fazla 5)
 * - Sakatlık anında otomatik duraklama ve zorunlu değişiklik ekranı
 */
export function MatchSimScreen({
  live,
  home,
  away,
  defaultSpeed = 'normal',
  onFinish,
}: {
  live: LiveMatch;
  home: Team;
  away: Team;
  defaultSpeed?: 'normal' | 'fast';
  onFinish: (result: Match) => void;
}) {
  const [, setVersion] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<'normal' | 'fast'>(defaultSpeed);
  const [subOpen, setSubOpen] = useState(false);
  const [tacticOpen, setTacticOpen] = useState(false);
  const [oppOpen, setOppOpen] = useState(false);
  const [shootoutOpen, setShootoutOpen] = useState(false);
  const [outId, setOutId] = useState<string | null>(null);
  const [pendingSubs, setPendingSubs] = useState<{ outId: string; inId: string }[]>([]);
  const [htPaused, setHtPaused] = useState(false);
  const [etHtPaused, setEtHtPaused] = useState(false);
  const [htTalkNote, setHtTalkNote] = useState<string | null>(null);

  const engRef = useRef<Engine2D>(createEngine2D(live, home));
  const minAccRef = useRef(0);
  const secondHalfRef = useRef(false);
  const etSecondHalfRef = useRef(false);
  const { homeKit, awayKit } = resolveMatchKits(home, away);

  const rerender = () => setVersion((v) => v + 1);
  const done = isFinished(live);
  const tick = currentTick(live);
  const isFriendly = live.match.cupId === 'friendly';
  const isBreakNow = isHalfTime(live) || isExtraTimeHalfTime(live);
  // 2. yarıda ve 2. uzatmada takımlar saha değiştirir (IFAB Law 7)
  const isFlippedSides =
    (secondHalfRef.current || tick.minute >= 46) &&
    !(live.extraTimeStarted && tick.minute >= 91 && tick.minute <= 105 && !etSecondHalfRef.current);
  const userSide = live.userTeamId ? sideOf(live, live.userTeamId) : null;
  const oppSide = userSide ? (userSide.teamId === live.home.teamId ? live.away : live.home) : null;
  const oppTeam = oppSide ? (oppSide.teamId === home.id ? home : away) : null;

  // Sakatlık olduysa otomatik duraklat ve değişiklik ekranını aç
  useEffect(() => {
    if (live.pendingInjury && !subOpen) {
      setPaused(true);
      setOutId(live.pendingInjury);
      setSubOpen(true);
    }
  }, [live.pendingInjury, subOpen]);

  // Gerçek zamanlı 30fps FM 2D fizik + yapay zeka + maç saati döngüsü
  useEffect(() => {
    if (paused || subOpen || tacticOpen || oppOpen || done || live.pendingInjury) return;
    // Devre arasından 2. yarıya geçerken takımlar saha değiştirir ve deplasman santrayla başlar
    if (isHalfTime(live) && !secondHalfRef.current) {
      secondHalfRef.current = true;
      startSecondHalfKickoff(engRef.current, live, away);
      rerender();
    }
    // Uzatma devre arasından 2. uzatmaya (106') geçerken tekrar saha değişimi + santra
    if (isExtraTimeHalfTime(live) && !etSecondHalfRef.current) {
      etSecondHalfRef.current = true;
      startSecondHalfKickoff(engRef.current, live, away);
      rerender();
    }
    const DT = 0.033;
    const id = setInterval(() => {
      const eng = engRef.current;
      const inHighlight = eng.inDangerZone || eng.mode !== 'live';
      // Tehlike yoksa ve 2x hız seçiliyse 2 fizik alt adımıyla hızlı akar; tehlikede otomatik 1x!
      const subSteps = speed === 'fast' && !inHighlight ? 2 : 1;
      for (let s = 0; s < subSteps; s++) {
        stepEngine2D(eng, live, home, away, DT, () => hapticGoal());
      }

      // Özel fazda (gol kutlaması / VAR / penaltı) maç saati akmaz
      if (eng.mode === 'live') {
        const secPerMin = inHighlight ? 0.85 : speed === 'fast' ? 0.22 : 0.44;
        minAccRef.current += DT;
        if (minAccRef.current >= secPerMin) {
          minAccRef.current -= secPerMin;
          stepLiveAuxOnly(live);
          if (isHalfTime(live) && !htPaused) {
            setHtPaused(true);
            setPaused(true);
          } else if (isExtraTimeHalfTime(live) && !etHtPaused) {
            setEtHtPaused(true);
            setPaused(true);
          }
        }
      }
      rerender();
    }, 33);
    return () => clearInterval(id);
  }, [paused, subOpen, tacticOpen, oppOpen, done, speed, live, home, away, htPaused, etHtPaused]);

  const canGoExtraTime = done && needsExtraTime(live);
  const needsShootout =
    done &&
    Boolean(live.extraTimeStarted) &&
    Boolean(live.match.cupId) &&
    !isFriendly &&
    !live.match.roundName?.startsWith('Lig Aşaması') &&
    live.match.leg !== 1 &&
    isTieLevel(live);

  const handleStartExtraTime = () => {
    startExtraTime(live);
    startSecondHalfKickoff(engRef.current, live, home);
    setPaused(false);
    rerender();
  };

  const kickersFor = (side: LiveMatch['home']): ShootoutKicker[] => {
    const list = side.onPitch
      .map((id) => live.players[id])
      .filter(Boolean)
      .sort((a, b) => {
        if (a.id === side.penaltyTakerId) return -1;
        if (b.id === side.penaltyTakerId) return 1;
        if ((a.pos === 'KL') !== (b.pos === 'KL')) return a.pos === 'KL' ? 1 : -1;
        return b.rating - a.rating;
      });
    return list.map((p) => ({ name: p.name, rating: p.rating }));
  };

  const gkRatingFor = (side: LiveMatch['home']) =>
    side.onPitch.map((id) => live.players[id]).find((p) => p?.pos === 'KL')?.rating ?? 72;

  const handleSkip = () => {
    runToEnd(live);
    if (needsExtraTime(live)) {
      startExtraTime(live);
      runToEnd(live);
    }
    rerender();
    if (
      live.extraTimeStarted &&
      live.match.cupId &&
      !isFriendly &&
      !live.match.roundName?.startsWith('Lig Aşaması') &&
      live.match.leg !== 1 &&
      isTieLevel(live)
    ) {
      setShootoutOpen(true);
      return;
    }
    onFinish(finishLive(live));
  };

  const handleOpenSub = () => {
    if (userSide && !isFriendly && !isBreakNow && !live.pendingInjury && userSide.subStoppagesLeft <= 0) {
      Alert.alert(
        'Duraklama Hakkı Doldu',
        'IFAB kuralı gereği değişiklikler normal sürede en fazla 3 duraklamada (uzatmada +1) yapılabilir; devre araları hariçtir.',
      );
      return;
    }
    setPaused(true);
    setPendingSubs([]);
    setOutId(live.pendingInjury);
    setSubOpen(true);
  };

  const handleCloseSub = () => {
    if (live.pendingInjury) {
      live.pendingInjury = null;
    }
    setPendingSubs([]);
    setOutId(null);
    setSubOpen(false);
    if (!isBreakNow) setPaused(false);
    rerender();
  };

  const handleQueueSub = (inId: string) => {
    if (!outId || !userSide) return;
    // Maç içi yabancı kuralı kontrolü (lig maçlarında)
    if (!live.match.cupId && live.maxForeignXI < 11) {
      const isF = (id: string) => Boolean(live.players[id]?.nationality && live.players[id].nationality !== live.leagueId);
      const projectedPitch = [
        ...userSide.onPitch.filter((id) => !pendingSubs.some((s) => s.outId === id) && id !== outId),
        ...pendingSubs.map((s) => s.inId),
        inId,
      ];
      const nextForeigns = projectedPitch.filter(isF).length;
      if (nextForeigns > live.maxForeignXI) {
        Alert.alert(
          'Yabancı Sınırı',
          `Sahada aynı anda en fazla ${live.maxForeignXI} yabancı oyuncu bulunabilir (bu değişiklikle ${nextForeigns} oluyor). Yerli oyuncu sok veya yabancı çıkar.`,
        );
        return;
      }
    }
    setPendingSubs((prev) => [...prev, { outId, inId }]);
    setOutId(null);
  };

  const handleConfirmAllSubs = () => {
    if (live.userTeamId && pendingSubs.length > 0) {
      for (const s of pendingSubs) {
        applySub(live, live.userTeamId, s.outId, s.inId);
      }
      // Devre arası, uzatma arası ve hazırlık maçında duraklama hakkı düşmez (IFAB Law 3)
      if (!isFriendly && !isBreakNow && userSide) {
        userSide.subStoppagesLeft = Math.max(0, userSide.subStoppagesLeft - 1);
      }
    }
    if (live.pendingInjury) live.pendingInjury = null;
    setPendingSubs([]);
    setOutId(null);
    setSubOpen(false);
    if (!isBreakNow) setPaused(false);
    rerender();
  };

  const aggText =
    live.leg1HomeGoals !== undefined && live.leg1AwayGoals !== undefined
      ? `  ·  Toplam: ${live.leg1HomeGoals + live.homeGoals}-${live.leg1AwayGoals + live.awayGoals}`
      : '';
  const label =
    (done
      ? canGoExtraTime
        ? "90' SONU · UZATMA"
        : live.extraTimeStarted
          ? "120' MAÇ SONU"
          : 'MAÇ SONU'
      : isHalfTime(live)
        ? 'DEVRE ARASI'
        : isExtraTimeHalfTime(live)
          ? 'UZATMA DEVRE ARASI'
          : tick.minute === 0
            ? 'BAŞLIYOR'
            : `${formatMinute(tick)}  ·  ${
                tick.minute <= 45
                  ? 'İLK YARI'
                  : tick.minute <= 90
                    ? 'İKİNCİ YARI'
                    : tick.minute <= 105
                      ? '1. UZATMA'
                      : '2. UZATMA'
              }`) + aggText;

  const feed = [...live.events].reverse();
  const progress = Math.min(1, live.idx / Math.max(1, live.timeline.length));

  // Maç İçi Asistan İpucu (65. dk sonrası çok yorulan veya sarı kartlı + yorgun oyuncu uyarısı)
  const assistantHint = (() => {
    if (done || isHalfTime(live) || !userSide || userSide.subsLeft <= 0 || tick.minute < 65) return null;
    let worstId: string | null = null;
    let worstReason = '';
    let worstStam = 100;
    for (const id of userSide.onPitch) {
      const p = live.players[id];
      if (!p || p.pos === 'KL') continue;
      const stam = liveStamina(live, userSide, id);
      const hasY = userSide.yellowed.includes(id);
      if (stam < 48 && stam < worstStam) {
        worstStam = stam;
        worstId = id;
        worstReason = `${p.name} çok yoruldu (%${stam})`;
      } else if (hasY && stam < 62 && !worstId) {
        worstId = id;
        worstReason = `${p.name} sarı kartlı & yorgun (%${stam})`;
      }
    }
    return worstId ? { playerId: worstId, text: worstReason } : null;
  })();

  return (
    <View style={{ flex: 1, padding: space.lg }}>
      <ScoreHeader
        match={{ homeGoals: live.homeGoals, awayGoals: live.awayGoals }}
        home={home}
        away={away}
        homeKit={homeKit}
        awayKit={awayKit}
        label={label}
      />

      <View style={styles.progress}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>

      {/* Canlı Maç İstatistik Paneli (Sol: Ev Sahibi · Sağ: Deplasman) */}
      {(() => {
        const homePoss = Math.round((live.homePossTicks / Math.max(1, live.homePossTicks + live.awayPossTicks)) * 100);
        const awayPoss = 100 - homePoss;
        return (
          <View style={styles.liveStatsCard}>
            <View style={styles.possRow}>
              <View style={styles.possTeam}>
                <View style={[styles.teamDot, { backgroundColor: homeKit.main, borderColor: homeKit.trim }]} />
                <Text style={styles.possShort}>{home.short}</Text>
                <Text style={[styles.possPct, homePoss >= awayPoss && { color: colors.text }]}>%{homePoss}</Text>
              </View>
              <Text style={styles.possMid}>TOPLA OYNAMA</Text>
              <View style={styles.possTeam}>
                <Text style={[styles.possPct, awayPoss > homePoss && { color: colors.text }]}>%{awayPoss}</Text>
                <Text style={styles.possShort}>{away.short}</Text>
                <View style={[styles.teamDot, { backgroundColor: awayKit.main, borderColor: awayKit.trim }]} />
              </View>
            </View>
            <View style={styles.possTrack}>
              <View style={{ flex: Math.max(8, homePoss), backgroundColor: visibleBarColor(homeKit.main, homeKit.trim) }} />
              <View style={{ width: 2, backgroundColor: colors.bg }} />
              <View style={{ flex: Math.max(8, awayPoss), backgroundColor: visibleBarColor(awayKit.main, awayKit.trim) }} />
            </View>
            <View style={styles.metricsRow}>
              <View style={styles.metricCell}>
                <Text style={[styles.metricNum, live.homeShots >= live.awayShots && { color: colors.text }]}>
                  {live.homeShots}
                  <Text style={styles.metricSub}>({live.homeShotsOnTarget})</Text>
                </Text>
                <Text style={styles.metricLbl}>ŞUT</Text>
                <Text style={[styles.metricNum, live.awayShots > live.homeShots && { color: colors.text }]}>
                  {live.awayShots}
                  <Text style={styles.metricSub}>({live.awayShotsOnTarget})</Text>
                </Text>
              </View>
              <View style={styles.metricDiv} />
              <View style={styles.metricCell}>
                <Text style={[styles.metricNum, live.homeXg >= live.awayXg && { color: colors.text }]}>
                  {live.homeXg.toFixed(2)}
                </Text>
                <Text style={styles.metricLbl}>xG</Text>
                <Text style={[styles.metricNum, live.awayXg > live.homeXg && { color: colors.text }]}>
                  {live.awayXg.toFixed(2)}
                </Text>
              </View>
              <View style={styles.metricDiv} />
              <View style={styles.metricCell}>
                <Text style={[styles.metricNum, live.homeCorners >= live.awayCorners && { color: colors.text }]}>
                  {live.homeCorners}
                </Text>
                <Text style={styles.metricLbl}>KORNER</Text>
                <Text style={[styles.metricNum, live.awayCorners > live.homeCorners && { color: colors.text }]}>
                  {live.awayCorners}
                </Text>
              </View>
            </View>
          </View>
        );
      })()}

      <MiniPitchRadar
        engine={engRef.current}
        home={home}
        away={away}
        homeKit={homeKit}
        awayKit={awayKit}
        homeCount={live.home.onPitch.length}
        awayCount={live.away.onPitch.length}
        homeFormation={live.home.formation}
        awayFormation={live.away.formation}
        paused={paused || subOpen || tacticOpen || oppOpen}
        halfTime={isBreakNow && paused}
        flipped={isFlippedSides}
        done={done}
      />

      {/* Maç İçi Asistan İpucu */}
      {assistantHint && (
        <Pressable
          onPress={() => {
            setPaused(true);
            setPendingSubs([]);
            setOutId(assistantHint.playerId);
            setSubOpen(true);
          }}
          style={styles.assistPill}
        >
          <Text style={styles.assistTxt} numberOfLines={1}>
            Asistan: {assistantHint.text} — Değiştir ›
          </Text>
        </Pressable>
      )}

      {/* Devre Arası Soyunma Odası Konuşması */}
      {!done && isHalfTime(live) && paused && userSide && (
        <View style={styles.htBox}>
          <Text style={styles.htKicker}>DEVRE ARASI KONUŞMASI</Text>
          {htTalkNote ? (
            <Text style={styles.htReaction}>{htTalkNote}</Text>
          ) : (
            <View style={{ gap: 5 }}>
              {getHalftimeTalkOptions(
                userSide.teamId === home.id ? live.homeGoals : live.awayGoals,
                userSide.teamId === home.id ? live.awayGoals : live.homeGoals,
              ).map((opt) => (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    userSide.teamTalk = opt.tone;
                    setHtTalkNote(opt.reaction);
                    rerender();
                  }}
                  style={styles.htBtn}
                >
                  <Text style={styles.htBtnTxt}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Anlık Kenar Talimatları (FM Shout) */}
      {!done && userSide && (
        <View style={styles.shoutsRow}>
          {SHOUTS.map((sh) => {
            const active = userSide.shout === sh.id;
            return (
              <Pressable
                key={sh.id}
                onPress={() => {
                  userSide.shout = active ? 'none' : sh.id;
                  rerender();
                }}
                style={[styles.shoutChip, active && styles.shoutActive]}
              >
                <Text style={[styles.shoutTxt, active && { color: colors.onAccent }]} numberOfLines={1}>
                  {sh.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Hız, duraklat, taktik ve değişiklik kontrolleri */}
      {!done && (
        <View style={styles.controls}>
          <Pressable
            onPress={() => setPaused((p) => !p)}
            style={[styles.ctrlBtn, { flexDirection: 'row', justifyContent: 'center', gap: 5 }, paused && { borderColor: colors.accent }]}
          >
            {paused ? <PlayIcon size={11} color={colors.accent} /> : <PauseIcon size={11} color={colors.text} />}
            <Text style={[styles.ctrlTxt, paused && { color: colors.accent }]}>
              {paused
                ? isHalfTime(live)
                  ? '2. Yarı'
                  : isExtraTimeHalfTime(live)
                    ? '2. Uzt'
                    : 'Devam'
                : 'Dur'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSpeed((s) => (s === 'normal' ? 'fast' : 'normal'))}
            style={styles.ctrlBtn}
          >
            <Text style={styles.ctrlTxt}>{speed === 'normal' ? '1x' : '2x'}</Text>
          </Pressable>
          {userSide && (
            <Pressable
              onPress={() => {
                setPaused(true);
                setTacticOpen(true);
              }}
              style={[styles.ctrlBtn, { flexDirection: 'row', justifyContent: 'center', gap: 4 }]}
            >
              <TacticsIcon size={13} color={colors.text} />
              <Text style={styles.ctrlTxt} numberOfLines={1}>
                {getTactic(userSide.tactic).name.split(' ')[0]}
              </Text>
            </Pressable>
          )}
          {oppSide && (
            <Pressable
              onPress={() => {
                setPaused(true);
                setOppOpen(true);
              }}
              style={[styles.ctrlBtn, { flexDirection: 'row', justifyContent: 'center', gap: 4 }]}
            >
              <ClipboardIcon size={13} color={colors.text} />
              <Text style={styles.ctrlTxt} numberOfLines={1}>Rakip</Text>
            </Pressable>
          )}
          {userSide && (
            <Pressable
              onPress={handleOpenSub}
              disabled={userSide.subsLeft <= 0 || userSide.bench.length === 0}
              style={[
                styles.ctrlBtn,
                styles.subBtn,
                (userSide.subsLeft <= 0 || userSide.bench.length === 0) && { opacity: 0.4 },
              ]}
            >
              <Text style={[styles.ctrlTxt, { color: colors.accent }]}>
                ⇄ ({isFriendly ? '∞' : userSide.subsLeft})
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Canlı olay akışı */}
      <ScrollView style={{ flex: 1, marginTop: space.md }} contentContainerStyle={{ gap: 10, paddingBottom: space.md }}>
        {feed.length === 0 && (
          <Text style={styles.empty}>Maç başladı, önemli anlar burada görünecek...</Text>
        )}
        {feed.map((e, i) => {
          const t = e.teamId === live.match.homeId ? home : away;
          return (
            <View key={`${e.minute}-${e.extra ?? 0}-${e.playerId}-${e.type}-${i}`} style={styles.feedRow}>
              <Text style={styles.min}>{formatMinute(e)}</Text>
              <FeedIcon type={e.type} />
              <Text style={styles.feedText} numberOfLines={2}>
                {e.type === 'goal' && (
                  <>
                    <Text style={{ fontWeight: '800', color: colors.accent }}>GOL! </Text>
                    {e.playerName}
                    {e.penalty ? ' (P)' : e.ownGoal ? ' (K.K.)' : ''}
                    {e.assistPlayerName ? <Text style={{ color: colors.faint }}> (Asist: {e.assistPlayerName})</Text> : null}
                  </>
                )}
                {e.type === 'varOffside' && (
                  <>
                    <Text style={{ fontWeight: '800', color: colors.red }}>VAR İPTAL (Ofsayt): </Text>
                    {e.playerName}
                  </>
                )}
                {e.type === 'miss' && (
                  <>
                    <Text style={{ fontWeight: '700', color: colors.muted }}>Fırsat: </Text>
                    {e.playerName} — {e.detail}
                  </>
                )}
                {(e.type === 'yellow' || e.type === 'red' || e.type === 'secondYellow') && (
                  <>
                    {e.playerName}
                    {e.type === 'secondYellow' ? ' (2. sarı)' : ''}
                  </>
                )}
                {e.type === 'injury' && (
                  <>
                    <Text style={{ color: '#FF9F43', fontWeight: '700' }}>Sakatlık: </Text>
                    {e.playerName}
                  </>
                )}
                {e.type === 'sub' && (
                  <>
                    <Text style={{ color: colors.accent, fontWeight: '700' }}>Girdi: </Text>
                    {e.playerName}
                    {e.outPlayerName ? <Text style={{ color: colors.faint }}> ← {e.outPlayerName}</Text> : null}
                  </>
                )}
                <Text style={{ color: colors.muted }}>  {t.short}</Text>
              </Text>
            </View>
          );
        })}
      </ScrollView>

      {done ? (
        canGoExtraTime ? (
          <Button title="Uzatmalara Geç (2×15 Dk · +1 Değişiklik)" onPress={handleStartExtraTime} />
        ) : needsShootout ? (
          <Button title="Penaltı Serisine Geç" onPress={() => setShootoutOpen(true)} />
        ) : (
          <Button title="Maç Sonu Raporu" onPress={() => onFinish(finishLive(live))} />
        )
      ) : (isHalfTime(live) || isExtraTimeHalfTime(live)) && paused ? (
        <View style={{ gap: 6 }}>
          <Button
            title={isHalfTime(live) ? '2. Yarıyı Başlat' : '2. Uzatmayı Başlat'}
            onPress={() => setPaused(false)}
          />
          <Pressable
            onPress={handleSkip}
            style={{ alignItems: 'center', paddingVertical: 6 }}
          >
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
              Sonuna Atla
            </Text>
          </Pressable>
        </View>
      ) : (
        <Button title="Sonuna Atla" variant="ghost" onPress={handleSkip} />
      )}

      <PenaltyShootoutModal
        visible={shootoutOpen}
        home={home}
        away={away}
        userTeamId={live.userTeamId}
        homeKickers={kickersFor(live.home)}
        awayKickers={kickersFor(live.away)}
        homeGkRating={gkRatingFor(live.home)}
        awayGkRating={gkRatingFor(live.away)}
        onComplete={(penaltyWinnerId, penaltyScore) => {
          setShootoutOpen(false);
          onFinish({ ...finishLive(live), penaltyWinnerId, penaltyScore });
        }}
      />

      {/* Rakip Canlı Kadro & Kart Takibi Modalı */}
      <Modal
        visible={oppOpen && !!oppSide && !!oppTeam}
        animationType="slide"
        onRequestClose={() => {
          setOppOpen(false);
          if (!isHalfTime(live)) setPaused(false);
        }}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
            {oppSide && oppTeam && (
              <View style={{ flex: 1, padding: space.lg }}>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalTitle}>{oppTeam.name}</Text>
                    <Text style={styles.modalSub}>
                      {oppSide.formation} · {getTactic(oppSide.tactic).name} · Sahada {oppSide.onPitch.length} kişi
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setOppOpen(false);
                      if (!isHalfTime(live)) setPaused(false);
                    }}
                    style={styles.closeBtn}
                  >
                    <Text style={styles.closeTxt}>Kapat</Text>
                  </Pressable>
                </View>
                <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 20 }}>
                  {oppSide.onPitch.map((id) => {
                    const p = live.players[id];
                    if (!p) return null;
                    const stam = liveStamina(live, oppSide, id);
                    const mRating = liveMatchRating(live, oppSide, id);
                    const hasYellow = oppSide.yellowed.includes(id);
                    const stamColor = stam >= 70 ? colors.accent : stam >= 50 ? colors.yellow : colors.red;
                    const ratColor = mRating >= 7.5 ? colors.accent : mRating >= 6.4 ? colors.text : colors.yellow;
                    return (
                      <View key={id} style={styles.pickRow}>
                        <Text style={styles.pickPos}>{p.pos}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.pickName}>{p.name}</Text>
                          <Text style={styles.pickMeta}>
                            Güç: {p.rating} · Kondisyon:{' '}
                            <Text style={{ color: stamColor, fontWeight: '800' }}>%{stam}</Text>
                            {hasYellow ? ' · Sarı kart' : ''}
                          </Text>
                        </View>
                        {hasYellow && <CardIcon type="yellow" />}
                        <View style={[styles.ratingPill, { borderColor: ratColor }]}>
                          <Text style={[styles.ratingPillTxt, { color: ratColor }]}>{mRating.toFixed(1)}</Text>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {/* Maç İçi Taktik Modalı (Felsefe + Detaylı Talimatlar) */}
      <Modal
        visible={tacticOpen && !!userSide}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setTacticOpen(false);
          if (!isHalfTime(live)) setPaused(false);
        }}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.tacticOverlay} edges={['top', 'bottom']}>
            {userSide && (
              <View style={styles.tacticSheet}>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalTitle}>Maç İçi Taktik</Text>
                    <Text style={styles.modalSub}>Değişiklikler 2D sahaya anında yansır</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setTacticOpen(false);
                      if (!isHalfTime(live)) setPaused(false);
                    }}
                    style={styles.closeBtn}
                  >
                    <Text style={styles.closeTxt}>{isHalfTime(live) ? 'Tamam' : 'Maça Dön'}</Text>
                  </Pressable>
                </View>

                <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
                  <Text style={styles.stepTitle}>Diziliş</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {(Object.keys(FORMATIONS) as Formation[]).map((f) => {
                      const active = userSide.formation === f;
                      return (
                        <Pressable
                          key={f}
                          onPress={() => {
                            userSide.formation = f;
                            rerender();
                          }}
                          style={[
                            styles.formChip,
                            active && { backgroundColor: colors.accent, borderColor: colors.accent },
                          ]}
                        >
                          <Text style={[styles.miniChipTxt, active && { color: colors.onAccent }]}>{f}</Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.stepTitle}>Oyun Felsefesi</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {TACTICS.map((t) => {
                      const active = userSide.tactic === t.id;
                      return (
                        <Pressable
                          key={t.id}
                          onPress={() => {
                            userSide.tactic = t.id as Tactic;
                            userSide.settings = presetSettingsForTactic(t.id as Tactic);
                            rerender();
                          }}
                          style={[
                            styles.miniChip,
                            active && { backgroundColor: colors.accent, borderColor: colors.accent },
                          ]}
                        >
                          <Text style={[styles.miniChipTxt, active && { color: colors.onAccent }]}>{t.name}</Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.stepTitle}>Anlık Saha Talimatları</Text>
                  <LiveSettingRow
                    label="Mantalite"
                    value={userSide.settings.mentality}
                    options={[
                      ['defensive', 'Defansif'],
                      ['balanced', 'Dengeli'],
                      ['attacking', 'Ofansif'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, mentality: v as Required<TacticSettings>['mentality'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Tempo"
                    value={userSide.settings.tempo}
                    options={[
                      ['low', 'Düşük'],
                      ['normal', 'Normal'],
                      ['high', 'Yüksek'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, tempo: v as TacticSettings['tempo'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Savunma Çizgisi"
                    value={userSide.settings.line}
                    options={[
                      ['deep', 'Derin'],
                      ['normal', 'Orta'],
                      ['high', 'Önde'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, line: v as TacticSettings['line'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Pas Tarzı"
                    value={userSide.settings.passing}
                    options={[
                      ['short', 'Kısa'],
                      ['mixed', 'Karışık'],
                      ['direct', 'Direkt'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, passing: v as TacticSettings['passing'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Oyun Genişliği"
                    value={userSide.settings.width}
                    options={[
                      ['narrow', 'Dar'],
                      ['normal', 'Normal'],
                      ['wide', 'Geniş'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, width: v as Required<TacticSettings>['width'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Baskı Şiddeti"
                    value={userSide.settings.pressing}
                    options={[
                      ['low', 'Düşük'],
                      ['normal', 'Orta'],
                      ['high', 'Şok Pres'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, pressing: v as Required<TacticSettings>['pressing'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Geriden Oyun Kurma"
                    value={userSide.settings.buildUp}
                    options={[
                      ['shortFromBack', 'Kısa Çık'],
                      ['balanced', 'Dengeli'],
                      ['longClear', 'Uzun Vur'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, buildUp: v as Required<TacticSettings>['buildUp'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Hücum Odağı"
                    value={userSide.settings.attackFocus}
                    options={[
                      ['center', 'Merkez'],
                      ['mixed', 'Karışık'],
                      ['wings', 'Kanatlar'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, attackFocus: v as Required<TacticSettings>['attackFocus'] };
                      rerender();
                    }}
                  />
                  <LiveSettingRow
                    label="Müdahale Sertliği"
                    value={userSide.settings.tackling}
                    options={[
                      ['cautious', 'Temkinli'],
                      ['normal', 'Normal'],
                      ['aggressive', 'Sert'],
                    ]}
                    onPick={(v) => {
                      userSide.settings = { ...userSide.settings, tackling: v as Required<TacticSettings>['tackling'] };
                      rerender();
                    }}
                  />
                </ScrollView>
              </View>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {/* Oyuncu Değişikliği Modalı (Çoklu değişiklik + Onaylama) */}
      <Modal visible={subOpen && !!userSide} animationType="slide" onRequestClose={handleCloseSub}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
            {userSide && (() => {
              const queuedOut = new Set(pendingSubs.map((s) => s.outId));
              const queuedIn = new Set(pendingSubs.map((s) => s.inId));
              const remainingQuota = userSide.subsLeft - pendingSubs.length;
              const injuryHandled = !live.pendingInjury || queuedOut.has(live.pendingInjury);

              return (
                <View style={{ flex: 1, padding: space.lg }}>
                  <View style={styles.modalHeader}>
                    <View>
                      <Text style={styles.modalTitle}>Oyuncu Değişikliği</Text>
                      <Text style={styles.modalSub}>
                        {formatMinute(tick)} · Kalan hak: {remainingQuota} · Sıradaki: {pendingSubs.length}
                      </Text>
                    </View>
                    <Pressable onPress={handleCloseSub} style={styles.closeBtn}>
                      <Text style={styles.closeTxt}>Vazgeç</Text>
                    </Pressable>
                  </View>

                  {live.pendingInjury && !injuryHandled && (
                    <View style={styles.injBanner}>
                      <Text style={styles.injBannerTxt}>
                        ✚ {live.players[live.pendingInjury]?.name} sakatlandı! Yerine girecek oyuncuyu seç.
                      </Text>
                    </View>
                  )}

                  {pendingSubs.length > 0 && (
                    <View style={styles.queueBox}>
                      <Text style={styles.queueLbl}>ONAY BEKLEYEN DEĞİŞİKLİKLER ({pendingSubs.length})</Text>
                      {pendingSubs.map((s, idx) => (
                        <View key={`${s.outId}-${s.inId}`} style={styles.queueRow}>
                          <Text style={styles.queueTxt} numberOfLines={1}>
                            <Text style={{ color: colors.red }}>↓ {live.players[s.outId]?.name}</Text>
                            {'  →  '}
                            <Text style={{ color: colors.accent }}>↑ {live.players[s.inId]?.name}</Text>
                          </Text>
                          <Pressable
                            onPress={() => setPendingSubs((prev) => prev.filter((_, i) => i !== idx))}
                            hitSlop={8}
                          >
                            <Text style={{ color: colors.muted, fontWeight: '800' }}>✕</Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  )}

                  {remainingQuota <= 0 && !outId ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                      <Text style={styles.empty}>Değişiklik hakkın doldu. Aşağıdan onaylayıp maça dönebilirsin.</Text>
                    </View>
                  ) : !outId ? (
                    <>
                      <Text style={styles.stepTitle}>1. Çıkacak oyuncuyu seç (birden fazla ekleyebilirsin)</Text>
                      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
                        {userSide.onPitch
                          .filter((id) => !queuedOut.has(id))
                          .map((id) => {
                            const p = live.players[id];
                            const eff = Math.round(effectiveRating(live, userSide, id));
                            const stam = liveStamina(live, userSide, id);
                            const mRating = liveMatchRating(live, userSide, id);
                            const stamColor = stam >= 70 ? colors.accent : stam >= 50 ? colors.yellow : colors.red;
                            const ratColor = mRating >= 7.5 ? colors.accent : mRating >= 6.4 ? colors.text : colors.yellow;
                            const hasYellow = userSide.yellowed.includes(id);
                            return (
                              <Pressable key={id} onPress={() => setOutId(id)} style={styles.pickRow}>
                                <Text style={styles.pickPos}>{p.pos}</Text>
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.pickName}>{p.name}</Text>
                                  <Text style={styles.pickMeta}>
                                    Kondisyon:{' '}
                                    <Text style={{ color: stamColor, fontWeight: '800' }}>%{stam}</Text>
                                    {' · '}Güç: {eff}
                                    {hasYellow ? ' · Sarı kart' : ''}
                                  </Text>
                                </View>
                                {hasYellow && <CardIcon type="yellow" />}
                                <View style={[styles.ratingPill, { borderColor: ratColor }]}>
                                  <Text style={[styles.ratingPillTxt, { color: ratColor }]}>{mRating.toFixed(1)}</Text>
                                </View>
                                <Text style={styles.pickAction}>ÇIKAR ›</Text>
                              </Pressable>
                            );
                          })}
                      </ScrollView>
                    </>
                  ) : (
                    <>
                      <View style={styles.stepRow}>
                        <Text style={styles.stepTitle}>
                          2. {live.players[outId]?.name} yerine girecek oyuncu
                        </Text>
                        {outId !== live.pendingInjury && (
                          <Pressable onPress={() => setOutId(null)}>
                            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>Geri</Text>
                          </Pressable>
                        )}
                      </View>
                      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
                        {userSide.bench
                          .filter((id) => !queuedIn.has(id))
                          .map((id) => {
                            const p = live.players[id];
                            const samePos = live.players[outId]?.pos === p.pos;
                            return (
                              <Pressable
                                key={id}
                                onPress={() => handleQueueSub(id)}
                                style={[styles.pickRow, samePos && { borderColor: colors.accentDim }]}
                              >
                                <Text style={[styles.pickPos, samePos && { color: colors.accent }]}>{p.pos}</Text>
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.pickName}>{p.name}</Text>
                                  <Text style={styles.pickMeta}>
                                    Güç: {p.rating} · Kondisyon %{p.stamina ?? 100} · {p.age} yaş{samePos ? ' · Aynı mevki' : ''}
                                  </Text>
                                </View>
                                <Text style={[styles.pickAction, { color: colors.accent }]}>EKLE +</Text>
                              </Pressable>
                            );
                          })}
                      </ScrollView>
                    </>
                  )}

                  <View style={{ paddingTop: space.sm }}>
                    <Button
                      title={
                        pendingSubs.length > 0
                          ? `Her Şey Tamam — Onayla ve Maça Dön (${pendingSubs.length})`
                          : 'Değişiklik Yapmadan Maça Dön'
                      }
                      variant={pendingSubs.length > 0 ? 'primary' : 'ghost'}
                      onPress={handleConfirmAllSubs}
                    />
                  </View>
                </View>
              );
            })()}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

function LiveSettingRow({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onPick: (v: string) => void;
}) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {options.map(([id, text]) => {
          const active = value === id;
          return (
            <Pressable
              key={id}
              onPress={() => onPick(id)}
              style={[
                styles.liveSetChip,
                active && { backgroundColor: colors.accent, borderColor: colors.accent },
              ]}
            >
              <Text style={[styles.liveSetTxt, active && { color: colors.onAccent }]}>{text}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function FeedIcon({ type }: { type: Match['events'][number]['type'] }) {
  if (type === 'goal') return <Text style={{ fontSize: 13 }}>⚽</Text>;
  if (type === 'varOffside') return <Text style={{ fontSize: 12 }}>📺</Text>;
  if (type === 'miss') return <Text style={{ fontSize: 12 }}>🥅</Text>;
  if (type === 'injury') return <Text style={{ fontSize: 13, color: '#FF9F43', fontWeight: '800' }}>✚</Text>;
  if (type === 'sub') return <Text style={{ fontSize: 13, color: colors.accent, fontWeight: '800' }}>⇄</Text>;
  return <CardIcon type={type} />;
}

const styles = makeStyles(() => ({
  progress: { height: 3, backgroundColor: colors.border, borderRadius: 2, marginTop: space.md, overflow: 'hidden' },
  progressFill: { height: 3, backgroundColor: colors.accent },
  liveStatsCard: {
    marginTop: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 5,
  },
  possRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  possTeam: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  teamDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1 },
  possShort: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  possPct: { color: colors.muted, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  possMid: { color: colors.faint, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  possTrack: { flexDirection: 'row', height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.border },
  metricsRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 2 },
  metricCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  metricDiv: { width: 1, height: 14, backgroundColor: colors.border, marginHorizontal: 2 },
  metricNum: { color: colors.muted, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricSub: { color: colors.faint, fontSize: 9, fontWeight: '600' },
  metricLbl: { color: colors.faint, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  liveStatVal: { color: colors.accent, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  liveStatLbl: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  shoutsRow: { flexDirection: 'row', gap: 5, marginTop: 6 },
  shoutChip: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  shoutActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  shoutTxt: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  controls: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  ctrlBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  subBtn: { flex: 1.3, borderColor: colors.accentDim },
  ctrlTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  feedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  min: { color: colors.muted, fontWeight: '700', width: 42, fontVariant: ['tabular-nums'] },
  feedText: { color: colors.text, fontSize: 13, flex: 1 },
  empty: { color: colors.faint, fontSize: 13, textAlign: 'center', marginTop: space.xl },
  modalRoot: { flex: 1, backgroundColor: colors.bg },
  tacticOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  tacticSheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.md,
  },
  modalTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  modalSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeTxt: { color: colors.text, fontSize: 13, fontWeight: '700' },
  injBanner: {
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.yellow,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.md,
  },
  injBannerTxt: { color: colors.yellow, fontSize: 13, fontWeight: '700' },
  stepRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
  stepTitle: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: space.sm },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickPos: { color: colors.muted, fontSize: 11, fontWeight: '800', width: 32, textAlign: 'center' },
  pickName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  pickMeta: { color: colors.faint, fontSize: 11, marginTop: 2 },
  pickAction: { color: colors.red, fontSize: 11, fontWeight: '800' },
  ratingPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: colors.bg,
    minWidth: 36,
    alignItems: 'center',
  },
  ratingPillTxt: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  queueBox: {
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.md,
    gap: 6,
  },
  queueLbl: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  queueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  queueTxt: { color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 },
  miniChip: {
    width: '31.5%',
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  formChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  miniChipTxt: { color: colors.text, fontSize: 11, fontWeight: '800' },
  liveSetChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  liveSetTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  htBox: {
    marginTop: 6,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.md,
    padding: 8,
    gap: 6,
  },
  htKicker: { color: colors.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  htReaction: { color: colors.text, fontSize: 12, fontWeight: '700' },
  htBtn: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  htBtnTxt: { color: colors.text, fontSize: 11.5, fontWeight: '700' },
  assistPill: {
    marginTop: 6,
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.yellow,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  assistTxt: { color: colors.yellow, fontSize: 11, fontWeight: '800' },
}));
