import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KitColors, resolveMatchKits } from '../game/kits';
import { formatMinute } from '../game/simulate';
import { Match, MatchEvent, Team } from '../game/types';
import { colors, space, makeStyles } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Card, CardIcon, SectionTitle } from './ui';

/** Küçük futbol forması ikonu (maç skor tablosunda takım logosunun yanında gösterilir) */
export function KitIcon({ main, trim, size = 24 }: { main: string; trim: string; size?: number }) {
  const s = size / 24;
  return (
    <View style={{ width: 26 * s, height: 24 * s, alignItems: 'center', justifyContent: 'center' }}>
      {/* Sol ve sağ kol */}
      <View
        style={{
          position: 'absolute',
          top: 2 * s,
          left: 0,
          width: 7 * s,
          height: 8 * s,
          backgroundColor: main,
          borderColor: trim,
          borderWidth: 1.2 * s,
          borderTopLeftRadius: 3 * s,
          borderBottomLeftRadius: 2 * s,
          transform: [{ rotate: '24deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 2 * s,
          right: 0,
          width: 7 * s,
          height: 8 * s,
          backgroundColor: main,
          borderColor: trim,
          borderWidth: 1.2 * s,
          borderTopRightRadius: 3 * s,
          borderBottomRightRadius: 2 * s,
          transform: [{ rotate: '-24deg' }],
        }}
      />
      {/* Gövde */}
      <View
        style={{
          width: 15 * s,
          height: 20 * s,
          backgroundColor: main,
          borderColor: trim,
          borderWidth: 1.4 * s,
          borderTopLeftRadius: 3 * s,
          borderTopRightRadius: 3 * s,
          borderBottomLeftRadius: 2.5 * s,
          borderBottomRightRadius: 2.5 * s,
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        {/* Yaka */}
        <View
          style={{
            width: 7 * s,
            height: 3.2 * s,
            backgroundColor: trim,
            borderBottomLeftRadius: 4 * s,
            borderBottomRightRadius: 4 * s,
          }}
        />
        {/* Göğüs şeridi */}
        <View
          style={{
            width: '100%',
            height: 2.8 * s,
            backgroundColor: trim,
            marginTop: 4 * s,
            opacity: 0.85,
          }}
        />
      </View>
    </View>
  );
}

/** Skor başlığı: armalar + forma renkleri + skor */
export function ScoreHeader({
  match,
  home,
  away,
  label = 'MAÇ SONU',
  homeKit,
  awayKit,
}: {
  match: Pick<Match, 'homeGoals' | 'awayGoals' | 'penaltyScore'>;
  home: Team;
  away: Team;
  label?: string;
  homeKit?: KitColors;
  awayKit?: KitColors;
}) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.scoreRow}>
        <View style={styles.teamCol}>
          <View style={styles.badgeKitRow}>
            <TeamBadge team={home} size={52} />
            {homeKit && <KitIcon main={homeKit.main} trim={homeKit.trim} size={23} />}
          </View>
          <Text style={styles.teamName} numberOfLines={2}>{home.name}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.score}>
            {match.homeGoals} <Text style={{ color: colors.faint }}>-</Text> {match.awayGoals}
          </Text>
          {match.penaltyScore && (
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '800', marginTop: 2 }}>
              Penaltılar: {match.penaltyScore}
            </Text>
          )}
        </View>
        <View style={styles.teamCol}>
          <View style={styles.badgeKitRow}>
            {awayKit && <KitIcon main={awayKit.main} trim={awayKit.trim} size={23} />}
            <TeamBadge team={away} size={52} />
          </View>
          <Text style={styles.teamName} numberOfLines={2}>{away.name}</Text>
        </View>
      </View>
    </Card>
  );
}

function EventLine({ e, align }: { e: MatchEvent; align: 'left' | 'right' }) {
  let icon: React.ReactNode;
  let text: React.ReactNode;

  if (e.type === 'goal') {
    icon = <Text style={{ fontSize: 12 }}>⚽</Text>;
    const suffix = e.ownGoal ? ' (K.K.)' : e.penalty ? ' (P)' : '';
    text = (
      <>
        {e.playerName}
        <Text style={{ color: colors.muted }}>{suffix}</Text>
        {e.assistPlayerName ? <Text style={{ color: colors.faint }}> · {e.assistPlayerName}</Text> : null}
      </>
    );
  } else if (e.type === 'injury') {
    icon = <Text style={{ fontSize: 11, color: '#FF9F43', fontWeight: '800' }}>✚</Text>;
    text = (
      <>
        {e.playerName}
        {e.weeks ? <Text style={{ color: colors.muted }}> ({e.weeks} hf)</Text> : null}
      </>
    );
  } else if (e.type === 'sub') {
    icon = <Text style={{ fontSize: 11, color: colors.accent, fontWeight: '800' }}>⇄</Text>;
    text = (
      <>
        {e.playerName}
        {e.outPlayerName ? <Text style={{ color: colors.faint }}> ({e.outPlayerName})</Text> : null}
      </>
    );
  } else if (e.type === 'yellow' || e.type === 'red' || e.type === 'secondYellow') {
    icon = <CardIcon type={e.type} />;
    const suffix = e.type === 'secondYellow' ? ' (2. sarı)' : '';
    text = (
      <>
        {e.playerName}
        <Text style={{ color: colors.muted }}>{suffix}</Text>
      </>
    );
  } else {
    return null;
  }

  return (
    <View style={[styles.eventLine, align === 'right' && { flexDirection: 'row-reverse' }]}>
      {icon}
      <Text style={styles.minute}>{formatMinute(e)}</Text>
      <Text style={[styles.player, align === 'right' && { textAlign: 'right' }]} numberOfLines={2}>
        {text}
      </Text>
    </View>
  );
}

function TwoColumn({ events, match, empty }: { events: MatchEvent[]; match: Match; empty: string }) {
  const sorted = [...events].sort((a, b) => a.minute - b.minute || (a.extra ?? 0) - (b.extra ?? 0));
  const homeEv = sorted.filter((e) => e.teamId === match.homeId);
  const awayEv = sorted.filter((e) => e.teamId === match.awayId);
  if (!sorted.length) return <Text style={styles.empty}>{empty}</Text>;
  return (
    <View style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ flex: 1, gap: 8 }}>
        {homeEv.map((e, i) => <EventLine key={i} e={e} align="left" />)}
      </View>
      <View style={styles.divider} />
      <View style={{ flex: 1, gap: 8 }}>
        {awayEv.map((e, i) => <EventLine key={i} e={e} align="right" />)}
      </View>
    </View>
  );
}

/** Maç sonu detayı: skor, goller, sarı ve kırmızı kartlar, sakatlıklar, değişiklikler */
export function MatchDetail({ match, home, away }: { match: Match; home: Team; away: Team }) {
  const goals = match.events.filter((e) => e.type === 'goal');
  const yellows = match.events.filter((e) => e.type === 'yellow');
  const reds = match.events.filter((e) => e.type === 'red' || e.type === 'secondYellow');
  const injuries = match.events.filter((e) => e.type === 'injury');
  const subs = match.events.filter((e) => e.type === 'sub');

  const { homeKit, awayKit } = resolveMatchKits(home, away);

  return (
    <View>
      <ScoreHeader match={match} home={home} away={away} homeKit={homeKit} awayKit={awayKit} />

      {match.manOfTheMatch && (
        <View style={styles.motmBar}>
          <Text style={styles.motmTxt}>
            ⭐ Maçın Adamı: <Text style={{ color: colors.text, fontWeight: '800' }}>{match.manOfTheMatch.playerName}</Text>{' '}
            <Text style={{ color: colors.accent, fontWeight: '800' }}>({match.manOfTheMatch.rating.toFixed(1)})</Text>
          </Text>
        </View>
      )}

      {match.stats && (
        <>
          <SectionTitle>Maç İstatistikleri</SectionTitle>
          <Card style={{ gap: 10 }}>
            <StatBar label="Topla Oynama" left={`%${match.stats.homePossession}`} right={`%${100 - match.stats.homePossession}`} ratio={match.stats.homePossession / 100} />
            <StatBar label="Toplam Şut" left={`${match.stats.homeShots}`} right={`${match.stats.awayShots}`} ratio={match.stats.homeShots / Math.max(1, match.stats.homeShots + match.stats.awayShots)} />
            <StatBar label="İsabetli Şut" left={`${match.stats.homeShotsOnTarget}`} right={`${match.stats.awayShotsOnTarget}`} ratio={match.stats.homeShotsOnTarget / Math.max(1, match.stats.homeShotsOnTarget + match.stats.awayShotsOnTarget)} />
            <StatBar label="Gol Beklentisi (xG)" left={match.stats.homeXg.toFixed(2)} right={match.stats.awayXg.toFixed(2)} ratio={match.stats.homeXg / Math.max(0.01, match.stats.homeXg + match.stats.awayXg)} />
          </Card>
        </>
      )}

      <SectionTitle>Goller</SectionTitle>
      <Card>
        <TwoColumn events={goals} match={match} empty="Gol yok" />
      </Card>

      <SectionTitle>Sarı Kartlar</SectionTitle>
      <Card>
        <TwoColumn events={yellows} match={match} empty="Sarı kart yok" />
      </Card>

      {reds.length > 0 && (
        <>
          <SectionTitle>Kırmızı Kartlar</SectionTitle>
          <Card>
            <TwoColumn events={reds} match={match} empty="" />
          </Card>
        </>
      )}

      {injuries.length > 0 && (
        <>
          <SectionTitle>Sakatlıklar</SectionTitle>
          <Card>
            <TwoColumn events={injuries} match={match} empty="" />
          </Card>
        </>
      )}

      {subs.length > 0 && (
        <>
          <SectionTitle>Oyuncu Değişiklikleri</SectionTitle>
          <Card>
            <TwoColumn events={subs} match={match} empty="" />
          </Card>
        </>
      )}
    </View>
  );
}

const styles = makeStyles(() => ({
  label: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginBottom: space.md },
  scoreRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  teamCol: { flex: 1, alignItems: 'center', gap: 8 },
  badgeKitRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  teamName: { color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  score: { color: colors.text, fontSize: 44, fontWeight: '800', paddingHorizontal: space.md, fontVariant: ['tabular-nums'] },
  eventLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  minute: { color: colors.muted, fontSize: 12, fontWeight: '700', minWidth: 34, textAlign: 'center', fontVariant: ['tabular-nums'] },
  player: { color: colors.text, fontSize: 12, flexShrink: 1 },
  divider: { width: 1, backgroundColor: colors.border },
  empty: { color: colors.faint, fontSize: 13, textAlign: 'center' },
  motmBar: {
    marginTop: space.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.accentDim,
    paddingVertical: 9,
    paddingHorizontal: space.md,
    alignItems: 'center',
  },
  motmTxt: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  statBarRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  statBarVal: { color: colors.text, fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 38 },
  statBarLbl: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  barTrack: { flexDirection: 'row', height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.border },
}));

function StatBar({ label, left, right, ratio }: { label: string; left: string; right: string; ratio: number }) {
  const pct = Math.max(0.05, Math.min(0.95, ratio));
  return (
    <View>
      <View style={styles.statBarRow}>
        <Text style={styles.statBarVal}>{left}</Text>
        <Text style={styles.statBarLbl}>{label}</Text>
        <Text style={[styles.statBarVal, { textAlign: 'right' }]}>{right}</Text>
      </View>
      <View style={styles.barTrack}>
        <View style={{ flex: pct, backgroundColor: colors.accent }} />
        <View style={{ flex: 1 - pct, backgroundColor: colors.blue }} />
      </View>
    </View>
  );
}
