import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TeamBadge } from '../components/TeamBadge';
import { Button, Card } from '../components/ui';
import { aiFormation } from '../game/lineup';
import { aiTactic, getTactic } from '../game/tactics';
import {
  evaluateTeamTalk,
  getMatchTalkOptions,
  getWeeklyPressQuestion,
  MatchTalkChoice,
  PressOption,
  TalkReaction,
} from '../game/pressAndTalk';
import { GameState, Match, TeamTalk } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

/**
 * Maç günü akışı:
 * 1) Basın Toplantısı (muhabir sorusu -> 3 cevap)
 * 2) Soyunma Odası Konuşması (oyuncuların canlı tepkisi -> Sahaya Çık!)
 */
export function PreMatchScreen({
  game,
  match,
  title,
  onStartMatch,
  onCancel,
}: {
  game: GameState;
  match: Match;
  title: string;
  onStartMatch: (pressOpt?: PressOption, talk?: TeamTalk, talkMorale?: number) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<'press' | 'talk'>('press');
  const [chosenPress, setChosenPress] = useState<PressOption | undefined>(undefined);
  const [chosenTalkId, setChosenTalkId] = useState<string | null>(null);
  const [chosenTalk, setChosenTalk] = useState<TeamTalk | undefined>(undefined);
  const [reaction, setReaction] = useState<TalkReaction | null>(null);

  const team = (id: string) => game.teams.find((t) => t.id === id)!;
  const home = team(match.homeId);
  const away = team(match.awayId);
  const opp = home.id === game.userTeamId ? away : home;
  const h2hRec = game.h2h?.[opp.id];
  const oppDanger = useMemo(() => {
    const oppPlayers = game.players.filter((p) => p.teamId === opp.id && p.pos !== 'KL');
    return oppPlayers.sort((a, b) => b.goals - a.goals || b.rating - a.rating)[0];
  }, [game.players, opp.id]);
  const oppForm = aiFormation(opp.id);
  const oppTac = getTactic(aiTactic(opp.id, opp.baseStrength)).name;
  const pressQ = useMemo(() => getWeeklyPressQuestion(game, match), [game, match]);
  const talkChoices = useMemo(() => getMatchTalkOptions(game, match), [game, match]);

  const handlePressPick = (opt: PressOption) => {
    setChosenPress(opt);
    setStep('talk');
  };

  const handleTalkPick = (choice: MatchTalkChoice) => {
    setChosenTalkId(choice.id);
    setChosenTalk(choice.tone);
    setReaction(evaluateTeamTalk(game, choice.tone, match));
  };

  const handleKickoff = () => {
    const talkMorale = reaction ? Math.round((reaction.motivated - reaction.nervous) * 0.8) : 0;
    onStartMatch(chosenPress, chosenTalk, talkMorale);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>MAÇ GÜNÜ · {title.toUpperCase()}</Text>
          <Text style={styles.stepTitle}>
            {step === 'press' ? '1 / 2 · Basın Toplantısı' : '2 / 2 · Soyunma Odası'}
          </Text>
        </View>
        <Pressable onPress={onCancel} style={styles.closeBtn}>
          <Text style={styles.closeTxt}>Geri</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 30 }}>
        {/* Maç Özeti + Önem Rozeti */}
        <Card style={{ gap: space.sm }}>
          <View style={styles.badgePill}>
            <Text style={styles.badgeTxt}>{pressQ.importanceBadge}</Text>
          </View>
          <View style={styles.matchRow}>
            <View style={styles.side}>
              <TeamBadge team={home} size={40} />
              <Text style={styles.teamName} numberOfLines={2}>{home.name}</Text>
            </View>
            <Text style={styles.vs}>vs</Text>
            <View style={styles.side}>
              <TeamBadge team={away} size={40} />
              <Text style={styles.teamName} numberOfLines={2}>{away.name}</Text>
            </View>
          </View>
          {/* Maç Öncesi Rakip Raporu & Kafa Kafaya (H2H) */}
          <View style={styles.scoutBox}>
            <Text style={styles.scoutLine}>
              📋 Rakip: <Text style={{ color: colors.text, fontWeight: '700' }}>{oppForm} · {oppTac}</Text>
              {'  ·  '}
              {h2hRec
                ? `H2H: ${h2hRec.w}G ${h2hRec.d}B ${h2hRec.l}M`
                : 'H2H: İlk karşılaşma'}
            </Text>
            {oppDanger && (
              <Text style={[styles.scoutLine, { color: colors.yellow }]}>
                ⚠️ Dikkat: {oppDanger.name} (Güç {oppDanger.rating}
                {oppDanger.goals > 0 ? ` · ${oppDanger.goals} gol` : ''})
              </Text>
            )}
          </View>
        </Card>

        {step === 'press' ? (
          <Card style={{ gap: space.md }}>
            <Text style={styles.who}>🎙️ {pressQ.journalist}</Text>
            <Text style={styles.question}>“{pressQ.question}”</Text>
            <View style={{ gap: 8 }}>
              {pressQ.options.map((opt) => (
                <Pressable key={opt.id} onPress={() => handlePressPick(opt)} style={styles.optBtn}>
                  <Text style={styles.optTxt}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>
            <Button title="Basın Toplantısını Atla →" variant="ghost" onPress={() => setStep('talk')} />
          </Card>
        ) : (
          <>
            {chosenPress && (
              <View style={styles.headlineBox}>
                <Text style={styles.headlineTxt}>📰 {chosenPress.headline}</Text>
              </View>
            )}

            <Card style={{ gap: space.md }}>
              <Text style={styles.who}>🏟️ Soyunma Odası Konuşması</Text>
              <Text style={styles.sub}>
                Maç öncesi oyuncularına ne söylemek istersin? Tepkileri rakibin gücüne ve takımın moraline göre değişir.
              </Text>

              <View style={{ gap: 8 }}>
                {talkChoices.map((tk) => {
                  const active = chosenTalkId === tk.id;
                  return (
                    <Pressable
                      key={tk.id}
                      disabled={!!chosenTalkId}
                      onPress={() => handleTalkPick(tk)}
                      style={[
                        styles.optBtn,
                        active && { borderColor: colors.accent, backgroundColor: colors.accentBg },
                        !!chosenTalkId && !active && { opacity: 0.45 },
                      ]}
                    >
                      <Text style={[styles.optTitle, active && { color: colors.accent }]}>{tk.title}</Text>
                      <Text style={styles.optTxt}>“{tk.speech}”</Text>
                      <Text style={styles.optSub}>{tk.effectHint}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {reaction && (
                <View style={styles.reactionBox}>
                  <Text style={styles.reactSummary}>{reaction.summary}</Text>
                  <Text style={styles.reactQuote}>{reaction.quote}</Text>
                </View>
              )}
            </Card>

            <Button
              title={reaction ? '⚽ Sahaya Çık ve Maçı Başlat' : 'Konuşma Yapmadan Sahaya Çık'}
              variant={reaction ? 'primary' : 'ghost'}
              onPress={handleKickoff}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = makeStyles(() => ({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  stepTitle: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 2 },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  matchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  badgePill: {
    alignSelf: 'center',
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeTxt: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  side: { flex: 1, alignItems: 'center', gap: 6 },
  teamName: { color: colors.text, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  vs: { color: colors.faint, fontSize: 14, fontWeight: '800', paddingHorizontal: space.sm },
  who: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  question: { color: colors.text, fontSize: 15, fontWeight: '600', fontStyle: 'italic', lineHeight: 22 },
  sub: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  optBtn: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
  },
  optTxt: { color: colors.text, fontSize: 13, lineHeight: 18 },
  optTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  optSub: { color: colors.muted, fontSize: 11 },
  headlineBox: {
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.md,
    padding: space.md,
  },
  headlineTxt: { color: colors.accent, fontSize: 12, fontWeight: '700', lineHeight: 17 },
  reactionBox: {
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  reactSummary: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  reactQuote: { color: colors.text, fontSize: 12, fontStyle: 'italic' },
  scoutBox: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 3,
  },
  scoutLine: { color: colors.muted, fontSize: 11, textAlign: 'center' },
}));
