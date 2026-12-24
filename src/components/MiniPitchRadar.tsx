import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { Agent2D, Engine2D } from '../game/engine2d';
import { contrastTextColor, KitColors, visibleBarColor } from '../game/kits';
import { Formation, Team } from '../game/types';
import { colors, makeStyles, radius, space } from '../theme';

const PITCH_H = 224;
const DOT = 14;
const STRIPES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const shortName = (full?: string) => {
  if (!full) return '';
  const parts = full.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : full;
};

/**
 * Gerçek Zamanlı FM 2D Maç Sahası Görünümü:
 * Doğrudan engine2d.ts fizik ve yapay zeka motorunun ürettiği 22 oyuncu, yön vektörleri,
 * SVG saha çizgileri (ceza yayı, korner yayları, fileler), top izi ve anlık baskı barını çizer.
 */
export function MiniPitchRadar({
  engine,
  home,
  away,
  homeKit,
  awayKit,
  homeCount = 11,
  awayCount = 11,
  homeFormation = '4-4-2',
  awayFormation = '4-4-2',
  paused = false,
  halfTime = false,
  flipped = false,
  done,
}: {
  engine: Engine2D;
  home: Team;
  away: Team;
  homeKit?: KitColors;
  awayKit?: KitColors;
  homeCount?: number;
  awayCount?: number;
  homeFormation?: Formation;
  awayFormation?: Formation;
  paused?: boolean;
  halfTime?: boolean;
  flipped?: boolean;
  done: boolean;
}) {
  const [pitchW, setPitchW] = useState(320);
  const mx = (r: number) => (flipped ? 1 - r : r);
  const my = (r: number) => (flipped ? 1 - r : r);
  const sx = (r: number) => mx(r) * pitchW;
  const sy = (r: number) => my(r) * PITCH_H;
  const pxX = (r: number, size: number) => clamp(sx(r) - size / 2, 2, Math.max(4, pitchW - size - 2));
  const pxY = (r: number, size: number) => clamp(sy(r) - size / 2, 2, PITCH_H - size - 2);
  const b = engine.ball;
  const ballSize = 9 + Math.min(1, b.z) * 3.5;

  const hMain = homeKit?.main ?? home.primary;
  const hTrim = homeKit?.trim ?? home.secondary;
  const aMain = awayKit?.main ?? away.primary;
  const aTrim = awayKit?.trim ?? away.secondary;
  const hNumColor = contrastTextColor(hMain);
  const aNumColor = contrastTextColor(aMain);

  const bannerColorMap = {
    muted: colors.muted,
    text: colors.text,
    accent: colors.accent,
    yellow: colors.yellow,
    red: colors.red,
    blue: colors.blue,
  };
  const bColor = done
    ? colors.accent
    : halfTime
      ? colors.yellow
      : bannerColorMap[engine.bannerColor];
  const bText = done
    ? '🏁 Maç sona erdi'
    : halfTime
      ? '⏸ DEVRE ARASI — Taktik, konuşma ve değişiklik yapabilirsin'
      : engine.bannerText;

  // Top taşıyıcıda veya tehlikeli/duran top anında her zaman canlı isim etiketi göster
  const activePlayerName =
    b.owner != null
      ? (b.owner.side === 'home'
          ? engine.homeAgents[b.owner.idx]?.name
          : engine.awayAgents[b.owner.idx]?.name) ?? b.lastTouchName
      : b.lastTouchName;
  const showLabel =
    !halfTime &&
    !paused &&
    !done &&
    engine.mode !== 'goalCelebrate' &&
    Boolean(activePlayerName) &&
    (b.owner != null || engine.inDangerZone || engine.mode !== 'live');

  // SVG saha ölçüleri (oransal)
  const pad = 4;
  const w = Math.max(120, pitchW);
  const h = PITCH_H;
  const midX = w / 2;
  const midY = h / 2;
  const penW = Math.round(w * 0.145);
  const penH = Math.round(h * 0.56);
  const penTop = Math.round((h - penH) / 2);
  const sixW = Math.round(w * 0.055);
  const sixH = Math.round(h * 0.28);
  const sixTop = Math.round((h - sixH) / 2);
  const goalH = Math.round(h * 0.2);
  const goalTop = Math.round((h - goalH) / 2);
  const penSpotDist = Math.round(w * 0.105);
  const leftGoalFlash = (!flipped && engine.goalFlash === 'away') || (flipped && engine.goalFlash === 'home');
  const rightGoalFlash = (!flipped && engine.goalFlash === 'home') || (flipped && engine.goalFlash === 'away');

  // Top izi SVG polyline noktaları
  const trailPoints =
    b.trail.length >= 2
      ? b.trail
          .map((tr, idx) => `${sx(tr.x).toFixed(1)},${(sy(tr.y) - (idx === 0 ? Math.min(1, b.z) * 7 : 0)).toFixed(1)}`)
          .join(' ')
      : '';

  // Duran top hedef yayı (korner / frikik)
  const isSetPieceArc =
    !halfTime &&
    !done &&
    (engine.mode === 'cornerKick' || engine.mode === 'freeKick') &&
    engine.setPieceSide != null;
  const spTargetX = engine.setPieceSide === 'home' ? 0.91 : 0.09;
  const spTargetY = 0.5;

  // Anlık baskı / momentum (%18..%82 arası ev sahibi payı)
  const rawMom = engine.momentum ?? 0;
  const homePressurePct = Math.round(clamp(50 + rawMom * 0.34, 16, 84));
  const awayPressurePct = 100 - homePressurePct;

  // Oyuncu yön açısı (radyan -> derece, ekran yönüne göre)
  const facingDeg = (p: Agent2D, isHome: boolean) => {
    const speed = Math.hypot(p.vx, p.vy);
    const dvx = speed > 0.015 ? (flipped ? -p.vx : p.vx) : isHome !== flipped ? 1 : -1;
    const dvy = speed > 0.015 ? (flipped ? -p.vy : p.vy) : 0;
    return (Math.atan2(dvy, dvx) * 180) / Math.PI;
  };

  const hBar = visibleBarColor(hMain, hTrim);
  const aBar = visibleBarColor(aMain, aTrim);

  return (
    <View style={styles.wrap}>
      <View style={styles.pitch} onLayout={(e) => setPitchW(e.nativeEvent.layout.width)}>
        {/* Çim şeritleri */}
        <View style={styles.stripesRow}>
          {STRIPES.map((i) => (
            <View key={i} style={{ flex: 1, backgroundColor: i % 2 === 0 ? '#0D2317' : '#122D1E' }} />
          ))}
        </View>

        {/* SVG Gerçekçi Saha Çizgileri, Ceza Yayları, Korner Yayları, Fileler ve Top İzi */}
        <Svg
          width={w}
          height={h}
          style={{ position: 'absolute', top: 0, left: 0 }}
          pointerEvents="none"
        >
          {/* Dış saha çizgisi */}
          <Rect
            x={pad}
            y={pad}
            width={w - pad * 2}
            height={h - pad * 2}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1.2}
          />
          {/* Orta saha çizgisi + orta yuvarlak + santra noktası */}
          <Line x1={midX} y1={pad} x2={midX} y2={h - pad} stroke="rgba(255,255,255,0.22)" strokeWidth={1.2} />
          <Circle cx={midX} cy={midY} r={30} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={1.2} />
          <Circle cx={midX} cy={midY} r={2.4} fill="rgba(255,255,255,0.4)" />

          {/* Sol Ceza Sahası + Altıpas + Penaltı Noktası + D-Yayı */}
          <Rect x={pad} y={penTop} width={penW} height={penH} fill="none" stroke="rgba(255,255,255,0.24)" strokeWidth={1.2} />
          <Rect x={pad} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={1.1} />
          <Circle cx={pad + penSpotDist} cy={midY} r={2} fill="rgba(255,255,255,0.45)" />
          <Path
            d={`M ${pad + penW} ${midY - 22} A 26 26 0 0 1 ${pad + penW} ${midY + 22}`}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1.2}
          />

          {/* Sağ Ceza Sahası + Altıpas + Penaltı Noktası + D-Yayı */}
          <Rect x={w - pad - penW} y={penTop} width={penW} height={penH} fill="none" stroke="rgba(255,255,255,0.24)" strokeWidth={1.2} />
          <Rect x={w - pad - sixW} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={1.1} />
          <Circle cx={w - pad - penSpotDist} cy={midY} r={2} fill="rgba(255,255,255,0.45)" />
          <Path
            d={`M ${w - pad - penW} ${midY - 22} A 26 26 0 0 0 ${w - pad - penW} ${midY + 22}`}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={1.2}
          />

          {/* 4 Köşe Korner Yayları */}
          <Path d={`M ${pad + 10} ${pad} A 10 10 0 0 1 ${pad} ${pad + 10}`} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.1} />
          <Path d={`M ${w - pad - 10} ${pad} A 10 10 0 0 0 ${w - pad} ${pad + 10}`} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.1} />
          <Path d={`M ${pad + 10} ${h - pad} A 10 10 0 0 0 ${pad} ${h - pad - 10}`} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.1} />
          <Path d={`M ${w - pad - 10} ${h - pad} A 10 10 0 0 1 ${w - pad} ${h - pad - 10}`} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={1.1} />

          {/* Sol Kale File Kafesi */}
          <Rect
            x={0}
            y={goalTop}
            width={leftGoalFlash ? 7 : 5}
            height={goalH}
            fill={leftGoalFlash ? 'rgba(34,197,94,0.85)' : 'rgba(255,255,255,0.22)'}
            stroke={leftGoalFlash ? '#4ADE80' : 'rgba(255,255,255,0.65)'}
            strokeWidth={1.2}
          />
          {/* Sağ Kale File Kafesi */}
          <Rect
            x={w - (rightGoalFlash ? 7 : 5)}
            y={goalTop}
            width={rightGoalFlash ? 7 : 5}
            height={goalH}
            fill={rightGoalFlash ? 'rgba(34,197,94,0.85)' : 'rgba(255,255,255,0.22)'}
            stroke={rightGoalFlash ? '#4ADE80' : 'rgba(255,255,255,0.65)'}
            strokeWidth={1.2}
          />

          {/* Duran Top Hedef Çizgisi */}
          {isSetPieceArc && (
            <Line
              x1={sx(b.x)}
              y1={sy(b.y)}
              x2={sx(spTargetX)}
              y2={sy(spTargetY)}
              stroke="rgba(250,204,21,0.55)"
              strokeWidth={1.5}
              strokeDasharray="4,4"
            />
          )}

          {/* Top Şut / Pas İz Çizgisi */}
          {trailPoints !== '' && (
            <Polyline
              points={trailPoints}
              fill="none"
              stroke={b.isShot ? 'rgba(250,204,21,0.72)' : 'rgba(255,255,255,0.34)'}
              strokeWidth={b.isShot ? 3.2 : 1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </Svg>

        <Text style={[styles.sideTag, { left: 8 }]}>
          {flipped
            ? `${away.short} ${awayFormation} (${awayCount}) →`
            : `${home.short} ${homeFormation} (${homeCount}) →`}
        </Text>
        <Text style={[styles.sideTag, { right: 8 }]}>
          {flipped
            ? `← (${homeCount}) ${homeFormation} ${home.short}`
            : `← (${awayCount}) ${awayFormation} ${away.short}`}
        </Text>

        {/* Ev sahibi ajanlar (yön çentikli + taşıyıcı halkalı) */}
        {engine.homeAgents.slice(0, homeCount).map((p, i) => {
          const isCarrier = !halfTime && !done && b.owner?.side === 'home' && b.owner?.idx === i;
          const deg = facingDeg(p, true);
          return (
            <View
              key={`h${i}`}
              style={[
                styles.agentSlot,
                {
                  left: pxX(p.x, DOT + 6),
                  top: pxY(p.y, DOT + 6),
                },
              ]}
            >
              {isCarrier && <View style={[styles.carrierRing, { borderColor: colors.accent }]} />}
              <View
                style={[
                  styles.facingWrap,
                  { transform: [{ rotate: `${deg}deg` }] },
                ]}
              >
                <View style={[styles.facingPip, { backgroundColor: i === 0 ? '#F5C518' : hTrim }]} />
              </View>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: i === 0 ? '#F5C518' : hMain,
                    borderColor: isCarrier ? '#FFFFFF' : hTrim,
                    borderWidth: isCarrier ? 2.2 : 1.6,
                  },
                ]}
              >
                <Text style={[styles.dotNum, { color: i === 0 ? '#0F172A' : hNumColor }]}>{i + 1}</Text>
              </View>
            </View>
          );
        })}

        {/* Deplasman ajanlar (yön çentikli + taşıyıcı halkalı) */}
        {engine.awayAgents.slice(0, awayCount).map((p, i) => {
          const isCarrier = !halfTime && !done && b.owner?.side === 'away' && b.owner?.idx === i;
          const deg = facingDeg(p, false);
          return (
            <View
              key={`a${i}`}
              style={[
                styles.agentSlot,
                {
                  left: pxX(p.x, DOT + 6),
                  top: pxY(p.y, DOT + 6),
                },
              ]}
            >
              {isCarrier && <View style={[styles.carrierRing, { borderColor: colors.accent }]} />}
              <View
                style={[
                  styles.facingWrap,
                  { transform: [{ rotate: `${deg}deg` }] },
                ]}
              >
                <View style={[styles.facingPip, { backgroundColor: i === 0 ? '#93C5FD' : aTrim }]} />
              </View>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: i === 0 ? '#4C8DFF' : aMain,
                    borderColor: isCarrier ? '#FFFFFF' : aTrim,
                    borderWidth: isCarrier ? 2.2 : 1.6,
                  },
                ]}
              >
                <Text style={[styles.dotNum, { color: i === 0 ? '#FFFFFF' : aNumColor }]}>{i + 1}</Text>
              </View>
            </View>
          );
        })}

        {/* Havadan top gölgesi */}
        {b.z > 0.05 && (
          <View
            style={{
              position: 'absolute',
              width: 9,
              height: 4.5,
              borderRadius: 4.5,
              backgroundColor: 'rgba(0,0,0,0.52)',
              left: pxX(b.x, 9),
              top: pxY(b.y, 4.5) + 5 + Math.min(1, b.z) * 8,
            }}
          />
        )}

        {/* Top */}
        <View
          style={[
            styles.ball,
            b.isShot && { borderColor: '#FACC15', borderWidth: 1.8 },
            {
              width: ballSize,
              height: ballSize,
              borderRadius: ballSize / 2,
              left: pxX(b.x, ballSize),
              top: pxY(b.y, ballSize) - Math.min(1, b.z) * 7,
            },
          ]}
        />

        {/* Canlı Top Taşıyıcı / Önemli An Oyuncu Etiketi */}
        {showLabel && (
          <View
            style={[
              styles.nameTag,
              {
                left: clamp(sx(b.x) - 42, 6, Math.max(10, pitchW - 92)),
                top: clamp(sy(b.y) + 11, 18, PITCH_H - 22),
              },
            ]}
          >
            <Text style={styles.nameTagTxt} numberOfLines={1}>
              {shortName(activePlayerName)}
            </Text>
          </View>
        )}

        {/* VAR Ofsayt Çizgisi */}
        {engine.varLineX != null && !halfTime && (
          <View
            style={[
              styles.varOffsideLine,
              { left: clamp(sx(engine.varLineX), 12, Math.max(20, pitchW - 12)) },
            ]}
          />
        )}

        {/* Taktik / Önemli An Rozeti */}
        {engine.playBadge && !halfTime && !paused && !done && engine.mode !== 'goalCelebrate' && (
          <View style={styles.playBadge}>
            <Text style={styles.playBadgeTxt}>● {engine.playBadge}</Text>
          </View>
        )}

        {/* Sinematik Gol Kutlama Yayın Bandı */}
        {engine.mode === 'goalCelebrate' && !halfTime && !done && (
          <View
            style={[
              styles.goalOverlay,
              { borderColor: engine.goalFlash === 'home' ? hMain : aMain },
            ]}
          >
            <Text style={styles.goalOverlayTitle}>⚽ GOOOL!</Text>
            <Text style={styles.goalOverlaySub} numberOfLines={1}>
              {engine.bannerText}
            </Text>
          </View>
        )}

        {/* VAR İnceleme Overlay */}
        {engine.varOverlay !== 'none' && !halfTime && (
          <View
            style={[
              styles.varOverlay,
              engine.varOverlay === 'cancelled' && { borderColor: colors.red },
              engine.varOverlay === 'penGiven' && { borderColor: colors.accent },
            ]}
          >
            <Text
              style={[
                styles.varTitle,
                engine.varOverlay === 'cancelled' && { color: colors.red },
                engine.varOverlay === 'penGiven' && { color: colors.accent },
              ]}
            >
              {engine.varOverlay === 'checking'
                ? '📺 VAR KONTROLÜ · OFSAYT'
                : engine.varOverlay === 'cancelled'
                  ? '🚫 OFSAYT — GOL İPTAL'
                  : engine.varOverlay === 'penCheck'
                    ? '📺 VAR KONTROLÜ · PENALTI?'
                    : '⚪ VAR KARARI: PENALTI!'}
            </Text>
          </View>
        )}

        {/* Devre Arası veya Duraklatıldı Overlay */}
        {(halfTime || (paused && !done)) && (
          <View style={styles.pauseOverlay}>
            <View style={[styles.pauseBadge, halfTime && { borderColor: colors.yellow }]}>
              <Text style={[styles.pauseTitle, halfTime && { color: colors.yellow }]}>
                {halfTime ? 'DEVRE ARASI' : 'DURAKLATILDI'}
              </Text>
              <Text style={styles.pauseSub}>
                {halfTime
                  ? 'Taktik, konuşma veya değişiklik yapıp 2. yarıyı başlatabilirsin'
                  : 'Devam etmek için ▶ Devam tuşuna bas'}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Anlık Hücum Baskısı / Momentum Barı */}
      <View style={styles.momWrap}>
        <Text style={styles.momLbl}>
          {home.short} %{homePressurePct}
        </Text>
        <View style={styles.momTrack}>
          <View style={[styles.momFill, { width: `${homePressurePct}%`, backgroundColor: hBar }]} />
          <View style={[styles.momFill, { width: `${awayPressurePct}%`, backgroundColor: aBar }]} />
        </View>
        <Text style={styles.momLbl}>
          %{awayPressurePct} {away.short}
        </Text>
      </View>

      {/* Canlı Spiker / Durum Bandı */}
      <View style={[styles.banner, { borderColor: bColor === colors.muted ? colors.border : bColor }]}>
        <Text
          style={[styles.bannerTxt, { color: bColor, fontWeight: bColor === colors.muted ? '600' : '800' }]}
          numberOfLines={1}
        >
          {bText}
        </Text>
      </View>
    </View>
  );
}

const styles = makeStyles(() => ({
  wrap: { marginTop: space.sm, gap: 5 },
  pitch: {
    height: PITCH_H,
    backgroundColor: '#0D2317',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#244A34',
    overflow: 'hidden',
    position: 'relative',
  },
  stripesRow: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' },
  sideTag: {
    position: 'absolute',
    top: 5,
    fontSize: 9,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.62)',
    letterSpacing: 0.4,
  },
  agentSlot: {
    position: 'absolute',
    width: DOT + 6,
    height: DOT + 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carrierRing: {
    position: 'absolute',
    width: DOT + 6,
    height: DOT + 6,
    borderRadius: (DOT + 6) / 2,
    borderWidth: 1.5,
    opacity: 0.9,
  },
  facingWrap: {
    position: 'absolute',
    width: DOT + 4,
    height: DOT + 4,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  facingPip: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    marginRight: -1,
    opacity: 0.85,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotNum: { fontSize: 7.5, fontWeight: '900', includeFontPadding: false },
  ball: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#0F172A',
  },
  nameTag: {
    position: 'absolute',
    backgroundColor: 'rgba(7,12,18,0.82)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    maxWidth: 88,
  },
  nameTagTxt: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  varOffsideLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#EF4444',
    opacity: 0.85,
  },
  playBadge: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    backgroundColor: 'rgba(8,14,22,0.85)',
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.55)',
  },
  playBadgeTxt: { color: colors.accent, fontSize: 9.5, fontWeight: '900', letterSpacing: 0.6 },
  goalOverlay: {
    position: 'absolute',
    top: 26,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(6,16,12,0.92)',
    borderRadius: radius.md,
    borderWidth: 2,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  goalOverlayTitle: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  goalOverlaySub: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  varOverlay: {
    position: 'absolute',
    top: 24,
    alignSelf: 'center',
    backgroundColor: 'rgba(10,16,28,0.92)',
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.blue,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  varTitle: { color: colors.blue, fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  pauseOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(6,11,17,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  pauseBadge: {
    backgroundColor: 'rgba(11,17,24,0.94)',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    maxWidth: 260,
  },
  pauseTitle: { color: colors.accent, fontSize: 13, fontWeight: '900', letterSpacing: 1 },
  pauseSub: { color: colors.muted, fontSize: 10.5, textAlign: 'center', marginTop: 3 },
  momWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  momLbl: {
    color: colors.muted,
    fontSize: 9.5,
    fontWeight: '800',
    minWidth: 52,
    textAlign: 'center',
  },
  momTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
  },
  momFill: {
    height: '100%',
  },
  banner: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bannerTxt: { fontSize: 11, textAlign: 'center' },
}));
