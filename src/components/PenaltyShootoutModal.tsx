import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { hapticGoal } from '../game/haptics';
import { contrastTextColor, resolveMatchKits } from '../game/kits';
import { Team } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Button } from './ui';

type Dir = 'left' | 'center' | 'right';
type KickOutcome = 'goal' | 'saved' | 'miss';

const DIR_X: Record<Dir, number> = { left: 0.24, center: 0.5, right: 0.76 };
const DIRS: Dir[] = ['left', 'center', 'right'];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const pickAiDir = (): Dir => {
  const r = Math.random();
  return r < 0.42 ? 'left' : r < 0.84 ? 'right' : 'center';
};

export interface ShootoutKicker {
  name: string;
  rating: number;
}

export function PenaltyShootoutModal({
  visible,
  home,
  away,
  userTeamId,
  homeKickers,
  awayKickers,
  homeGkRating,
  awayGkRating,
  onComplete,
}: {
  visible: boolean;
  home: Team;
  away: Team;
  userTeamId: string | null;
  homeKickers: ShootoutKicker[];
  awayKickers: ShootoutKicker[];
  homeGkRating: number;
  awayGkRating: number;
  onComplete: (winnerId: string, penaltyScore: string) => void;
}) {
  const [homeLog, setHomeLog] = useState<boolean[]>([]);
  const [awayLog, setAwayLog] = useState<boolean[]>([]);
  const [turn, setTurn] = useState<'home' | 'away'>('home');
  const [animating, setAnimating] = useState(false);
  const [paused, setPaused] = useState(false);
  const [winner, setWinner] = useState<'home' | 'away' | null>(null);
  const [statusText, setStatusText] = useState('Penaltı serisi başlıyor!');
  const [statusColor, setStatusColor] = useState(colors.text);

  // 2D animasyon koordinatları (0..1 normalize, dikey ceza sahası)
  const [boxW, setBoxW] = useState(300);
  const [ballPos, setBallPos] = useState({ x: 0.5, y: 0.74 });
  const [gkPos, setGkPos] = useState({ x: 0.5, y: 0.16 });
  const [kickerY, setKickerY] = useState(0.84);
  const [netFlash, setNetFlash] = useState(false);
  const animTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearInterval(animTimerRef.current);
      if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
    };
  }, []);

  // Modal açılınca sıfırla
  useEffect(() => {
    if (visible) {
      setHomeLog([]);
      setAwayLog([]);
      setTurn('home');
      setAnimating(false);
      setPaused(false);
      setWinner(null);
      setBallPos({ x: 0.5, y: 0.74 });
      setGkPos({ x: 0.5, y: 0.16 });
      setKickerY(0.84);
      setNetFlash(false);
      setStatusText('Penaltı serisi başlıyor!');
      setStatusColor(colors.text);
    }
  }, [visible]);

  const homeScore = homeLog.filter(Boolean).length;
  const awayScore = awayLog.filter(Boolean).length;
  const isUserHome = userTeamId === home.id;
  const isUserKicking = (turn === 'home' && isUserHome) || (turn === 'away' && !isUserHome);

  const curKickers = turn === 'home' ? homeKickers : awayKickers;
  const curIdx = (turn === 'home' ? homeLog.length : awayLog.length) % Math.max(1, curKickers.length);
  const activeKicker = curKickers[curIdx] ?? { name: 'Oyuncu', rating: 75 };
  const activeGkRating = turn === 'home' ? awayGkRating : homeGkRating;

  const checkWinner = (hLog: boolean[], aLog: boolean[]): 'home' | 'away' | null => {
    const hG = hLog.filter(Boolean).length;
    const aG = aLog.filter(Boolean).length;
    if (hLog.length <= 5 && aLog.length <= 5) {
      const hRem = 5 - hLog.length;
      const aRem = 5 - aLog.length;
      if (hG > aG + aRem) return 'home';
      if (aG > hG + hRem) return 'away';
    }
    if (hLog.length >= 5 && aLog.length >= 5 && hLog.length === aLog.length && hG !== aG) {
      return hG > aG ? 'home' : 'away';
    }
    return null;
  };

  const evaluateKick = (
    shotDir: Dir,
    diveDir: Dir,
    kickerRtg: number,
    gkRtg: number,
  ): KickOutcome => {
    const ratingEdge = (kickerRtg - gkRtg) * 0.005;
    // Küçük aut/direk şansı (~%6)
    if (Math.random() < Math.max(0.03, 0.065 - ratingEdge * 0.4)) return 'miss';
    if (shotDir === diveDir) {
      // Kaleci doğru köşeyi bildi!
      const saveChance = Math.max(0.35, Math.min(0.75, 0.62 - ratingEdge));
      return Math.random() < saveChance ? 'saved' : 'goal';
    }
    // Ters köşe -> çok yüksek gol ihtimali
    return Math.random() < Math.max(0.84, Math.min(0.97, 0.92 + ratingEdge)) ? 'goal' : 'saved';
  };

  const playKick = () => {
    if (animating || winner) return;
    setAnimating(true);
    setNetFlash(false);

    // Atış köşesi ve kaleci atlayışı tamamen yapay zekâ + reytingle belirlenir
    const shotDir: Dir = pickAiDir();
    const diveDir: Dir = pickAiDir();
    const outcome = evaluateKick(shotDir, diveDir, activeKicker.rating, activeGkRating);

    const targetX = outcome === 'miss' ? (shotDir === 'left' ? 0.12 : shotDir === 'right' ? 0.88 : 0.5) : DIR_X[shotDir];
    const targetY = outcome === 'goal' ? 0.08 : outcome === 'saved' ? 0.18 : 0.03;
    const gkTargetX = DIR_X[diveDir];

    setStatusText(`${activeKicker.name} topun başında...`);
    setStatusColor(colors.yellow);

    let elapsed = 0;
    const DT = 30;
    if (animTimerRef.current) clearInterval(animTimerRef.current);
    animTimerRef.current = setInterval(() => {
      elapsed += DT;
      // 0..320ms: Atıcı topa koşar
      if (elapsed <= 320) {
        const p = elapsed / 320;
        setKickerY(lerp(0.84, 0.76, p));
      }
      // 320..760ms: Top uçar, kaleci atlar
      else if (elapsed <= 760) {
        const p = (elapsed - 320) / 440;
        setBallPos({ x: lerp(0.5, targetX, p), y: lerp(0.74, targetY, p) });
        setGkPos({ x: lerp(0.5, gkTargetX, p), y: lerp(0.16, 0.15, p) });
      }
      // 760..1200ms: Sonuç!
      else if (elapsed < 1200) {
        if (outcome === 'saved') {
          const p = (elapsed - 760) / 440;
          setBallPos({ x: lerp(targetX, targetX + (targetX < 0.5 ? -0.14 : 0.14), p), y: lerp(0.18, 0.36, p) });
        }
      } else {
        if (animTimerRef.current) clearInterval(animTimerRef.current);
        animTimerRef.current = null;

        const scored = outcome === 'goal';
        if (scored) {
          setNetFlash(true);
          hapticGoal();
          setStatusText(`⚽ GOOOL! ${activeKicker.name} ağları sarstı!`);
          setStatusColor(colors.accent);
        } else if (outcome === 'saved') {
          setStatusText(`🧤 KURTARIŞ! Kaleci ${activeKicker.name}'in vuruşunu çıkardı!`);
          setStatusColor(colors.blue);
        } else {
          setStatusText(`❌ KAÇTI! ${activeKicker.name} topu dışarı gönderdi!`);
          setStatusColor(colors.red);
        }

        const nextH = turn === 'home' ? [...homeLog, scored] : homeLog;
        const nextA = turn === 'away' ? [...awayLog, scored] : awayLog;
        setHomeLog(nextH);
        setAwayLog(nextA);

        const win = checkWinner(nextH, nextA);
        if (win) {
          setWinner(win);
          const winTeam = win === 'home' ? home : away;
          setStatusText(`🏆 PENALTILARLA KAZANAN: ${winTeam.name.toUpperCase()}!`);
          setStatusColor(colors.accent);
          setAnimating(false);
        } else {
          // Kısa bekleme sonrası sonraki atışa sıfırla
          nextTimerRef.current = setTimeout(() => {
            setTurn((t) => (t === 'home' ? 'away' : 'home'));
            setBallPos({ x: 0.5, y: 0.74 });
            setGkPos({ x: 0.5, y: 0.16 });
            setKickerY(0.84);
            setNetFlash(false);
            setAnimating(false);
          }, 650);
        }
      }
    }, DT);
  };

  // Yapay zekâ otomatik akış: her penaltıyı kısa bir gerilim anı sonrası kendiliğinden kullanır
  useEffect(() => {
    if (!visible || animating || winner || paused) return;
    const t = setTimeout(() => {
      playKick();
    }, 650);
    return () => clearTimeout(t);
  }, [visible, animating, winner, paused, turn, homeLog.length, awayLog.length]);

  const handleQuickFinish = () => {
    if (animTimerRef.current) {
      clearInterval(animTimerRef.current);
      animTimerRef.current = null;
    }
    const hLog = [...homeLog];
    const aLog = [...awayLog];
    let cur: 'home' | 'away' = turn;
    let win = checkWinner(hLog, aLog);
    while (!win) {
      const ks = cur === 'home' ? homeKickers : awayKickers;
      const idx = (cur === 'home' ? hLog.length : aLog.length) % Math.max(1, ks.length);
      const k = ks[idx] ?? { name: 'Oyuncu', rating: 75 };
      const gk = cur === 'home' ? awayGkRating : homeGkRating;
      const out = evaluateKick(DIRS[Math.floor(Math.random() * 3)], DIRS[Math.floor(Math.random() * 3)], k.rating, gk);
      if (cur === 'home') hLog.push(out === 'goal');
      else aLog.push(out === 'goal');
      win = checkWinner(hLog, aLog);
      cur = cur === 'home' ? 'away' : 'home';
    }
    setHomeLog(hLog);
    setAwayLog(aLog);
    setWinner(win);
    setAnimating(false);
    const winTeam = win === 'home' ? home : away;
    setStatusText(`🏆 PENALTILARLA KAZANAN: ${winTeam.name.toUpperCase()}!`);
    setStatusColor(colors.accent);
  };

  const BOX_H = 220;
  const { homeKit, awayKit } = resolveMatchKits(home, away);
  const kickingTeam = turn === 'home' ? home : away;
  const kickingKit = turn === 'home' ? homeKit : awayKit;
  const defendingTeam = turn === 'home' ? away : home;

  const renderDots = (log: boolean[]) => {
    const count = Math.max(5, log.length);
    return (
      <View style={styles.dotsRow}>
        {Array.from({ length: count }).map((_, i) => {
          const val = log[i];
          return (
            <View
              key={i}
              style={[
                styles.pDot,
                val === true && { backgroundColor: colors.accent, borderColor: colors.accent },
                val === false && { backgroundColor: colors.red, borderColor: colors.red },
              ]}
            />
          );
        })}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => {}}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.container}>
            <Text style={styles.kicker}>ELEME MAÇI · SERİ PENALTI ATIŞLARI</Text>

            {/* Skorboard */}
            <View style={styles.board}>
              <View style={styles.sideCol}>
                <TeamBadge team={home} size={38} />
                <Text style={styles.teamShort}>{home.short}</Text>
                {renderDots(homeLog)}
              </View>
              <View style={styles.scoreCol}>
                <Text style={styles.scoreVal}>
                  {homeScore} - {awayScore}
                </Text>
                <Text style={styles.roundTag}>
                  {Math.max(homeLog.length, awayLog.length) >= 5 ? 'ANİ ÖLÜM' : `TUR ${Math.min(5, Math.min(homeLog.length, awayLog.length) + 1)}/5`}
                </Text>
              </View>
              <View style={styles.sideCol}>
                <TeamBadge team={away} size={38} />
                <Text style={styles.teamShort}>{away.short}</Text>
                {renderDots(awayLog)}
              </View>
            </View>

            {/* 2D Dikey Ceza Sahası & Kale */}
            <View style={styles.pitch} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
              {/* Kale file ve direkleri */}
              <View style={[styles.goalBox, netFlash && { backgroundColor: 'rgba(61, 220, 132, 0.35)', borderColor: colors.accent }]} />
              {/* Altıpas & Ceza sahası */}
              <View style={styles.sixYard} />
              <View style={styles.penArea} />
              <View style={styles.penSpot} />

              {/* Kaleci */}
              <View
                style={[
                  styles.gkDot,
                  {
                    backgroundColor: defendingTeam.id === home.id ? '#F5C518' : '#4C8DFF',
                    borderColor: defendingTeam.secondary,
                    left: gkPos.x * boxW - 11,
                    top: gkPos.y * BOX_H - 11,
                  },
                ]}
              >
                <Text style={styles.dotLbl}>KL</Text>
              </View>

              {/* Atıcı */}
              <View
                style={[
                  styles.kickerDot,
                  {
                    backgroundColor: kickingKit.main,
                    borderColor: kickingKit.trim,
                    left: 0.5 * boxW - 10,
                    top: kickerY * BOX_H - 10,
                  },
                ]}
              >
                <Text style={[styles.dotLbl, { color: contrastTextColor(kickingKit.main) }]}>10</Text>
              </View>

              {/* Top */}
              <View
                style={[
                  styles.ball,
                  {
                    left: ballPos.x * boxW - 6,
                    top: ballPos.y * BOX_H - 6,
                  },
                ]}
              />
            </View>

            {/* Canlı durum şeridi */}
            <View style={[styles.banner, { borderColor: statusColor === colors.text ? colors.border : statusColor }]}>
              <Text style={[styles.bannerTxt, { color: statusColor }]}>{statusText}</Text>
            </View>

            {/* Sıradaki atıcı (tamamen yapay zekâ kararlı FM stili) */}
            {!winner ? (
              <View style={{ gap: space.sm, marginTop: space.sm }}>
                <View style={styles.turnBox}>
                  <Text style={styles.turnKicker}>
                    {isUserKicking ? '🎯 SENİN TAKIMIN ATIYOR' : '🧤 RAKİP PENALTI KULLANIYOR'}
                  </Text>
                  <Text style={styles.turnPlayer}>
                    {activeKicker.name} ({kickingTeam.short}) · Güç {activeKicker.rating}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={paused ? '▶ Devam Et' : '⏸ Duraklat'}
                      variant="ghost"
                      onPress={() => setPaused((p) => !p)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="⚡ Hızlı Bitir" variant="ghost" onPress={handleQuickFinish} />
                  </View>
                </View>
              </View>
            ) : (
              <View style={{ marginTop: space.lg }}>
                <Button
                  title="Maç Sonu Raporuna Geç"
                  onPress={() =>
                    onComplete(
                      winner === 'home' ? home.id : away.id,
                      `${homeScore}-${awayScore}`,
                    )
                  }
                />
              </View>
            )}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, padding: space.lg, justifyContent: 'space-between' },
  kicker: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, textAlign: 'center' },
  board: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    marginTop: space.sm,
  },
  sideCol: { flex: 1, alignItems: 'center', gap: 5 },
  teamShort: { color: colors.text, fontSize: 13, fontWeight: '800' },
  scoreCol: { alignItems: 'center', paddingHorizontal: 10 },
  scoreVal: { color: colors.text, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  roundTag: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 2 },
  dotsRow: { flexDirection: 'row', gap: 4, flexWrap: 'wrap', justifyContent: 'center' },
  pDot: { width: 9, height: 9, borderRadius: 4.5, borderWidth: 1.2, borderColor: colors.faint },
  pitch: {
    height: 220,
    backgroundColor: '#0E2418',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: '#244A34',
    overflow: 'hidden',
    position: 'relative',
    marginTop: space.md,
  },
  goalBox: {
    position: 'absolute',
    top: 8,
    left: '20%',
    right: '20%',
    height: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.65)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  sixYard: {
    position: 'absolute',
    top: 32,
    left: '26%',
    right: '26%',
    height: 44,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  penArea: {
    position: 'absolute',
    top: 32,
    left: '10%',
    right: '10%',
    height: 150,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  penSpot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.5)',
    top: 220 * 0.74 - 3,
    left: '50%',
    marginLeft: -3,
  },
  gkDot: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kickerDot: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotLbl: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  ball: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#000',
  },
  banner: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: space.sm,
  },
  bannerTxt: { fontSize: 13, fontWeight: '800', textAlign: 'center' },
  turnBox: { alignItems: 'center', gap: 3 },
  turnKicker: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  turnPlayer: { color: colors.text, fontSize: 14, fontWeight: '700' },
  dirRow: { flexDirection: 'row', gap: space.sm },
  dirBtn: {
    flex: 1,
    backgroundColor: colors.accentBg,
    borderWidth: 1.5,
    borderColor: colors.accentDim,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 4,
  },
  dirIcon: { color: colors.accent, fontSize: 20, fontWeight: '900' },
  dirTxt: { color: colors.text, fontSize: 12, fontWeight: '800' },
}));
