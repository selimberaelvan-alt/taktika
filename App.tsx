import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { offerAcademyContract } from './src/game/academy';
import { makeNews } from './src/game/aiTransfers';
import { calcBoardTarget, loanOutPlayer } from './src/game/career';
import {
  finalizeDomesticCupRound,
  hasPendingDomesticCupMatches,
  prepareDomesticCupRound,
} from './src/game/domesticCup';
import {
  finalizeEuroRound,
  hasPendingEuroMatches,
  matchWinnerId,
  prepareEuroRound,
  resolvePenaltyShootout,
} from './src/game/europe';
import { requestBoardFunds } from './src/game/facilities';
import { formatMoney, playerValue } from './src/game/finance';
import { createNewGame, startNewSeason } from './src/game/generate';
import { hapticSuccess, setHapticsEnabled } from './src/game/haptics';
import { pickStartingXI } from './src/game/lineup';
import { PressOption } from './src/game/pressAndTalk';
import { createLive, finalizeWeek, finishLive, LiveMatch, prepareWeek, recordUserMatchStats, runToEnd } from './src/game/simulate';
import { clearGame, getActiveSlot, loadGame, saveGame, SaveSlot, setActiveSlot } from './src/game/storage';
import {
  Facilities,
  Formation,
  GameState,
  IncomingOffer,
  ManagerProfile,
  Match,
  SponsorDeal,
  Tactic,
  TacticSettings,
  TeamTalk,
  TrainingFocus,
} from './src/game/types';
import { FixturesScreen } from './src/screens/FixturesScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { MainMenuScreen } from './src/screens/MainMenuScreen';
import { ManagerCreateScreen } from './src/screens/ManagerCreateScreen';
import { MatchResultScreen } from './src/screens/MatchResultScreen';
import { MatchSimScreen } from './src/screens/MatchSimScreen';
import { PreMatchScreen } from './src/screens/PreMatchScreen';
import { SquadScreen } from './src/screens/SquadScreen';
import { TableScreen } from './src/screens/TableScreen';
import { TeamSelectScreen } from './src/screens/TeamSelectScreen';
import { TransferScreen } from './src/screens/TransferScreen';
import {
  FixturesIcon,
  HomeIcon,
  SquadIcon,
  TableIcon,
  TransferIcon,
} from './src/components/NavIcons';
import {
  finalizePlayoffRound,
  getPendingUserPlayoffMatch,
  preparePlayoffRound,
} from './src/game/playoff';
import { applyNamePack, TaktikaNamePack } from './src/game/namePack';
import { MeetingTone, runTeamMeeting, tickWeeklyFMDepth } from './src/game/fmDepth';
import { applyThemeMode, colors, makeStyles, ThemeMode } from './src/theme';

type Tab = 'home' | 'squad' | 'transfer' | 'fixtures' | 'table';
type SimKind = 'league' | 'euro' | 'cup' | 'superCup' | 'playoff' | 'friendly';
type Route =
  | { name: 'main' }
  | { name: 'prematch'; kind: SimKind; match: Match; title: string }
  | { name: 'sim'; live: LiveMatch; others: Match[]; kind: SimKind }
  | { name: 'result'; matchId: string };

const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: 'Ana Sayfa' },
  { key: 'squad', label: 'Kadro' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'fixtures', label: 'Fikstür' },
  { key: 'table', label: 'Puan' },
];

function TabIcon({ tabKey, color }: { tabKey: Tab; color: string }) {
  switch (tabKey) {
    case 'home':
      return <HomeIcon size={20} color={color} />;
    case 'squad':
      return <SquadIcon size={20} color={color} />;
    case 'transfer':
      return <TransferIcon size={20} color={color} />;
    case 'fixtures':
      return <FixturesIcon size={20} color={color} />;
    case 'table':
      return <TableIcon size={20} color={color} />;
  }
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [showMainMenu, setShowMainMenu] = useState(true);
  const [slot, setSlot] = useState<SaveSlot>(1);
  const [creatingInSlot, setCreatingInSlot] = useState<SaveSlot | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [draftManager, setDraftManager] = useState<ManagerProfile | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [route, setRoute] = useState<Route>({ name: 'main' });
  const [tab, setTab] = useState<Tab>('home');
  const [detail, setDetail] = useState<Match | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('taktika_theme_v1').then((savedTheme) => {
      if (savedTheme === 'light' || savedTheme === 'dark') {
        applyThemeMode(savedTheme);
        setThemeMode(savedTheme);
      }
    });
    getActiveSlot().then(async (s) => {
      setSlot(s);
      const g = await loadGame(s);
      if (g) setHapticsEnabled(g.settings?.haptics ?? true);
      setGame(g);
      setLoading(false);
    });
  }, []);

  const update = useCallback(
    (next: GameState | null) => {
      setGame(next);
      if (next) saveGame(next, slot);
    },
    [slot],
  );

  const handleSelectSlot = async (nextSlot: SaveSlot) => {
    setLoading(true);
    await setActiveSlot(nextSlot);
    setSlot(nextSlot);
    const g = await loadGame(nextSlot);
    if (g) setHapticsEnabled(g.settings?.haptics ?? true);
    setGame(g);
    setCreatingInSlot(null);
    setShowMainMenu(false);
    setRoute({ name: 'main' });
    setTab('home');
    setLoading(false);
  };

  // Save koruması: Yeni kariyer başlatırken mevcut kayıt hemen silinmez;
  // ancak menajer + takım seçilip kariyer onaylandığında ilgili slota yazılır.
  const handleStartNewInSlot = (targetSlot: SaveSlot) => {
    setCreatingInSlot(targetSlot);
    setDraftManager(null);
    setShowMainMenu(false);
    setRoute({ name: 'main' });
    setTab('home');
  };

  const handleRenamePlayer = (playerId: string, newName: string) => {
    if (!game) return;
    const trimmed = newName.trim();
    if (!trimmed) return;
    update({
      ...game,
      players: game.players.map((p) => (p.id === playerId ? { ...p, name: trimmed } : p)),
    });
  };

  const handleRenameTeam = (teamId: string, newName: string, newShort: string) => {
    if (!game) return;
    const trimmedName = newName.trim();
    const trimmedShort = newShort.trim().toUpperCase().slice(0, 3);
    if (!trimmedName || !trimmedShort) return;
    update({
      ...game,
      teams: game.teams.map((t) =>
        t.id === teamId ? { ...t, name: trimmedName, short: trimmedShort } : t,
      ),
    });
  };

  const handleImportNamePack = (pack: TaktikaNamePack) => {
    if (!game) return { teamsUpdated: 0, playersUpdated: 0 };
    const { nextGame, teamsUpdated, playersUpdated } = applyNamePack(game, pack);
    update(nextGame);
    return { teamsUpdated, playersUpdated };
  };

  const handleTeamMeeting = (tone: MeetingTone) => {
    if (!game) return;
    const res = runTeamMeeting(game, tone);
    update(res.nextGame);
    Alert.alert('Takım Toplantısı', res.summary);
  };

  const handleDeleteSlot = async (targetSlot: SaveSlot) => {
    await clearGame(targetSlot);
    if (targetSlot === slot) {
      setGame(null);
      setRoute({ name: 'main' });
      setTab('home');
    }
  };

  // Android geri tuşu
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (detail) {
        setDetail(null);
        return true;
      }
      if (route.name === 'result') {
        setRoute({ name: 'main' });
        return true;
      }
      if (route.name === 'sim') {
        // Canlı maç sırasında yanlışlıkla çıkışı engelle
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [detail, route, tab]);

  const finalizeSuperCup = (state: GameState, rawResult: Match): GameState => {
    const res = resolvePenaltyShootout(rawResult);
    const winnerId = matchWinnerId(res);
    const winner = state.teams.find((t) => t.id === winnerId);
    const userWon = winnerId === state.userTeamId;
    const trophies = { ...(state.trophies ?? { league: 0, cup: 0, ucl: 0, uel: 0, uecl: 0 }) };
    if (userWon) trophies.superCup = (trophies.superCup ?? 0) + 1;
    const statsPatch = recordUserMatchStats(state, res);
    return {
      ...state,
      ...statsPatch,
      superCup: res,
      trophies,
      money: Math.round((state.money + (userWon ? 3 : 0.8)) * 1000) / 1000,
      newsFeed: [
        makeNews(
          state.currentWeek,
          'award',
          `🏆 Süper Kupa Şampiyonu: ${winner?.name ?? '-'}! (${res.homeGoals}-${res.awayGoals}${res.penaltyScore ? ` P:${res.penaltyScore}` : ''})`,
        ),
        ...(state.newsFeed ?? []),
      ].slice(0, 35),
    };
  };

  const advanceNonUserCups = (state: GameState): GameState => {
    let cur = state;
    if (
      cur.superCup &&
      !cur.superCup.played &&
      cur.superCup.homeId !== cur.userTeamId &&
      cur.superCup.awayId !== cur.userTeamId
    ) {
      const live = createLive(cur, cur.superCup, false);
      runToEnd(live);
      cur = finalizeSuperCup(cur, finishLive(live));
    }
    if (hasPendingDomesticCupMatches(cur)) {
      const { userLive, others } = prepareDomesticCupRound(cur);
      if (!userLive && others.length) cur = finalizeDomesticCupRound(cur, others);
    }
    if (hasPendingEuroMatches(cur)) {
      const { userLive, others } = prepareEuroRound(cur);
      if (!userLive && others.length) cur = finalizeEuroRound(cur, others);
    }
    return cur;
  };

  /** Maçı Oyna -> önce Basın Toplantısı + Soyunma Odası (PreMatchScreen) açılır */
  const handleOpenPreMatch = (kind: SimKind) => {
    if (!game) return;
    let match: Match | undefined;
    let title = `${game.currentWeek}. Hafta`;
    if (kind === 'friendly') {
      match = (game.preSeasonMatches ?? []).find((m) => !m.played);
      title = match?.roundName ?? 'Sezon Öncesi Hazırlık';
    } else if (kind === 'superCup' && game.superCup && !game.superCup.played) {
      match = game.superCup;
      title = 'Süper Kupa Finali';
    } else if (kind === 'playoff') {
      match = getPendingUserPlayoffMatch(game) ?? undefined;
      title = match?.roundName ?? 'Yükselme Play-Off';
    } else if (kind === 'cup') {
      match = game.domesticCup?.matches.find(
        (m) => !m.played && m.week <= game.currentWeek && (m.homeId === game.userTeamId || m.awayId === game.userTeamId),
      );
      title = `${game.domesticCup?.name ?? 'Kupa'} · ${match?.roundName ?? ''}`;
    } else if (kind === 'euro') {
      for (const c of game.euroCups ?? []) {
        const m = c.matches.find(
          (x) => !x.played && x.week <= game.currentWeek && (x.homeId === game.userTeamId || x.awayId === game.userTeamId),
        );
        if (m) {
          match = m;
          title = `${c.name} · ${m.roundName ?? ''}`;
          break;
        }
      }
    } else {
      match = game.matches.find(
        (m) => m.week === game.currentWeek && (m.homeId === game.userTeamId || m.awayId === game.userTeamId),
      );
    }
    if (!match) return;
    setRoute({ name: 'prematch', kind, match, title });
  };

  /** PreMatch bittikten sonra canlı maçı başlat */
  const handleStartLiveFromPreMatch = (
    kind: SimKind,
    pressOpt?: PressOption,
    talk?: TeamTalk,
    talkMorale = 0,
  ) => {
    if (!game) return;
    const totalMorale = (pressOpt?.moraleDelta ?? 0) + talkMorale;
    let cur: GameState = {
      ...game,
      teamTalk: talk,
      pressAnsweredWeek: pressOpt ? game.currentWeek : game.pressAnsweredWeek,
      players:
        totalMorale !== 0
          ? game.players.map((p) =>
              p.teamId === game.userTeamId
                ? { ...p, morale: Math.max(15, Math.min(100, (p.morale ?? 75) + totalMorale)) }
                : p,
            )
          : game.players,
    };

    if (kind === 'friendly') {
      const fr = (cur.preSeasonMatches ?? []).find((m) => !m.played);
      if (fr) {
        update(cur);
        const live = createLive(cur, fr, true);
        setRoute({ name: 'sim', live, others: [], kind: 'friendly' });
      }
      return;
    }
    if (kind === 'superCup' && cur.superCup) {
      update(cur);
      const live = createLive(cur, cur.superCup, true);
      setRoute({ name: 'sim', live, others: [], kind: 'superCup' });
      return;
    }
    if (kind === 'playoff') {
      update(cur);
      const { userLive, others } = preparePlayoffRound(cur);
      if (userLive) setRoute({ name: 'sim', live: userLive, others, kind: 'playoff' });
      return;
    }
    if (kind === 'cup') {
      update(cur);
      const { userLive, others } = prepareDomesticCupRound(cur);
      if (userLive) setRoute({ name: 'sim', live: userLive, others, kind: 'cup' });
      return;
    }
    if (kind === 'euro') {
      update(cur);
      const { userLive, others } = prepareEuroRound(cur);
      if (userLive) setRoute({ name: 'sim', live: userLive, others, kind: 'euro' });
      return;
    }
    cur = advanceNonUserCups(cur);
    update(cur);
    const { userLive, others } = prepareWeek(cur);
    if (userLive) setRoute({ name: 'sim', live: userLive, others, kind: 'league' });
  };

  const handleQuickSim = (kind: SimKind) => {
    if (!game) return;
    if (kind === 'friendly') {
      const fr = (game.preSeasonMatches ?? []).find((m) => !m.played);
      if (fr) {
        const live = createLive(game, fr, false);
        runToEnd(live);
        const res = finishLive(live);
        update({
          ...game,
          cohesion: Math.min(100, (game.cohesion ?? 78) + 2),
          preSeasonMatches: (game.preSeasonMatches ?? []).map((m) => (m.id === res.id ? res : m)),
        });
        setRoute({ name: 'result', matchId: res.id });
      }
      return;
    }
    if (kind === 'superCup' && game.superCup) {
      const live = createLive(game, game.superCup, false);
      runToEnd(live);
      const res = finishLive(live);
      update(finalizeSuperCup(game, res));
      setRoute({ name: 'result', matchId: res.id });
      return;
    }
    if (kind === 'playoff') {
      const { userLive, others } = preparePlayoffRound(game);
      if (userLive) {
        runToEnd(userLive);
        const userResult = finishLive(userLive);
        update(finalizePlayoffRound(game, [userResult, ...others]));
        setRoute({ name: 'result', matchId: userResult.id });
      }
      return;
    }
    if (kind === 'cup') {
      const { userLive, others } = prepareDomesticCupRound(game);
      if (userLive) {
        runToEnd(userLive);
        const userResult = finishLive(userLive);
        update(finalizeDomesticCupRound(game, [userResult, ...others]));
        setRoute({ name: 'result', matchId: userResult.id });
      }
      return;
    }
    if (kind === 'euro') {
      const { userLive, others } = prepareEuroRound(game);
      if (userLive) {
        runToEnd(userLive);
        const userResult = finishLive(userLive);
        update(finalizeEuroRound(game, [userResult, ...others]));
        setRoute({ name: 'result', matchId: userResult.id });
      }
      return;
    }
    const cur = advanceNonUserCups(game);
    const { userLive, others } = prepareWeek(cur);
    if (userLive) {
      runToEnd(userLive);
      const userResult = finishLive(userLive);
      update(tickWeeklyFMDepth(finalizeWeek(cur, [userResult, ...others])));
      setRoute({ name: 'result', matchId: userResult.id });
    }
  };

  const handleAcceptMidSeasonJob = (newTeamId: string) => {
    if (!game) return;
    const newTeam = game.teams.find((t) => t.id === newTeamId);
    if (!newTeam) return;
    const xi = pickStartingXI(game.players, newTeamId, game.formation);
    hapticSuccess();
    update({
      ...game,
      userTeamId: newTeamId,
      lineup: xi.map((p) => p.id),
      captainId: xi[0]?.id,
      penaltyTakerId: xi.find((p) => p.pos !== 'KL')?.id,
      boardTarget: calcBoardTarget(game.teams, newTeamId),
      boardTrust: 75,
      boardWarning: undefined,
      midSeasonOffer: undefined,
      newsFeed: [
        makeNews(game.currentWeek, 'club', `✍️ Yeni Görev! ${newTeam.name} kulübünün yeni teknik direktörü oldun.`),
        ...(game.newsFeed ?? []),
      ].slice(0, 35),
    });
  };

  const handleFastForward = (weeks: number) => {
    if (!game) return;
    let cur = game;
    let steps = 0;
    while (steps < weeks && cur.currentWeek <= cur.totalWeeks) {
      while (hasPendingDomesticCupMatches(cur)) {
        const { userLive, others } = prepareDomesticCupRound(cur);
        const res = [...others];
        if (userLive) {
          runToEnd(userLive);
          res.push(finishLive(userLive));
        }
        cur = finalizeDomesticCupRound(cur, res);
      }
      while (hasPendingEuroMatches(cur)) {
        const { userLive, others } = prepareEuroRound(cur);
        const res = [...others];
        if (userLive) {
          runToEnd(userLive);
          res.push(finishLive(userLive));
        }
        cur = finalizeEuroRound(cur, res);
      }
      const { userLive, others } = prepareWeek(cur);
      const res = [...others];
      if (userLive) {
        runToEnd(userLive);
        res.push(finishLive(userLive));
      }
      cur = tickWeeklyFMDepth(finalizeWeek(cur, res));
      steps++;
    }
    hapticSuccess();
    update(cur);
  };

  const handleMatchFinish = (userResult: Match, others: Match[], kind: SimKind) => {
    if (!game) return;
    const next =
      kind === 'friendly'
        ? {
            ...game,
            cohesion: Math.min(100, (game.cohesion ?? 78) + 2),
            preSeasonMatches: (game.preSeasonMatches ?? []).map((m) => (m.id === userResult.id ? userResult : m)),
          }
        : kind === 'superCup'
          ? finalizeSuperCup(game, userResult)
        : kind === 'playoff'
          ? finalizePlayoffRound(game, [userResult, ...others])
          : kind === 'cup'
            ? finalizeDomesticCupRound(game, [userResult, ...others])
            : kind === 'euro'
              ? finalizeEuroRound(game, [userResult, ...others])
              : tickWeeklyFMDepth(finalizeWeek(game, [userResult, ...others]));
    update(next);
    setRoute({ name: 'result', matchId: userResult.id });
  };

  const handleUpgradeFacility = (key: keyof Facilities, cost: number, weeks: number) => {
    if (!game) return;
    const cur = game.facilities ?? { stadium: 1, academy: 1, medical: 1 };
    hapticSuccess();
    update({
      ...game,
      facilityBuild: {
        key,
        targetLevel: cur[key] + 1,
        weeksLeft: weeks,
        totalWeeks: weeks,
      },
      money: Math.round((game.money - cost) * 1000) / 1000,
    });
  };

  const handleRequestFunds = () => {
    if (!game) return;
    const res = requestBoardFunds(game);
    if (res.approved) hapticSuccess();
    update(res.state);
    Alert.alert(res.approved ? 'Bütçe Onaylandı' : 'Talep Reddedildi', res.message);
  };

  const handleShiftBudget = (deltaMoney: number) => {
    if (!game) return;
    const deltaWage = -deltaMoney / 52; // €1M bonservis <-> €1M/yıl maaş bütçesi
    update({
      ...game,
      money: Math.round((game.money + deltaMoney) * 1000) / 1000,
      wageBudget: Math.round(((game.wageBudget ?? 0.5) + deltaWage) * 10000) / 10000,
    });
  };

  const handleSignBosman = (playerId: string, years: number, wage: number, releaseClause?: number) => {
    if (!game) return;
    const p = game.players.find((x) => x.id === playerId);
    hapticSuccess();
    update({
      ...game,
      preContracts: [...(game.preContracts ?? []), { playerId, years, wage, releaseClause }],
      newsFeed: [
        makeNews(
          game.currentWeek,
          'transfer',
          `✍️ Bosman Kuralı: ${p?.name ?? 'Oyuncu'} ile ön sözleşme imzalandı! Gelecek sezon bonservissiz katılacak.`,
        ),
        ...(game.newsFeed ?? []),
      ].slice(0, 35),
    });
  };

  const handleSelectSponsor = (deal: SponsorDeal) => {
    if (!game) return;
    const slotKey = deal.slot ?? 'chest';
    const nextSponsors = { ...(game.sponsors ?? {}), [slotKey]: { ...deal, slot: slotKey } };
    update({
      ...game,
      sponsor: slotKey === 'chest' ? deal : game.sponsor,
      sponsors: nextSponsors,
    });
  };

  const handleLoanOut = (playerId: string) => {
    if (!game) return;
    const res = loanOutPlayer(game, playerId);
    if (res.ok) {
      update(res.state);
      Alert.alert('Kiralık Gönderildi', 'Oyuncu sezon sonuna kadar başka bir kulübe kiralandı.');
    } else {
      Alert.alert('Kiralanamaz', res.reason ?? 'İşlem başarısız.');
    }
  };

  const withEuroReg = (g: GameState, playerId: string) => {
    const cur = g.euroRegisteredIds ?? g.players.filter((p) => p.teamId === g.userTeamId).map((p) => p.id);
    if (cur.includes(playerId)) return { euroRegisteredIds: cur, euroWinterAddsUsed: g.euroWinterAddsUsed ?? 0 };
    if (g.currentWeek <= 5) {
      return { euroRegisteredIds: [...cur, playerId], euroWinterAddsUsed: g.euroWinterAddsUsed ?? 0 };
    }
    const used = g.euroWinterAddsUsed ?? 0;
    if (g.currentWeek >= 18 && g.currentWeek <= 22 && used < 3) {
      return { euroRegisteredIds: [...cur, playerId], euroWinterAddsUsed: used + 1 };
    }
    return { euroRegisteredIds: cur, euroWinterAddsUsed: used };
  };

  const handleLoanIn = (
    playerId: string,
    loanFee: number,
    wagePct: number,
    buyOption?: number,
    mandatory?: boolean,
  ) => {
    if (!game) return;
    const target = game.players.find((p) => p.id === playerId);
    if (!target) return;
    if (game.money < loanFee) {
      Alert.alert('Yetersiz Bütçe', `Kiralama bedeli için ${formatMoney(loanFee)} gerekiyor.`);
      return;
    }
    const fromTeam = game.teams.find((t) => t.id === target.teamId);
    hapticSuccess();
    const euroReg = withEuroReg(game, playerId);
    const optDesc = buyOption
      ? mandatory
        ? `Zorunlu alım: ${formatMoney(buyOption)}`
        : `Opsiyon: ${formatMoney(buyOption)}`
      : 'Opsiyon yok';
    update({
      ...game,
      ...euroReg,
      money: Math.round((game.money - loanFee) * 1000) / 1000,
      players: game.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              teamId: game.userTeamId,
              loanFromTeamId: target.teamId,
              loanWagePct: wagePct,
              loanBuyOption: buyOption,
              loanBuyMandatory: mandatory,
              forSale: false,
              forLoan: false,
              benchStreak: 0,
            }
          : p,
      ),
      newsFeed: [
        makeNews(
          game.currentWeek,
          'transfer',
          `✈️ Kiralık Transfer: ${target.name} (${target.rating}), ${fromTeam?.short ?? 'kulübünden'} kiralandı! (Maaş %${wagePct} · ${optDesc})`,
        ),
        ...(game.newsFeed ?? []),
      ].slice(0, 35),
    });
  };

  const handleExerciseBuyOption = (playerId: string) => {
    if (!game) return;
    const target = game.players.find((p) => p.id === playerId && p.teamId === game.userTeamId && p.loanFromTeamId);
    if (!target || !target.loanBuyOption) return;
    if (game.money < target.loanBuyOption) {
      Alert.alert('Yetersiz Bütçe', `Satın alma opsiyonu için ${formatMoney(target.loanBuyOption)} gerekiyor.`);
      return;
    }
    hapticSuccess();
    update({
      ...game,
      money: Math.round((game.money - target.loanBuyOption) * 1000) / 1000,
      players: game.players.map((p) =>
        p.id === playerId
          ? { ...p, loanFromTeamId: undefined, loanBuyOption: undefined, contractYears: 3 }
          : p,
      ),
      newsFeed: [
        makeNews(
          game.currentWeek,
          'transfer',
          `✅ Satın Alma Opsiyonu: ${target.name} (${target.rating}), ${formatMoney(target.loanBuyOption)} karşılığında kalıcı olarak transfer edildi!`,
        ),
        ...(game.newsFeed ?? []),
      ].slice(0, 35),
    });
    Alert.alert('Opsiyon Kullanıldı', `${target.name} artık 3 yıllık sözleşmeyle tamamen senin oyuncun!`);
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
    applyThemeMode(next);
    setThemeMode(next);
    AsyncStorage.setItem('taktika_theme_v1', next).catch(() => {});
  };

  const handleUpdateSettings = (settings: { haptics: boolean; defaultSpeed: 'normal' | 'fast' }) => {
    setHapticsEnabled(settings.haptics);
    if (!game) return;
    update({ ...game, settings });
  };

  const handleOfferAcademy = (prospectId: string, wageOffer: number) => {
    if (!game) return { accepted: false, reason: 'Oyun bulunamadı' };
    const res = offerAcademyContract(game, prospectId, wageOffer);
    update(res.state);
    return { accepted: res.accepted, reason: res.reason };
  };

  const handleBuy = (
    playerId: string,
    cashPrice: number,
    contractYears: number,
    wage: number,
    swapPlayerId?: string,
    releaseClause?: number,
  ) => {
    if (!game) return;
    hapticSuccess();
    const target = game.players.find((p) => p.id === playerId);
    const sellerId = target?.teamId;
    const players = game.players.map((p) => {
      if (p.id === playerId) {
        return { ...p, teamId: game.userTeamId, contractYears, wage, releaseClause };
      }
      if (swapPlayerId && sellerId && p.id === swapPlayerId) {
        return { ...p, teamId: sellerId, contractYears: 3 };
      }
      return p;
    });
    const lineup = swapPlayerId ? game.lineup.filter((id) => id !== swapPlayerId) : game.lineup;
    const clearDeparted = (cur?: string) => (swapPlayerId && cur === swapPlayerId ? undefined : cur);
    const shortlist = (game.shortlist ?? []).filter((id) => id !== playerId);
    const euroReg = withEuroReg(game, playerId);
    const nextCohesion = Math.max(45, (game.cohesion ?? 80) - 4);
    update({
      ...game,
      ...euroReg,
      cohesion: nextCohesion,
      players,
      lineup,
      captainId: clearDeparted(game.captainId),
      penaltyTakerId: clearDeparted(game.penaltyTakerId),
      freeKickTakerId: clearDeparted(game.freeKickTakerId),
      cornerTakerId: clearDeparted(game.cornerTakerId),
      shortlist,
      money: Math.round((game.money - cashPrice) * 1000) / 1000,
    });
  };

  const handleToggleForSale = (playerId: string) => {
    if (!game) return;
    update({
      ...game,
      players: game.players.map((p) => (p.id === playerId ? { ...p, forSale: !p.forSale } : p)),
    });
  };

  const handleToggleShortlist = (playerId: string) => {
    if (!game) return;
    const cur = game.shortlist ?? [];
    const next = cur.includes(playerId) ? cur.filter((id) => id !== playerId) : [...cur, playerId];
    update({ ...game, shortlist: next });
  };

  const handleRenewContract = (playerId: string, years: number, wage: number, releaseClause?: number) => {
    if (!game) return;
    const players = game.players.map((p) => {
      if (p.id !== playerId) return p;
      return { ...p, contractYears: years, wage, releaseClause };
    });
    update({ ...game, players });
  };

  const handleSignFree = (playerId: string, years: number, wage: number, releaseClause?: number) => {
    if (!game) return;
    const players = game.players.map((p) =>
      p.id === playerId ? { ...p, teamId: game.userTeamId, contractYears: years, wage, releaseClause, stamina: 100 } : p,
    );
    const euroReg = withEuroReg(game, playerId);
    update({ ...game, ...euroReg, players });
  };

  const handleUpdateOffer = (updated: IncomingOffer) => {
    if (!game) return;
    update({
      ...game,
      incomingOffers: (game.incomingOffers ?? []).map((o) => (o.id === updated.id ? updated : o)),
    });
  };

  const handleAcceptOffer = (offer: IncomingOffer) => {
    if (!game) return;
    const players = game.players.map((p) =>
      p.id === offer.playerId ? { ...p, teamId: offer.buyerTeamId, contractYears: 3 } : p,
    );
    const lineup = game.lineup.filter((id) => id !== offer.playerId);
    const clearSold = (cur?: string) => (cur === offer.playerId ? undefined : cur);
    const incomingOffers = (game.incomingOffers ?? []).filter((o) => o.playerId !== offer.playerId);
    update({
      ...game,
      players,
      lineup,
      captainId: clearSold(game.captainId),
      penaltyTakerId: clearSold(game.penaltyTakerId),
      freeKickTakerId: clearSold(game.freeKickTakerId),
      cornerTakerId: clearSold(game.cornerTakerId),
      incomingOffers,
      money: Math.round((game.money + offer.currentOffer) * 1000) / 1000,
    });
  };

  const handleRejectOffer = (offerId: string) => {
    if (!game) return;
    update({
      ...game,
      incomingOffers: (game.incomingOffers ?? []).filter((o) => o.id !== offerId),
    });
  };

  const handleSell = (playerId: string, price: number) => {
    if (!game) return;
    // En az oyuncusu olan yapay zeka kulübüne sat
    const counts = new Map<string, number>();
    for (const t of game.teams) if (t.id !== game.userTeamId) counts.set(t.id, 0);
    for (const p of game.players) if (counts.has(p.teamId)) counts.set(p.teamId, counts.get(p.teamId)! + 1);
    const buyerId = [...counts.entries()].sort((a, b) => a[1] - b[1])[0]?.[0];
    if (!buyerId) return;

    const players = game.players.map((p) => (p.id === playerId ? { ...p, teamId: buyerId } : p));
    const lineup = game.lineup.filter((id) => id !== playerId);
    update({
      ...game,
      players,
      lineup,
      money: Math.round((game.money + price) * 1000) / 1000,
    });
  };

  const handleBlockTransfer = (playerId: string) => {
    if (!game) return;
    update({
      ...game,
      blockedTransfers: {
        ...(game.blockedTransfers ?? {}),
        [playerId]: game.currentWeek + 3,
      },
    });
  };

  const team = (id: string) => game!.teams.find((t) => t.id === id)!;
  const findMatch = (id: string) => {
    if (game!.superCup?.id === id) return game!.superCup;
    const inLeague = game!.matches.find((m) => m.id === id);
    if (inLeague) return inLeague;
    const inCup = game!.domesticCup?.matches.find((m) => m.id === id);
    if (inCup) return inCup;
    const inPo = game!.promotionPlayoff?.matches.find((m) => m.id === id);
    if (inPo) return inPo;
    const inFr = game!.preSeasonMatches?.find((m) => m.id === id);
    if (inFr) return inFr;
    for (const c of game!.euroCups ?? []) {
      const m = c.matches.find((x) => x.id === id);
      if (m) return m;
    }
    return game!.matches[0];
  };

  let content: React.ReactNode;
  if (loading) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  } else if (showMainMenu) {
    content = (
      <MainMenuScreen
        activeSlot={slot}
        hasActiveGame={Boolean(game)}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        onContinue={() => setShowMainMenu(false)}
        onNewCareer={handleStartNewInSlot}
        onLoadSlot={handleSelectSlot}
        onDeleteSlot={handleDeleteSlot}
      />
    );
  } else if (creatingInSlot !== null || !game) {
    const targetSlot = creatingInSlot ?? slot;
    content = !draftManager ? (
      <ManagerCreateScreen
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
        onBack={() => {
          setCreatingInSlot(null);
          setDraftManager(null);
          setShowMainMenu(true);
        }}
        onNext={setDraftManager}
      />
    ) : (
      <TeamSelectScreen
        manager={draftManager}
        onBack={() => setDraftManager(null)}
        onStart={async (id) => {
          const fresh = createNewGame(id, draftManager);
          await setActiveSlot(targetSlot);
          setSlot(targetSlot);
          setGame(fresh);
          await saveGame(fresh, targetSlot);
          setCreatingInSlot(null);
          setDraftManager(null);
          setTab('home');
        }}
      />
    );
  } else if (route.name === 'prematch') {
    content = (
      <PreMatchScreen
        game={game}
        match={route.match}
        title={route.title}
        onCancel={() => setRoute({ name: 'main' })}
        onStartMatch={(pressOpt, talk, talkMorale) =>
          handleStartLiveFromPreMatch(route.kind, pressOpt, talk, talkMorale)
        }
      />
    );
  } else if (route.name === 'sim') {
    const m = route.live.match;
    content = (
      <MatchSimScreen
        live={route.live}
        home={team(m.homeId)}
        away={team(m.awayId)}
        defaultSpeed={game.settings?.defaultSpeed ?? 'normal'}
        onFinish={(result) => handleMatchFinish(result, route.others, route.kind)}
      />
    );
  } else if (route.name === 'result') {
    content = (
      <MatchResultScreen
        game={game}
        match={findMatch(route.matchId)}
        onContinue={() => {
          setRoute({ name: 'main' });
          setTab('home');
        }}
        onOpenMatch={setDetail}
      />
    );
  } else {
    content = (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          {tab === 'home' && (
            <HomeScreen
              game={game}
              activeSlot={slot}
              onPlay={handleOpenPreMatch}
              onQuickSim={handleQuickSim}
              onSkipPreSeason={() =>
                update({
                  ...game,
                  preSeasonMatches: (game.preSeasonMatches ?? []).map((m) => ({ ...m, played: true })),
                })
              }
              onFastForward={handleFastForward}
              onOpenMatch={setDetail}
              onOpenTransfers={() => setTab('transfer')}
              onOpenSquad={() => setTab('squad')}
              onUpgradeFacility={handleUpgradeFacility}
              onSelectSponsor={handleSelectSponsor}
              onRequestFunds={handleRequestFunds}
              onShiftBudget={handleShiftBudget}
              onAcceptMidSeasonJob={handleAcceptMidSeasonJob}
              onRejectMidSeasonJob={() => update({ ...game, midSeasonOffer: undefined })}
              onSelectSlot={handleSelectSlot}
              onDeleteSlot={handleDeleteSlot}
              onNewSeason={(newTeamId?: string) => update(startNewSeason(game, newTeamId))}
              onNewCareer={() => handleStartNewInSlot(slot)}
              onOpenMainMenu={() => setShowMainMenu(true)}
              onRenamePlayer={handleRenamePlayer}
              onRenameTeam={handleRenameTeam}
              onImportNamePack={handleImportNamePack}
              onTeamMeeting={handleTeamMeeting}
              onUpdateSettings={handleUpdateSettings}
              themeMode={themeMode}
              onToggleTheme={handleToggleTheme}
            />
          )}
          {tab === 'squad' && (
            <SquadScreen
              game={game}
              onFormation={(f: Formation, nextLineup: string[]) =>
                update({ ...game, formation: f, lineup: nextLineup })
              }
              onLineup={(nextLineup: string[]) => update({ ...game, lineup: nextLineup })}
              onTactic={(tactic: Tactic) => update({ ...game, tactic })}
              onTacticSettings={(tacticSettings: TacticSettings) => update({ ...game, tacticSettings })}
              onTraining={(training: TrainingFocus) => update({ ...game, training })}
              onRoles={(captainId?: string, penaltyTakerId?: string, freeKickTakerId?: string, cornerTakerId?: string) =>
                update({ ...game, captainId, penaltyTakerId, freeKickTakerId, cornerTakerId })
              }
              onToggleForSale={handleToggleForSale}
              onOfferContract={handleOfferAcademy}
              onRenewContract={handleRenewContract}
              onExerciseBuyOption={handleExerciseBuyOption}
              onSaveLineupPreset={(presetSlot, ids) =>
                update({
                  ...game,
                  savedLineups: { ...(game.savedLineups ?? {}), [presetSlot]: ids },
                })
              }
            />
          )}
          {tab === 'transfer' && (
            <TransferScreen
              game={game}
              onBuy={handleBuy}
              onSell={handleSell}
              onLoanOut={handleLoanOut}
              onLoanIn={handleLoanIn}
              onSignFree={handleSignFree}
              onSignBosman={handleSignBosman}
              onToggleShortlist={handleToggleShortlist}
              onBlockTransfer={handleBlockTransfer}
              onUpdateOffer={handleUpdateOffer}
              onAcceptOffer={handleAcceptOffer}
              onRejectOffer={handleRejectOffer}
            />
          )}
          {tab === 'fixtures' && <FixturesScreen game={game} onOpenMatch={setDetail} />}
          {tab === 'table' && (
            <TableScreen
              game={game}
              onOpenMatch={setDetail}
              onBuy={handleBuy}
              onSignBosman={handleSignBosman}
              onToggleShortlist={handleToggleShortlist}
              onBlockTransfer={handleBlockTransfer}
            />
          )}
        </View>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = t.key === tab;
            const tint = active ? colors.accent : colors.faint;
            return (
              <Pressable key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
                <View style={[styles.tabIndicator, active && { backgroundColor: colors.accent }]} />
                <TabIcon tabKey={t.key} color={tint} />
                <Text style={[styles.tabLabel, active && { color: colors.accent, fontWeight: '800' }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView key={themeMode} style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style={themeMode === 'light' ? 'dark' : 'light'} />
        {content}
        <Modal visible={!!detail} animationType="slide" onRequestClose={() => setDetail(null)}>
          <SafeAreaProvider>
            <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
              {detail && game && (
                <MatchResultScreen
                  game={game}
                  match={detail}
                  continueLabel="Kapat"
                  onContinue={() => setDetail(null)}
                  onOpenMatch={setDetail}
                />
              )}
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingTop: 2,
    paddingBottom: 6,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingTop: 4 },
  tabIndicator: {
    width: 24,
    height: 2.5,
    borderRadius: 2,
    marginBottom: 2,
    backgroundColor: 'transparent',
  },
  tabLabel: { color: colors.faint, fontSize: 10, fontWeight: '600', letterSpacing: 0.2 },
}));
