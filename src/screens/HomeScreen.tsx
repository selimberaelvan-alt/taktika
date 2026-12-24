import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CareerMuseumModal } from '../components/CareerMuseumModal';
import { ClubModal, ClubTab } from '../components/ClubModal';
import { EditorModal } from '../components/EditorModal';
import { InboxModal } from '../components/InboxModal';
import { ManagerAvatar } from '../components/ManagerAvatar';
import { ClubIcon, InboxIcon, TrophyIcon } from '../components/NavIcons';
import { SaveSlotsModal } from '../components/SaveSlotsModal';
import { TeamBadge } from '../components/TeamBadge';
import { Button, Card, SectionTitle } from '../components/ui';
import { getLeague } from '../data/teams';
import { monthForWeek } from '../game/academy';
import { evaluateSeason } from '../game/career';
import { getPendingUserDomesticCupMatch } from '../game/domesticCup';
import { getPendingUserEuroMatch } from '../game/europe';
import { activeSponsorList } from '../game/facilities';
import { formatMoney } from '../game/finance';
import { formationLabel, resolveLineup } from '../game/lineup';
import { getPendingUserPlayoffMatch } from '../game/playoff';
import { SaveSlot } from '../game/storage';
import { computeTable } from '../game/table';
import { getTactic } from '../game/tactics';
import { isDeadlineDayWeek, MeetingTone } from '../game/fmDepth';
import { TaktikaNamePack } from '../game/namePack';
import { Facilities, GameState, Match, SponsorDeal } from '../game/types';
import { colors, makeStyles, radius, space, ThemeMode } from '../theme';

interface Props {
  game: GameState;
  activeSlot: SaveSlot;
  onPlay: (kind: 'league' | 'euro' | 'cup' | 'superCup' | 'playoff' | 'friendly') => void;
  onQuickSim: (kind: 'league' | 'euro' | 'cup' | 'superCup' | 'playoff' | 'friendly') => void;
  onSkipPreSeason: () => void;
  onFastForward: (weeks: number) => void;
  onOpenMatch: (m: Match) => void;
  onOpenTransfers: () => void;
  onOpenSquad: () => void;
  onUpgradeFacility: (key: keyof Facilities, cost: number, weeks: number) => void;
  onSelectSponsor: (deal: SponsorDeal) => void;
  onRequestFunds: () => void;
  onShiftBudget: (deltaMoney: number) => void;
  onAcceptMidSeasonJob: (teamId: string) => void;
  onRejectMidSeasonJob: () => void;
  onSelectSlot: (slot: SaveSlot) => void;
  onDeleteSlot: (slot: SaveSlot) => void;
  onNewSeason: (newTeamId?: string) => void;
  onNewCareer: () => void;
  onOpenMainMenu: () => void;
  onRenamePlayer: (playerId: string, newName: string) => void;
  onRenameTeam: (teamId: string, newName: string, newShort: string) => void;
  onImportNamePack: (pack: TaktikaNamePack) => { teamsUpdated: number; playersUpdated: number };
  onTeamMeeting: (tone: MeetingTone) => void;
  onUpdateSettings: (s: { haptics: boolean; defaultSpeed: 'normal' | 'fast' }) => void;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
}

export function HomeScreen({
  game,
  activeSlot,
  onPlay,
  onQuickSim,
  onSkipPreSeason,
  onFastForward,
  onOpenMatch,
  onOpenTransfers,
  onOpenSquad,
  onUpgradeFacility,
  onSelectSponsor,
  onRequestFunds,
  onShiftBudget,
  onAcceptMidSeasonJob,
  onRejectMidSeasonJob,
  onSelectSlot,
  onDeleteSlot,
  onNewSeason,
  onNewCareer,
  onOpenMainMenu,
  onRenamePlayer,
  onRenameTeam,
  onImportNamePack,
  onTeamMeeting,
  onUpdateSettings,
  themeMode,
  onToggleTheme,
}: Props) {
  const [museumOpen, setMuseumOpen] = useState(false);
  const [clubOpen, setClubOpen] = useState(false);
  const [clubTab, setClubTab] = useState<ClubTab>('facilities');
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const openClub = (t: ClubTab) => {
    setClubTab(t);
    setClubOpen(true);
  };

  const team = (id: string) => game.teams.find((t) => t.id === id)!;
  const me = team(game.userTeamId);
  const table = useMemo(() => computeTable(game), [game]);
  const myPos = table.findIndex((r) => r.teamId === me.id) + 1;
  const myRow = table[myPos - 1];
  const nextPlayoff = getPendingUserPlayoffMatch(game);
  const seasonOver = game.currentWeek > game.totalWeeks && !nextPlayoff;

  const xi = useMemo(
    () => resolveLineup(game.players, me.id, game.lineup, game.formation),
    [game.players, me.id, game.lineup, game.formation],
  );

  const nextFriendly =
    game.currentWeek === 1 ? (game.preSeasonMatches ?? []).find((m) => !m.played) ?? null : null;
  const nextSuperCup =
    game.superCup &&
    !game.superCup.played &&
    (game.superCup.homeId === me.id || game.superCup.awayId === me.id)
      ? game.superCup
      : null;
  const nextCup = getPendingUserDomesticCupMatch(game);
  const nextEuro = getPendingUserEuroMatch(game);
  const nextEuroCup = nextEuro ? (game.euroCups ?? []).find((c) => c.id === nextEuro.cupId) : null;
  const nextMatch = game.matches.find(
    (m) => m.week === game.currentWeek && (m.homeId === me.id || m.awayId === me.id),
  );
  const curMonth = monthForWeek(game.currentWeek, game.totalWeeks);

  const lastMatch = [...game.matches]
    .filter((m) => m.played && (m.homeId === me.id || m.awayId === me.id))
    .sort((a, b) => b.week - a.week)[0];

  const suspended = game.players.filter((p) => p.teamId === me.id && p.suspended > 0);
  const injured = game.players.filter((p) => p.teamId === me.id && p.injured > 0);
  const tiredXI = xi.filter((p) => (p.stamina ?? 100) < 60);
  const incomingCount = (game.incomingOffers ?? []).filter((o) => o.status === 'active').length;

  const seasonEval = useMemo(() => (seasonOver ? evaluateSeason(game) : null), [seasonOver, game]);
  const midSeasonFired = !seasonOver && (game.boardTrust ?? 72) <= 15;

  const confirmNewCareer = () =>
    Alert.alert('Yeni Kariyer', 'Mevcut kayıt silinecek. Emin misin?', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil ve Başla', style: 'destructive', onPress: onNewCareer },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
      <View style={styles.top}>
        <Pressable onPress={() => setQuickMenuOpen(true)} hitSlop={6}>
          <TeamBadge team={me} size={46} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.teamName} numberOfLines={1}>{me.name}</Text>
          <Text style={styles.meta}>
            {getLeague(game.leagueId).name}
            {(game.division ?? 1) === 2 ? ' · 2. Lig' : ''} · {curMonth} · Hedef: İlk {game.boardTarget}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable onPress={() => setInboxOpen(true)} style={styles.museumBtn}>
            <InboxIcon size={17} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => openClub('facilities')} style={styles.museumBtn}>
            <ClubIcon size={17} color={colors.accent} />
          </Pressable>
          <Pressable onPress={() => setMuseumOpen(true)} style={styles.museumBtn}>
            <TrophyIcon size={17} color={colors.yellow} />
          </Pressable>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat label="SIRA" value={`${myPos}.`} />
        <Stat label="PUAN" value={`${myRow?.points ?? 0}`} />
        <Stat label="BÜTÇE" value={formatMoney(game.money)} accent onPress={() => openClub('budget')} />
        <Stat label="HAFTA" value={`${Math.min(game.currentWeek, game.totalWeeks)}/${game.totalWeeks}`} />
      </View>

      {!seasonOver && isDeadlineDayWeek(game.currentWeek) && (
        <Pressable
          onPress={onOpenTransfers}
          style={[styles.offerBanner, { borderColor: colors.yellow, backgroundColor: colors.warningBg }]}
        >
          <Text style={[styles.offerBannerTxt, { color: colors.yellow, fontSize: 12 }]}>
            TRANSFER SON GÜNÜ (DEADLINE DAY) · Son dakika fırsatları için Transfer ekranına git ›
          </Text>
        </Pressable>
      )}

      {game.boardWarning && !seasonOver && (
        <Pressable onPress={() => openClub('board')} style={[styles.offerBanner, { borderColor: colors.red, backgroundColor: colors.dangerBg }]}>
          <Text style={[styles.offerBannerTxt, { color: colors.red, fontSize: 12 }]}>{game.boardWarning}</Text>
        </Pressable>
      )}

      {activeSponsorList(game).length < 3 && !seasonOver && (
        <Pressable onPress={() => openClub('sponsor')} style={[styles.offerBanner, { borderColor: colors.yellow }]}>
          <Text style={styles.offerBannerTxt}>
            💼 Sponsorluk: {activeSponsorList(game).length}/3 aktif (Göğüs · Stat · Şort)
          </Text>
          <Text style={[styles.link, { color: colors.yellow }]}>İmzala ›</Text>
        </Pressable>
      )}

      {!seasonOver &&
        game.currentWeek >= Math.floor(game.totalWeeks * 0.35) &&
        (() => {
          const expCount = game.players.filter(
            (p) => p.teamId === me.id && p.contractYears === 1 && p.rating >= 70 && !p.loanFromTeamId,
          ).length;
          if (expCount === 0) return null;
          return (
            <Pressable onPress={onOpenSquad} style={[styles.offerBanner, { borderColor: colors.yellow }]}>
              <Text style={styles.offerBannerTxt}>
                📄 {expCount} önemli oyuncunun sözleşmesi bitiyor — Bosman öncesi yenile!
              </Text>
              <Text style={[styles.link, { color: colors.yellow }]}>Kadro ›</Text>
            </Pressable>
          );
        })()}

      {incomingCount > 0 && (
        <Pressable onPress={onOpenTransfers} style={styles.offerBanner}>
          <Text style={styles.offerBannerTxt}>
            📩 Oyuncularına {incomingCount} yeni transfer teklifi var!
          </Text>
          <Text style={styles.link}>İncele ›</Text>
        </Pressable>
      )}

      {game.midSeasonOffer && !seasonOver && !midSeasonFired && (
        <Card style={{ marginTop: space.md, borderColor: colors.accent, gap: space.sm }}>
          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
            💼 TEKNİK DİREKTÖRLÜK TEKLİFİ
          </Text>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
            {game.midSeasonOffer.reason}
          </Text>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button title="Kabul Et & Geç" onPress={() => onAcceptMidSeasonJob(game.midSeasonOffer!.teamId)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Reddet" variant="ghost" onPress={onRejectMidSeasonJob} />
            </View>
          </View>
        </Card>
      )}

      {midSeasonFired ? (
        <>
          <SectionTitle>Görevine Son Verildi</SectionTitle>
          <Card style={{ gap: space.sm, borderColor: colors.red }}>
            <Text style={{ color: colors.red, fontSize: 15, fontWeight: '800' }}>
              ❌ Yönetim güveni tükendi (% {game.boardTrust}) ve görevinden alındın!
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              Kariyerine devam etmek için aşağıdaki kulüplerden birinin başına geç:
            </Text>
            {game.teams
              .filter((t) => t.leagueId === game.leagueId && (t.division ?? 1) === 1 && t.id !== me.id)
              .sort((a, b) => a.baseStrength - b.baseStrength)
              .slice(0, 3)
              .map((jt) => (
                <Pressable key={jt.id} onPress={() => onAcceptMidSeasonJob(jt.id)} style={styles.jobRow}>
                  <TeamBadge team={jt} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.jobName}>{jt.name}</Text>
                    <Text style={styles.jobDesc}>Acil teknik direktör arıyor</Text>
                  </View>
                  <Text style={styles.link}>Geç ›</Text>
                </Pressable>
              ))}
          </Card>
        </>
      ) : nextPlayoff ? (
        <>
          <SectionTitle>🏟️ Yükselme Play-Off Heyecanı!</SectionTitle>
          <Card style={{ borderColor: colors.yellow }}>
            <Text style={[styles.cupTag, { color: colors.yellow }]}>{nextPlayoff.roundName?.toUpperCase()}</Text>
            <View style={styles.fixture}>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextPlayoff.homeId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextPlayoff.homeId).name}</Text>
              </View>
              <Text style={styles.vs}>vs</Text>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextPlayoff.awayId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextPlayoff.awayId).name}</Text>
              </View>
            </View>
            <Text style={styles.venue}>
              Tek Maç · Kazanan 1. Lig Yolunda İlerler · {formationLabel(xi)}
            </Text>
            <View style={{ marginTop: space.lg, gap: space.sm }}>
              <Button title="Play-Off Maçını Oyna" onPress={() => onPlay('playoff')} />
              <Button title="Hızlı Simüle (Oto Değişiklik)" variant="ghost" onPress={() => onQuickSim('playoff')} />
            </View>
          </Card>
        </>
      ) : nextFriendly ? (
        <>
          <SectionTitle>⚽ Sezon Öncesi Hazırlık Kampı</SectionTitle>
          <Card style={{ borderColor: colors.blue }}>
            <Text style={[styles.cupTag, { color: colors.blue }]}>{nextFriendly.roundName?.toUpperCase()}</Text>
            <View style={styles.fixture}>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextFriendly.homeId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextFriendly.homeId).name}</Text>
              </View>
              <Text style={styles.vs}>vs</Text>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextFriendly.awayId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextFriendly.awayId).name}</Text>
              </View>
            </View>
            <Text style={styles.venue}>
              Dostluk Maçı (+2 Takım Uyumu) · {formationLabel(xi)} · {getTactic(game.tactic).name}
            </Text>
            <View style={{ marginTop: space.lg, gap: space.sm }}>
              <Button title="Hazırlık Maçını Oyna" onPress={() => onPlay('friendly')} />
              <Button title="Hızlı Simüle" variant="ghost" onPress={() => onQuickSim('friendly')} />
              <Button title="Hazırlık Kampını Atla (Sezona Başla)" variant="ghost" onPress={onSkipPreSeason} />
            </View>
          </Card>
        </>
      ) : nextSuperCup ? (
        <>
          <SectionTitle>🏆 Sezon Açılışı · Süper Kupa Finali</SectionTitle>
          <Card style={{ borderColor: colors.yellow }}>
            <Text style={[styles.cupTag, { color: colors.yellow }]}>SÜPER KUPA FİNALİ</Text>
            <View style={styles.fixture}>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextSuperCup.homeId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextSuperCup.homeId).name}</Text>
              </View>
              <Text style={styles.vs}>vs</Text>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextSuperCup.awayId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextSuperCup.awayId).name}</Text>
              </View>
            </View>
            <Text style={styles.venue}>
              Tek Maç Final · {formationLabel(xi)} · {getTactic(game.tactic).name}
            </Text>
            <View style={{ marginTop: space.lg, gap: space.sm }}>
              <Button title="Süper Kupa Finalini Oyna" onPress={() => onPlay('superCup')} />
              <Button title="Hızlı Simüle (Oto Değişiklik)" variant="ghost" onPress={() => onQuickSim('superCup')} />
            </View>
          </Card>
        </>
      ) : nextCup ? (
        <>
          <SectionTitle>Kupa Gecesi · {game.domesticCup?.name}</SectionTitle>
          <Card style={{ borderColor: colors.blue }}>
            <Text style={[styles.cupTag, { color: colors.blue }]}>{nextCup.roundName?.toUpperCase()}</Text>
            <View style={styles.fixture}>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextCup.homeId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextCup.homeId).name}</Text>
              </View>
              <Text style={styles.vs}>vs</Text>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextCup.awayId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextCup.awayId).name}</Text>
              </View>
            </View>
            <Text style={styles.venue}>
              Tek Maç Eleme · {formationLabel(xi)} · {getTactic(game.tactic).name}
            </Text>
            <View style={{ marginTop: space.lg, gap: space.sm }}>
              <Button title="Kupa Maçını Oyna" onPress={() => onPlay('cup')} />
              <Button title="Hızlı Simüle (Oto Değişiklik)" variant="ghost" onPress={() => onQuickSim('cup')} />
            </View>
          </Card>
        </>
      ) : nextEuro && nextEuroCup ? (
        <>
          <SectionTitle>Avrupa Gecesi · {nextEuroCup.name}</SectionTitle>
          <Card style={{ borderColor: colors.accentDim }}>
            <Text style={styles.cupTag}>{nextEuro.roundName?.toUpperCase()}</Text>
            <View style={styles.fixture}>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextEuro.homeId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextEuro.homeId).name}</Text>
              </View>
              <Text style={styles.vs}>vs</Text>
              <View style={styles.fixTeam}>
                <TeamBadge team={team(nextEuro.awayId)} size={52} />
                <Text style={styles.fixName} numberOfLines={2}>{team(nextEuro.awayId).name}</Text>
              </View>
            </View>
            <Text style={styles.venue}>
              Tek Maç Eleme · {formationLabel(xi)} · {getTactic(game.tactic).name}
            </Text>
            <View style={{ marginTop: space.lg, gap: space.sm }}>
              <Button title="Avrupa Maçını Oyna" onPress={() => onPlay('euro')} />
              <Button title="Hızlı Simüle (Oto Değişiklik)" variant="ghost" onPress={() => onQuickSim('euro')} />
            </View>
          </Card>
        </>
      ) : seasonOver && seasonEval ? (
        <>
          <SectionTitle>Sezon Sonu Raporu</SectionTitle>
          <Card style={{ gap: space.sm }}>
            <View style={{ alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Text style={{ color: colors.muted, fontSize: 11, letterSpacing: 1.5, fontWeight: '800' }}>ŞAMPİYON</Text>
              <TeamBadge team={team(table[0].teamId)} size={56} />
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>{seasonEval.record.championName}</Text>
            </View>

            <View style={[styles.boardBox, { borderColor: seasonEval.fired ? colors.red : seasonEval.metTarget ? colors.accentDim : colors.yellow }]}>
              <Text style={{ color: seasonEval.fired ? colors.red : seasonEval.metTarget ? colors.accent : colors.yellow, fontWeight: '800', fontSize: 13 }}>
                {seasonEval.fired
                  ? '❌ Yönetim Seni Görevden Aldı!'
                  : seasonEval.metTarget
                    ? `✅ Yönetim Hedefi Başarıldı (${myPos}. / Hedef: İlk ${game.boardTarget})`
                    : `⚠️ Hedef Kaçtı ama Güven Devam Ediyor (${myPos}. / Hedef: İlk ${game.boardTarget})`}
              </Text>
            </View>

            <Text style={styles.awardLine}>⚽ Lig Gol Kralı: <Text style={styles.awardVal}>{seasonEval.record.topScorer}</Text></Text>
            <Text style={styles.awardLine}>⭐ Ligin Oyuncusu: <Text style={styles.awardVal}>{seasonEval.record.playerOfSeason}</Text></Text>
            {(() => {
              const myP = game.players.filter((p) => p.teamId === me.id);
              const myTopG = [...myP].sort((a, b) => b.goals - a.goals)[0];
              const myTopA = [...myP].sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0))[0];
              const myStar = [...myP].sort((a, b) => b.rating + b.goals * 0.5 - (a.rating + a.goals * 0.5))[0];
              return (
                <View style={styles.reactionBox}>
                  <Text style={{ color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 4 }}>
                    KADRONUN SEZON ÖZETİ
                  </Text>
                  <Text style={styles.awardLine}>
                    En Golcü: <Text style={styles.awardVal}>{myTopG ? `${myTopG.name} (${myTopG.goals}G)` : '-'}</Text>
                  </Text>
                  <Text style={styles.awardLine}>
                    En Çok Asist: <Text style={styles.awardVal}>{myTopA ? `${myTopA.name} (${myTopA.assists ?? 0}A)` : '-'}</Text>
                  </Text>
                  <Text style={styles.awardLine}>
                    Takımın Yıldızı: <Text style={styles.awardVal}>{myStar ? `${myStar.name} (${myStar.rating})` : '-'}</Text>
                  </Text>
                </View>
              );
            })()}
            <Text style={styles.awardLine}>⬇️ Düşenler: <Text style={styles.awardVal}>{seasonEval.record.relegated.join(', ')}</Text></Text>
            <Text style={styles.awardLine}>⬆️ Çıkanlar: <Text style={styles.awardVal}>{seasonEval.record.promoted.join(', ')}</Text></Text>

            {!seasonEval.fired && (
              <View style={{ marginTop: space.sm }}>
                <Button title={`${me.name} ile Yeni Sezona Başla`} onPress={() => onNewSeason()} />
              </View>
            )}

            <SectionTitle>Menajerlik Teklifleri</SectionTitle>
            <View style={{ gap: 8 }}>
              {seasonEval.jobOffers.map((jo) => {
                const jt = team(jo.teamId);
                return (
                  <Pressable key={jo.teamId} onPress={() => onNewSeason(jo.teamId)} style={styles.jobRow}>
                    <TeamBadge team={jt} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.jobName}>{jt.name} <Text style={{ color: colors.muted, fontSize: 11 }}>({getLeague(jo.leagueId).short})</Text></Text>
                      <Text style={styles.jobDesc} numberOfLines={1}>{jo.reason}</Text>
                    </View>
                    <Text style={styles.link}>Geç ›</Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        </>
      ) : (
        nextMatch && (
          <>
            <SectionTitle>Sıradaki Maç · {game.currentWeek}. Hafta</SectionTitle>
            <Card>
              <View style={styles.fixture}>
                <View style={styles.fixTeam}>
                  <TeamBadge team={team(nextMatch.homeId)} size={52} />
                  <Text style={styles.fixName} numberOfLines={2}>{team(nextMatch.homeId).name}</Text>
                </View>
                <Text style={styles.vs}>vs</Text>
                <View style={styles.fixTeam}>
                  <TeamBadge team={team(nextMatch.awayId)} size={52} />
                  <Text style={styles.fixName} numberOfLines={2}>{team(nextMatch.awayId).name}</Text>
                </View>
              </View>
              <Text style={styles.venue}>
                {nextMatch.homeId === me.id ? 'İç saha' : 'Deplasman'} · {formationLabel(xi)} · {getTactic(game.tactic).name}
              </Text>
              {suspended.length > 0 && (
                <Text style={styles.warn}>Cezalı: {suspended.map((p) => p.name).join(', ')}</Text>
              )}
              {injured.length > 0 && (
                <Text style={styles.injWarn}>Sakat: {injured.map((p) => `${p.name} (${p.injured} hf)`).join(', ')}</Text>
              )}
              {tiredXI.length > 0 && (
                <Text style={styles.tiredWarn}>Yorgun ilk 11: {tiredXI.map((p) => `${p.name} (%${p.stamina})`).join(', ')}</Text>
              )}

              <View style={{ marginTop: space.lg, gap: space.sm }}>
                <Button title="Maçı Oyna" onPress={() => onPlay('league')} />
                <Button title="Hızlı Simüle (Oto Değişiklik)" variant="ghost" onPress={() => onQuickSim('league')} />
              </View>
            </Card>
          </>
        )
      )}

      {lastMatch && (
        <>
          <SectionTitle>Son Maç</SectionTitle>
          <Pressable onPress={() => onOpenMatch(lastMatch)}>
            <Card style={styles.lastRow}>
              <Text style={[styles.resultTag, { backgroundColor: resultColor(lastMatch, me.id) }]}>
                {resultLetter(lastMatch, me.id)}
              </Text>
              <Text style={styles.lastText} numberOfLines={1}>
                {team(lastMatch.homeId).short} {lastMatch.homeGoals} - {lastMatch.awayGoals} {team(lastMatch.awayId).short}
              </Text>
              <Text style={styles.link}>Detay ›</Text>
            </Card>
          </Pressable>
        </>
      )}

      {game.lastFinance && (
        <>
          <SectionTitle>Son Hafta Finans ({game.lastFinance.week}. Hafta)</SectionTitle>
          <Card style={styles.finCard}>
            <View style={styles.finRow}>
              <Text style={styles.finLbl}>Gelir (Yayın / Gişe)</Text>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>+{formatMoney(game.lastFinance.income)}</Text>
            </View>
            <View style={styles.finRow}>
              <Text style={styles.finLbl}>Maaş Gideri</Text>
              <Text style={{ color: colors.red, fontWeight: '700' }}>-{formatMoney(game.lastFinance.expense)}</Text>
            </View>
            {game.lastFinance.note && <Text style={styles.finNote}>{game.lastFinance.note}</Text>}
          </Card>
        </>
      )}

      <Modal
        visible={quickMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickMenuOpen(false)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setQuickMenuOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={() => {}}>
            <View style={styles.menuHeader}>
              {game.manager ? (
                <ManagerAvatar avatar={game.manager.avatar} size={42} />
              ) : (
                <TeamBadge team={me} size={36} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.menuTitle} numberOfLines={1}>
                  {game.manager ? game.manager.name : me.name}
                </Text>
                <Text style={styles.menuSub}>
                  {me.short} · Sezon {game.season} · Slot {activeSlot}
                </Text>
              </View>
              <Pressable onPress={() => setQuickMenuOpen(false)} style={styles.menuClose}>
                <Text style={styles.menuCloseTxt}>✕</Text>
              </Pressable>
            </View>

            <View style={{ gap: space.sm }}>
              {!seasonOver && (
                <Button
                  title="Hızlı İlerle (4 Hafta Tatil)"
                  variant="ghost"
                  onPress={() => {
                    setQuickMenuOpen(false);
                    Alert.alert(
                      'Hızlı İlerle (4 Hafta)',
                      'Önümüzdeki 4 hafta (lig + kupa + Avrupa) otomatik oyuncu değişiklikleriyle simüle edilecek. Devam edilsin mi?',
                      [
                        { text: 'Vazgeç', style: 'cancel' },
                        { text: 'İlerle', onPress: () => onFastForward(4) },
                      ],
                    );
                  }}
                />
              )}
              {!seasonOver && (
                <Button
                  title={`Takım Toplantısı (Kalan: ${game.teamMeetingsLeft ?? 3}/3)`}
                  variant="ghost"
                  disabled={(game.teamMeetingsLeft ?? 3) <= 0}
                  onPress={() => {
                    setQuickMenuOpen(false);
                    Alert.alert(
                      'Takım Toplantısı',
                      'Soyunma odasını topladın. Kaptanının liderliği konuşmanın etkisini artıracak. Nasıl bir ton seçersin?',
                      [
                        { text: 'Vazgeç', style: 'cancel' },
                        { text: 'Baskıyı Azalt', onPress: () => onTeamMeeting('calm') },
                        { text: 'Hedefi Hatırlat', onPress: () => onTeamMeeting('rally') },
                        { text: 'Disiplin & Reaksiyon', onPress: () => onTeamMeeting('demand') },
                      ],
                    );
                  }}
                />
              )}
              <Button
                title="Kadro & İsim Editörü"
                variant="ghost"
                onPress={() => {
                  setQuickMenuOpen(false);
                  setEditorOpen(true);
                }}
              />
              <Button
                title={`Slot ${activeSlot} / Kayıtlar`}
                variant="ghost"
                onPress={() => {
                  setQuickMenuOpen(false);
                  setSlotsOpen(true);
                }}
              />
              <Button
                title="Ana Menüye Dön"
                variant="ghost"
                onPress={() => {
                  setQuickMenuOpen(false);
                  onOpenMainMenu();
                }}
              />
              <Button
                title="Yeni Kariyer"
                variant="ghost"
                onPress={() => {
                  setQuickMenuOpen(false);
                  confirmNewCareer();
                }}
              />

              {/* Kısa Ayarlar */}
              <View style={styles.setBox}>
                <Text style={styles.setLbl}>AYARLAR</Text>
                <View style={styles.setRow}>
                  <Text style={styles.setTxt}>Tema</Text>
                  <Pressable onPress={onToggleTheme} style={[styles.setPill, themeMode === 'light' && styles.setPillActive]}>
                    <Text style={[styles.setPillTxt, themeMode === 'light' && { color: colors.onAccent }]}>
                      {themeMode === 'dark' ? 'Koyu' : 'Aydınlık'}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.setRow}>
                  <Text style={styles.setTxt}>Titreşim (Haptics)</Text>
                  <Pressable
                    onPress={() => {
                      const cur = game.settings ?? { haptics: true, defaultSpeed: 'normal' as const };
                      onUpdateSettings({ ...cur, haptics: !cur.haptics });
                    }}
                    style={[
                      styles.setPill,
                      (game.settings?.haptics ?? true) && styles.setPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.setPillTxt,
                        (game.settings?.haptics ?? true) && { color: colors.onAccent },
                      ]}
                    >
                      {(game.settings?.haptics ?? true) ? 'Açık' : 'Kapalı'}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.setRow}>
                  <Text style={styles.setTxt}>Varsayılan Maç Hızı</Text>
                  <Pressable
                    onPress={() => {
                      const cur = game.settings ?? { haptics: true, defaultSpeed: 'normal' as const };
                      onUpdateSettings({ ...cur, defaultSpeed: cur.defaultSpeed === 'normal' ? 'fast' : 'normal' });
                    }}
                    style={[
                      styles.setPill,
                      (game.settings?.defaultSpeed ?? 'normal') === 'fast' && styles.setPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.setPillTxt,
                        (game.settings?.defaultSpeed ?? 'normal') === 'fast' && { color: colors.onAccent },
                      ]}
                    >
                      {(game.settings?.defaultSpeed ?? 'normal') === 'fast' ? '2x Hızlı' : '1x Normal'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <CareerMuseumModal visible={museumOpen} game={game} onClose={() => setMuseumOpen(false)} />
      <ClubModal
        visible={clubOpen}
        initialTab={clubTab}
        game={game}
        onUpgrade={onUpgradeFacility}
        onSelectSponsor={onSelectSponsor}
        onRequestFunds={onRequestFunds}
        onShiftBudget={onShiftBudget}
        onClose={() => setClubOpen(false)}
      />
      <SaveSlotsModal
        visible={slotsOpen}
        activeSlot={activeSlot}
        onSelectSlot={onSelectSlot}
        onDeleteSlot={onDeleteSlot}
        onClose={() => setSlotsOpen(false)}
      />
      <InboxModal visible={inboxOpen} game={game} onClose={() => setInboxOpen(false)} />
      <EditorModal
        visible={editorOpen}
        game={game}
        onRenamePlayer={onRenamePlayer}
        onRenameTeam={onRenameTeam}
        onImportNamePack={onImportNamePack}
        onClose={() => setEditorOpen(false)}
      />
    </ScrollView>
  );
}

function Stat({
  label,
  value,
  accent,
  onPress,
}: {
  label: string;
  value: string;
  accent?: boolean;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={[styles.stat, { borderColor: colors.accentDim }]}>
        <Text style={[styles.statVal, accent && { color: colors.accent, fontSize: 14 }]} numberOfLines={1}>{value}</Text>
        <Text style={styles.statLbl}>{label} ⇄</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.stat}>
      <Text style={[styles.statVal, accent && { color: colors.accent, fontSize: 14 }]} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );
}

function resultLetter(m: Match, teamId: string) {
  const mine = m.homeId === teamId ? m.homeGoals : m.awayGoals;
  const theirs = m.homeId === teamId ? m.awayGoals : m.homeGoals;
  return mine > theirs ? 'G' : mine < theirs ? 'M' : 'B';
}
function resultColor(m: Match, teamId: string) {
  const r = resultLetter(m, teamId);
  return r === 'G' ? colors.accentDim : r === 'M' ? '#6B1F22' : '#3A3F48';
}

const styles = makeStyles(() => ({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  menuBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: space.lg,
  },
  menuSheet: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  menuHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  menuTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  menuSub: { color: colors.muted, fontSize: 11, marginTop: 2 },
  menuClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCloseTxt: { color: colors.muted, fontSize: 13, fontWeight: '800' },
  setBox: {
    marginTop: 6,
    paddingTop: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  setLbl: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  setRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  setTxt: { color: colors.text, fontSize: 13, fontWeight: '600' },
  setPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  setPillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  setPillTxt: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  teamName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 11, marginTop: 2 },
  museumBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  museumTxt: { color: colors.yellow, fontSize: 12, fontWeight: '800' },
  stats: { flexDirection: 'row', marginTop: space.lg, gap: space.sm },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.md,
    alignItems: 'center',
  },
  statVal: { color: colors.text, fontSize: 16, fontWeight: '800' },
  statLbl: { color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
  cupTag: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textAlign: 'center', marginBottom: space.sm },
  fixture: { flexDirection: 'row', alignItems: 'center' },
  fixTeam: { flex: 1, alignItems: 'center', gap: 8 },
  fixName: { color: colors.text, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  vs: { color: colors.faint, fontSize: 14, fontWeight: '700', paddingHorizontal: space.sm },
  venue: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: space.md },
  warn: { color: colors.red, fontSize: 12, textAlign: 'center', marginTop: space.sm },
  injWarn: { color: '#FF9F43', fontSize: 12, textAlign: 'center', marginTop: 4 },
  tiredWarn: { color: colors.yellow, fontSize: 11, textAlign: 'center', marginTop: 4 },
  offerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 11,
    borderRadius: radius.md,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
  },
  offerBannerTxt: { color: colors.text, fontSize: 13, fontWeight: '700', flex: 1 },
  boardBox: {
    padding: space.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
  },
  awardLine: { color: colors.muted, fontSize: 12 },
  awardVal: { color: colors.text, fontWeight: '600' },
  jobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  jobName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  jobDesc: { color: colors.faint, fontSize: 11, marginTop: 1 },
  lastRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  resultTag: {
    color: colors.text,
    fontWeight: '800',
    width: 28,
    height: 28,
    lineHeight: 28,
    textAlign: 'center',
    borderRadius: 6,
    overflow: 'hidden',
  },
  lastText: { color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 },
  link: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  finCard: { gap: 6, paddingVertical: space.md },
  finRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  finLbl: { color: colors.muted, fontSize: 13 },
  finNote: { color: colors.accent, fontSize: 11, marginTop: 4 },
  talkWrap: { marginTop: space.md, gap: 6 },
  talkLbl: { color: colors.faint, fontSize: 9, fontWeight: '800', letterSpacing: 1, textAlign: 'center' },
  talkRow: { flexDirection: 'row', gap: 6 },
  talkBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  talkBtnActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  talkTxt: { color: colors.text, fontSize: 11, fontWeight: '700' },
  talkDesc: { color: colors.accent, fontSize: 11, textAlign: 'center', lineHeight: 16 },
  reactionBox: {
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.sm,
    padding: space.sm,
  },
  pressQ: { color: colors.text, fontSize: 13, fontWeight: '600', fontStyle: 'italic', lineHeight: 18 },
  pressOpt: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  pressOptTxt: { color: colors.text, fontSize: 12, lineHeight: 16 },
  pressHeadline: { color: colors.accent, fontSize: 12, fontWeight: '700', lineHeight: 17 },
}));
