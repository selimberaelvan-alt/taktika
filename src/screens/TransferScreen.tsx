import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ContractModal } from '../components/ContractModal';
import { IncomingOfferModal } from '../components/IncomingOfferModal';
import { NegotiationModal } from '../components/NegotiationModal';
import { PlayerProfileModal } from '../components/PlayerProfileModal';
import { TeamBadge } from '../components/TeamBadge';
import { LEAGUES } from '../data/teams';
import { isTransferWindowOpen } from '../game/career';
import {
  DEFAULT_FOREIGN_RULES,
  formatAnnualWage,
  formatMoney,
  MIN_GK,
  playerValue,
  playerWage,
  SQUAD_MAX,
  SQUAD_MIN,
  squadWeeklyWage,
  WEEKS_PER_YEAR,
} from '../game/finance';
import { POSITIONS } from '../game/lineup';
import { playerRole } from '../game/positions';
import { isRival, NegotiationSession, startNegotiation } from '../game/negotiation';
import { GameState, IncomingOffer, LeagueId, Player, Position } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

type Mode = 'buy' | 'free' | 'offers' | 'sell';
type AgeFilter = 'ALL' | 'U21' | '22_26' | '27_30' | '31P';

const AGE_FILTERS: { id: AgeFilter; label: string }[] = [
  { id: 'ALL', label: 'Yaş: Tümü' },
  { id: 'U21', label: '≤21' },
  { id: '22_26', label: '22–26' },
  { id: '27_30', label: '27–30' },
  { id: '31P', label: '31+' },
];

const matchesAge = (age: number, f: AgeFilter) => {
  if (f === 'U21') return age <= 21;
  if (f === '22_26') return age >= 22 && age <= 26;
  if (f === '27_30') return age >= 27 && age <= 30;
  if (f === '31P') return age >= 31;
  return true;
};

export function TransferScreen({
  game,
  onBuy,
  onSell,
  onLoanOut,
  onLoanIn,
  onSignFree,
  onSignBosman,
  onToggleShortlist,
  onBlockTransfer,
  onUpdateOffer,
  onAcceptOffer,
  onRejectOffer,
}: {
  game: GameState;
  onBuy: (playerId: string, cashPrice: number, contractYears: number, wage: number, swapPlayerId?: string, releaseClause?: number) => void;
  onSell: (playerId: string, price: number) => void;
  onLoanOut: (playerId: string) => void;
  onLoanIn: (playerId: string, loanFee: number, wagePct: number, buyOption?: number, mandatory?: boolean) => void;
  onSignFree: (playerId: string, years: number, wage: number, releaseClause?: number) => void;
  onSignBosman: (playerId: string, years: number, wage: number, releaseClause?: number) => void;
  onToggleShortlist: (playerId: string) => void;
  onBlockTransfer: (playerId: string) => void;
  onUpdateOffer: (offer: IncomingOffer) => void;
  onAcceptOffer: (offer: IncomingOffer) => void;
  onRejectOffer: (offerId: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('buy');
  const [onlyShortlist, setOnlyShortlist] = useState(false);
  const windowInfo = isTransferWindowOpen(game.currentWeek, game.totalWeeks);
  const shortlistSet = useMemo(() => new Set(game.shortlist ?? []), [game.shortlist]);
  const preContractSet = useMemo(
    () => new Set((game.preContracts ?? []).map((pc) => pc.playerId)),
    [game.preContracts],
  );
  /** Bosman kuralı: sezonun ikinci yarısından itibaren (Ocak–Mayıs, son 6 ay) aktif */
  const bosmanOpen = game.currentWeek >= Math.floor(game.totalWeeks * 0.5);
  const foreignRule = game.foreignRules?.[game.leagueId] ?? DEFAULT_FOREIGN_RULES[game.leagueId];
  const curWages = useMemo(() => squadWeeklyWage(game.players, game.userTeamId), [game.players, game.userTeamId]);
  const wageBudget = game.wageBudget ?? curWages + 0.2;
  const remainingWageBudget = Math.max(0, wageBudget - curWages);
  const [leagueFilter, setLeagueFilter] = useState<LeagueId | 'ALL'>('ALL');
  const [posFilter, setPosFilter] = useState<Position | 'ALL'>('ALL');
  const [ageFilter, setAgeFilter] = useState<AgeFilter>('ALL');
  const [minRating, setMinRating] = useState<number>(0);
  const [onlyExpiring, setOnlyExpiring] = useState(false);
  const [listFilter, setListFilter] = useState<'ALL' | 'sale' | 'loan'>('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const activeDetailCount =
    (mode === 'buy' && leagueFilter !== 'ALL' ? 1 : 0) +
    (ageFilter !== 'ALL' ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (mode === 'buy' && onlyExpiring ? 1 : 0) +
    (mode === 'buy' && listFilter !== 'ALL' ? 1 : 0);
  const [query, setQuery] = useState('');
  const [session, setSession] = useState<NegotiationSession | null>(null);
  const [freeTarget, setFreeTarget] = useState<Player | null>(null);
  const [bosmanTarget, setBosmanTarget] = useState<Player | null>(null);
  const [profileTarget, setProfileTarget] = useState<Player | null>(null);
  const [activeOfferId, setActiveOfferId] = useState<string | null>(null);

  const teamMap = useMemo(() => new Map(game.teams.map((t) => [t.id, t])), [game.teams]);
  const playerMap = useMemo(() => new Map(game.players.map((p) => [p.id, p])), [game.players]);
  const myTeam = teamMap.get(game.userTeamId)!;
  const mySquad = useMemo(
    () => game.players.filter((p) => p.teamId === game.userTeamId),
    [game.players, game.userTeamId],
  );
  const myGkCount = useMemo(() => mySquad.filter((p) => p.pos === 'KL').length, [mySquad]);
  const myForeignCount = useMemo(
    () => mySquad.filter((p) => p.nationality && p.nationality !== game.leagueId).length,
    [mySquad, game.leagueId],
  );
  const freeAgents = useMemo(() => game.players.filter((p) => p.teamId === 'FREE'), [game.players]);
  const incomingOffers = game.incomingOffers ?? [];
  const selectedOffer = activeOfferId ? incomingOffers.find((o) => o.id === activeOfferId) ?? null : null;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base =
      mode === 'buy'
        ? game.players.filter((p) => p.teamId !== game.userTeamId && p.teamId !== 'FREE')
        : mode === 'free'
          ? freeAgents
          : mySquad;

    return base
      .filter((p) => {
        if (mode !== 'buy' || leagueFilter === 'ALL') return true;
        return teamMap.get(p.teamId)?.leagueId === leagueFilter;
      })
      .filter((p) => (posFilter === 'ALL' ? true : p.pos === posFilter))
      .filter((p) => matchesAge(p.age, ageFilter))
      .filter((p) => (minRating > 0 ? p.rating >= minRating : true))
      .filter((p) => (mode === 'buy' && onlyExpiring ? p.contractYears === 1 : true))
      .filter((p) =>
        mode === 'buy' && listFilter === 'sale'
          ? Boolean(p.forSale)
          : mode === 'buy' && listFilter === 'loan'
            ? Boolean(p.forLoan)
            : true,
      )
      .filter((p) => (mode === 'buy' && onlyShortlist ? shortlistSet.has(p.id) : true))
      .filter((p) => (mode === 'buy' && onlyAffordable ? playerValue(p) <= game.money : true))
      .filter((p) => {
        if (!q) return true;
        const t = teamMap.get(p.teamId);
        return p.name.toLowerCase().includes(q) || (t?.name.toLowerCase().includes(q) ?? false);
      })
      .sort((a, b) => b.rating - a.rating || a.age - b.age);
  }, [
    game.players,
    game.userTeamId,
    game.money,
    mySquad,
    freeAgents,
    mode,
    leagueFilter,
    posFilter,
    ageFilter,
    minRating,
    onlyExpiring,
    listFilter,
    onlyShortlist,
    shortlistSet,
    onlyAffordable,
    query,
    teamMap,
  ]);

  const handleOpenNegotiation = (p: Player) => {
    if (!windowInfo.open) {
      Alert.alert('Transfer Penceresi Kapalı', 'Kulüpler arası transfer sadece Ağustos ve Ocak aylarında yapılabilir. Serbest oyuncuları her zaman imzalayabilirsin.');
      return;
    }
    if (mySquad.length >= SQUAD_MAX) {
      Alert.alert('Kadro Dolu', `En fazla ${SQUAD_MAX} oyuncu bulundurabilirsin. Önce oyuncu sat.`);
      return;
    }
    if (p.nationality && p.nationality !== game.leagueId && myForeignCount >= foreignRule.maxSquad) {
      Alert.alert(
        'Yabancı Kontenjanı Dolu',
        `Kadronuzda en fazla ${foreignRule.maxSquad} yabancı olabilir (${myForeignCount}/${foreignRule.maxSquad}). Önce bir yabancı oyuncu sat veya takas et.`,
      );
      return;
    }
    const blockedUntil = game.blockedTransfers?.[p.id];
    if (blockedUntil && game.currentWeek < blockedUntil) {
      Alert.alert(
        'Görüşme Kapalı',
        `Bu oyuncu için pazarlık çökmüştü. ${blockedUntil}. haftadan itibaren tekrar teklif yapabilirsin.`,
      );
      return;
    }
    const seller = teamMap.get(p.teamId)!;
    const sellerSquad = game.players.filter((x) => x.teamId === p.teamId);
    if (sellerSquad.length <= SQUAD_MIN) {
      Alert.alert('Kulüp Satmıyor', 'Rakip kulübün kadrosu minimum sınırda.');
      return;
    }
    if (p.pos === 'KL' && sellerSquad.filter((x) => x.pos === 'KL').length <= MIN_GK) {
      Alert.alert('Kulüp Satmıyor', 'Rakip kulüp yedek kalecisi kalmayacağı için satmıyor.');
      return;
    }

    setSession(startNegotiation(p, seller, myTeam));
  };

  const handleLoanInTap = (p: Player) => {
    if (!windowInfo.open) {
      Alert.alert('Transfer Penceresi Kapalı', `${windowInfo.label}. Kiralama sadece transfer döneminde yapılabilir.`);
      return;
    }
    if (mySquad.length >= SQUAD_MAX) {
      Alert.alert('Kadro Dolu', `En fazla ${SQUAD_MAX} oyuncu bulundurabilirsin.`);
      return;
    }
    if (p.nationality && p.nationality !== game.leagueId && myForeignCount >= foreignRule.maxSquad) {
      Alert.alert('Yabancı Sınırı', `Kadronuzda en fazla ${foreignRule.maxSquad} yabancı bulunabilir.`);
      return;
    }
    const sellerSquad = game.players.filter((x) => x.teamId === p.teamId);
    if (sellerSquad.length <= SQUAD_MIN || (p.pos === 'KL' && sellerSquad.filter((x) => x.pos === 'KL').length <= MIN_GK)) {
      Alert.alert('Kulüp Kiralamıyor', 'Rakip kulübün kadrosu minimum sınırda.');
      return;
    }
    const wage = playerWage(p);
    if (wage > remainingWageBudget + 0.0005) {
      Alert.alert('Maaş Bütçesi Yetersiz', `Bu oyuncunun yıllık maaşı (${formatAnnualWage(wage)}) kalan maaş bütçeni aşıyor.`);
      return;
    }
    const val = playerValue(p);
    const sellerTeam = game.teams.find((t) => t.id === p.teamId);
    const youthDiv2Discount = (game.division ?? 1) === 2 && p.age <= 22 && (sellerTeam?.division ?? 1) === 1;
    const loanFee = Math.max(0.2, Math.round(val * (youthDiv2Discount ? 0.072 : 0.12) * 10) / 10);
    const buyOption = Math.max(0.5, Math.round(val * 1.15 * 10) / 10);
    Alert.alert(
      'Satın Alma Opsiyonlu Kiralama',
      `${p.name} (${p.rating} · ${p.age}y) 1 sezonluğuna kiralanacak:${youthDiv2Discount ? '\n✨ 2. Lig Genç Gelişim İndirimi (-%40) uygulandı!' : ''}\n\n• Kiralama Bedeli: ${formatMoney(loanFee)}\n• Yıllık Maaş: ${formatAnnualWage(wage)}\n• Satın Alma Opsiyonu: ${formatMoney(buyOption)}`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: `Kirala (${formatMoney(loanFee)})`, onPress: () => onLoanIn(p.id, loanFee, 60, buyOption, false) },
      ],
    );
  };

  const handleSignFreeTap = (p: Player) => {
    if (mySquad.length >= SQUAD_MAX) {
      Alert.alert('Kadro Dolu', `En fazla ${SQUAD_MAX} oyuncu bulundurabilirsin.`);
      return;
    }
    if (p.nationality && p.nationality !== game.leagueId && myForeignCount >= foreignRule.maxSquad) {
      Alert.alert(
        'Yabancı Kontenjanı Dolu',
        `Kadronuzda en fazla ${foreignRule.maxSquad} yabancı olabilir (${myForeignCount}/${foreignRule.maxSquad}).`,
      );
      return;
    }
    setFreeTarget(p);
  };

  const handleSell = (p: Player) => {
    if (!windowInfo.open) {
      Alert.alert('Transfer Penceresi Kapalı', 'Oyuncu satışı sadece Ağustos ve Ocak aylarında yapılabilir.');
      return;
    }
    if (mySquad.length <= SQUAD_MIN) {
      Alert.alert('Satılamaz', `Kadroda en az ${SQUAD_MIN} oyuncu bulunmalıdır.`);
      return;
    }
    if (p.pos === 'KL' && myGkCount <= MIN_GK) {
      Alert.alert('Satılamaz', `Kadroda en az ${MIN_GK} kaleci bulunmalıdır.`);
      return;
    }
    const price = playerValue(p);
    Alert.alert(
      'Oyuncu Sat',
      `${p.name} (${p.pos}, ${p.rating}) oyuncusunu ${formatMoney(price)} karşılığında satmak istiyor musun?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Sat', style: 'destructive', onPress: () => onSell(p.id, price) },
      ],
    );
  };

  const handleAcceptIncoming = (offer: IncomingOffer) => {
    const p = playerMap.get(offer.playerId);
    if (!p) return;
    if (mySquad.length <= SQUAD_MIN) {
      Alert.alert('Satılamaz', `Kadroda en az ${SQUAD_MIN} oyuncu bulunmalıdır.`);
      return;
    }
    if (p.pos === 'KL' && myGkCount <= MIN_GK) {
      Alert.alert('Satılamaz', `Kadroda en az ${MIN_GK} kaleci bulunmalıdır.`);
      return;
    }
    onAcceptOffer(offer);
    setActiveOfferId(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Transfer</Text>
          <View style={styles.budgetPill}>
            <Text style={styles.budgetLbl}>BÜTÇE</Text>
            <Text style={[styles.budgetVal, game.money < 0 && { color: colors.red }]}>
              {formatMoney(game.money)}
            </Text>
          </View>
        </View>
        <Text style={styles.sub}>
          Kadro: {mySquad.length}/{SQUAD_MAX} · Yabancı: {myForeignCount}/{foreignRule.maxSquad} · Yıllık Maaş:{' '}
          {formatMoney(curWages * WEEKS_PER_YEAR)}/{formatMoney(wageBudget * WEEKS_PER_YEAR)}
        </Text>
        <Text
          style={{
            color: windowInfo.deadlineDay ? colors.yellow : windowInfo.open ? colors.accent : '#FF9F43',
            fontSize: 11,
            fontWeight: '800',
            marginTop: 4,
          }}
        >
          {windowInfo.deadlineDay ? '' : windowInfo.open ? '🟢 ' : '🔒 '}
          {windowInfo.label}
        </Text>

        {/* 4 Sekme */}
        <View style={styles.seg}>
          {(
            [
              ['buy', 'Pazar'],
              ['free', `Serbest (${freeAgents.length})`],
              ['offers', `Teklif (${incomingOffers.length})`],
              ['sell', 'Sat'],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[styles.segBtn, mode === m && styles.segActive]}>
              <Text style={[styles.segTxt, mode === m && { color: colors.onAccent }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {mode !== 'offers' && (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Oyuncu veya kulüp ara..."
              placeholderTextColor={colors.faint}
              style={styles.search}
            />

            <View style={styles.filters}>
              {(['ALL', ...POSITIONS] as const).map((pos) => {
                const active = posFilter === pos;
                return (
                  <Pressable
                    key={pos}
                    onPress={() => setPosFilter(pos)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent : colors.surface,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipTxt, { color: active ? colors.onAccent : colors.muted }]}>
                      {pos === 'ALL' ? 'Tümü' : pos}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.filters, { alignItems: 'center' }]}>
              {mode === 'buy' && (
                <>
                  <Pressable
                    onPress={() => setOnlyAffordable((v) => !v)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: onlyAffordable ? colors.accent : colors.surface,
                        borderColor: onlyAffordable ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipTxt, { color: onlyAffordable ? colors.onAccent : colors.muted }]}>
                      € Uygun
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setOnlyShortlist((v) => !v)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: onlyShortlist ? colors.accent : colors.surface,
                        borderColor: onlyShortlist ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipTxt, { color: onlyShortlist ? colors.onAccent : colors.muted }]}>
                      ⭐ Takip ({shortlistSet.size})
                    </Text>
                  </Pressable>
                </>
              )}
              <Pressable
                onPress={() => setFilterOpen(true)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: activeDetailCount > 0 ? colors.accentBg : colors.surface,
                    borderColor: activeDetailCount > 0 ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipTxt, { color: activeDetailCount > 0 ? colors.accent : colors.text }]}>
                  🎛️ Gözlemci Filtresi{activeDetailCount > 0 ? ` (${activeDetailCount})` : ''}
                </Text>
              </Pressable>
              <Text style={{ color: colors.faint, fontSize: 11, fontWeight: '700', marginLeft: 'auto' }}>
                {list.length}
              </Text>
            </View>
          </>
        )}
      </View>

      {mode === 'offers' ? (
        <FlatList
          data={incomingOffers}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 40, gap: space.sm }}
          ListEmptyComponent={
            <Text style={styles.empty}>
              Şu an oyuncularına gelen transfer teklifi yok. Haftalar ilerledikçe kulüpler teklif gönderecektir.
            </Text>
          }
          renderItem={({ item: o }) => {
            const p = playerMap.get(o.playerId);
            const buyer = teamMap.get(o.buyerTeamId);
            if (!p || !buyer) return null;
            return (
              <Pressable onPress={() => setActiveOfferId(o.id)} style={styles.row}>
                <TeamBadge team={buyer} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {buyer.name} · Güç {p.rating} · Değer {formatMoney(playerValue(p))}
                  </Text>
                </View>
                <View style={[styles.actionBtn, styles.buyBtn]}>
                  <Text style={[styles.actionPrice, { color: colors.onAccent }]}>{formatMoney(o.currentOffer)}</Text>
                  <Text style={[styles.actionLbl, { color: colors.onAccent }]}>PAZARLIK</Text>
                </View>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={list}
          extraData={`${onlyAffordable}-${onlyShortlist}-${posFilter}-${ageFilter}-${minRating}-${onlyExpiring}-${listFilter}-${leagueFilter}-${game.money}`}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 40, gap: space.sm }}
          initialNumToRender={16}
          maxToRenderPerBatch={14}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.empty}>Uygun oyuncu bulunamadı.</Text>}
          renderItem={({ item: p }) => {
            const t = teamMap.get(p.teamId);
            const val = playerValue(p);
            const rival = mode === 'buy' && t ? isRival(t, myTeam) : false;
            const blockedUntil = game.blockedTransfers?.[p.id];
            const isBlocked = mode === 'buy' && !!blockedUntil && game.currentWeek < blockedUntil;

            return (
              <View style={[styles.row, isBlocked && { opacity: 0.55 }]}>
                <Pressable
                  onPress={() => setProfileTarget(p)}
                  style={[styles.ratingBox, { borderColor: ratingColor(p.rating) }]}
                >
                  <Text style={[styles.ratingVal, { color: ratingColor(p.rating) }]}>{p.rating}</Text>
                  <Text style={styles.ratingPos}>{playerRole(p)}</Text>
                  {p.age <= 24 && (p.potential ?? p.rating) > p.rating && (
                    <Text style={{ color: colors.accent, fontSize: 8, fontWeight: '800' }}>↑{p.potential}</Text>
                  )}
                </Pressable>
                <Pressable onPress={() => setProfileTarget(p)} style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {shortlistSet.has(p.id) ? '⭐ ' : ''}
                    {p.name}
                    {mode === 'buy' && p.forSale && <Text style={{ color: colors.accent, fontSize: 10 }}>  🏷️ SATILIK</Text>}
                    {mode === 'buy' && p.forLoan && <Text style={{ color: colors.blue, fontSize: 10 }}>  🤝 KİRALIK</Text>}
                    {rival && <Text style={{ color: colors.red, fontSize: 10 }}>  RAKİP</Text>}
                    {p.contractYears === 1 && mode !== 'free' && (
                      <Text style={{ color: colors.yellow, fontSize: 10 }}>  SON YIL</Text>
                    )}
                    {p.injured > 0 && <Text style={{ color: '#FF9F43', fontSize: 10 }}>  SAKAT</Text>}
                  </Text>
                  <View style={styles.clubLine}>
                    {t && <TeamBadge team={t} size={14} />}
                    <Text style={styles.meta} numberOfLines={1}>
                      {t ? t.name : 'Serbest Oyuncu'} · {p.age}y · {p.contractYears}y sözl.
                    </Text>
                  </View>
                  <Text style={[styles.meta, { marginTop: 2, fontSize: 10.5 }]} numberOfLines={1}>
                    💵 {formatAnnualWage(playerWage(p))}
                    {p.releaseClause && mode === 'buy' ? ` · 📜 ${formatMoney(p.releaseClause)}` : ''}
                    {(p.goals > 0 || p.assists > 0) ? ` · ⚽${p.goals}G ${p.assists}A` : ''}
                  </Text>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {mode === 'buy' && bosmanOpen && p.contractYears === 1 && !preContractSet.has(p.id) && (
                    <Pressable
                      onPress={() => setBosmanTarget(p)}
                      style={[styles.actionBtn, { minWidth: 56, backgroundColor: colors.bg, borderWidth: 1, borderColor: '#9B6BFF' }]}
                    >
                      <Text style={{ color: '#9B6BFF', fontSize: 11, fontWeight: '800' }}>€0</Text>
                      <Text style={{ color: '#9B6BFF', fontSize: 8, fontWeight: '800' }}>BOSMAN</Text>
                    </Pressable>
                  )}
                  {mode === 'buy' && preContractSet.has(p.id) && (
                    <View style={[styles.actionBtn, { minWidth: 62, backgroundColor: colors.accentBg, borderWidth: 1, borderColor: colors.accentDim }]}>
                      <Text style={{ color: colors.accent, fontSize: 9, fontWeight: '800' }}>ÖN SÖZ.</Text>
                    </View>
                  )}
                  {mode === 'sell' && p.age <= 23 && (
                    <Pressable
                      onPress={() => onLoanOut(p.id)}
                      style={[styles.actionBtn, { minWidth: 54, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.blue }]}
                    >
                      <Text style={{ color: colors.blue, fontSize: 10, fontWeight: '800' }}>KİRALA</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() =>
                      mode === 'buy'
                        ? handleOpenNegotiation(p)
                        : mode === 'free'
                          ? handleSignFreeTap(p)
                          : handleSell(p)
                    }
                    style={[
                      styles.actionBtn,
                      mode === 'sell'
                        ? styles.sellBtn
                        : isBlocked
                          ? styles.disabledBtn
                          : rival
                            ? styles.rivalBtn
                            : styles.buyBtn,
                    ]}
                  >
                    <Text
                      style={[
                        styles.actionPrice,
                        (mode === 'buy' || mode === 'free') && !isBlocked && !rival && { color: colors.onAccent },
                        mode === 'buy' && rival && { color: colors.text },
                        mode === 'sell' && { color: colors.text },
                        isBlocked && { color: colors.faint },
                      ]}
                    >
                      {mode === 'free' ? '€0' : formatMoney(val)}
                    </Text>
                    <Text
                      style={[
                        styles.actionLbl,
                        (mode === 'buy' || mode === 'free') && !isBlocked && !rival && { color: colors.onAccent },
                        mode === 'buy' && rival && { color: colors.red },
                        mode === 'sell' && { color: colors.red },
                        isBlocked && { color: colors.faint },
                      ]}
                    >
                      {mode === 'sell' ? 'SAT' : mode === 'free' ? 'İMZALA' : isBlocked ? 'KAPALI' : 'PAZARLIK'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <NegotiationModal
        session={session}
        budget={game.money}
        remainingWageBudget={remainingWageBudget}
        mySquad={mySquad}
        onChange={setSession}
        onAccept={(playerId, cashPrice, contractYears, wage, swapPlayerId, releaseClause) => {
          onBuy(playerId, cashPrice, contractYears, wage, swapPlayerId, releaseClause);
          setSession(null);
        }}
        onLoanIn={(playerId, loanFee, wagePct, buyOption, mandatory) => {
          onLoanIn(playerId, loanFee, wagePct, buyOption, mandatory);
          setSession(null);
        }}
        onClose={(collapsedId) => {
          if (collapsedId) onBlockTransfer(collapsedId);
          setSession(null);
        }}
      />

      <ContractModal
        player={freeTarget}
        mode="freeAgent"
        buyerTeam={teamMap.get(game.userTeamId) ?? null}
        availableWageSpace={(game.wageBudget ?? 1) - squadWeeklyWage(game.players, game.userTeamId)}
        onSign={onSignFree}
        onClose={() => setFreeTarget(null)}
      />

      <ContractModal
        player={bosmanTarget}
        mode="bosman"
        buyerTeam={teamMap.get(game.userTeamId) ?? null}
        currentTeam={bosmanTarget ? teamMap.get(bosmanTarget.teamId) ?? null : null}
        availableWageSpace={(game.wageBudget ?? 1) - squadWeeklyWage(game.players, game.userTeamId)}
        onSign={onSignBosman}
        onClose={() => setBosmanTarget(null)}
      />

      <PlayerProfileModal
        player={profileTarget}
        team={profileTarget ? teamMap.get(profileTarget.teamId) ?? null : null}
        shortlisted={profileTarget ? shortlistSet.has(profileTarget.id) : false}
        onToggleShortlist={profileTarget && profileTarget.teamId !== game.userTeamId ? onToggleShortlist : undefined}
        onClose={() => setProfileTarget(null)}
      />

      <IncomingOfferModal
        offer={selectedOffer}
        player={selectedOffer ? playerMap.get(selectedOffer.playerId) ?? null : null}
        buyer={selectedOffer ? teamMap.get(selectedOffer.buyerTeamId) ?? null : null}
        onUpdate={onUpdateOffer}
        onAccept={handleAcceptIncoming}
        onReject={(id) => {
          onRejectOffer(id);
          setActiveOfferId(null);
        }}
        onClose={() => setActiveOfferId(null)}
      />
      {/* FM Tarzı Detaylı Gözlemci Filtresi Modalı */}
      <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.filterOverlay}>
          <View style={styles.filterSheet}>
            <View style={styles.filterHead}>
              <Text style={styles.filterTitle}>🎛️ Gözlemci Filtresi</Text>
              <Pressable onPress={() => setFilterOpen(false)} hitSlop={8}>
                <Text style={styles.filterClose}>✕</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
              {mode === 'buy' && (
                <View>
                  <Text style={styles.filterSection}>LİG</Text>
                  <View style={styles.filters}>
                    <Pressable
                      onPress={() => setLeagueFilter('ALL')}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: leagueFilter === 'ALL' ? colors.accent : colors.bg,
                          borderColor: leagueFilter === 'ALL' ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipTxt, { color: leagueFilter === 'ALL' ? colors.onAccent : colors.muted }]}>
                        Tüm Ligler
                      </Text>
                    </Pressable>
                    {LEAGUES.map((l) => {
                      const active = leagueFilter === l.id;
                      return (
                        <Pressable
                          key={l.id}
                          onPress={() => setLeagueFilter(l.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.accent : colors.bg,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}
                        >
                          <Text style={[styles.chipTxt, { color: active ? colors.onAccent : colors.muted }]}>{l.name}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              <View>
                <Text style={styles.filterSection}>YAŞ ARALIĞI</Text>
                <View style={styles.filters}>
                  {AGE_FILTERS.map((af) => {
                    const active = ageFilter === af.id;
                    return (
                      <Pressable
                        key={af.id}
                        onPress={() => setAgeFilter(af.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.accent : colors.bg,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.chipTxt, { color: active ? colors.onAccent : colors.muted }]}>
                          {af.id === 'ALL' ? 'Tümü' : af.id === 'U21' ? '≤21 Genç' : af.id === '31P' ? '31+ Tecrübeli' : af.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={styles.filterSection}>MİNİMUM GÜÇ (OVR)</Text>
                <View style={styles.filters}>
                  {[0, 68, 72, 76, 80, 84].map((r) => {
                    const active = minRating === r;
                    return (
                      <Pressable
                        key={r}
                        onPress={() => setMinRating(r)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.accent : colors.bg,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.chipTxt, { color: active ? colors.onAccent : colors.muted }]}>
                          {r === 0 ? 'Tümü' : `${r}+`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {mode === 'buy' && (
                <View>
                  <Text style={styles.filterSection}>TRANSFER / KİRALIK LİSTESİ</Text>
                  <View style={styles.filters}>
                    {(
                      [
                        ['ALL', 'Tümü'],
                        ['sale', '🏷️ Satılık Listesi'],
                        ['loan', '🤝 Kiralık Listesi'],
                      ] as const
                    ).map(([k, lbl]) => {
                      const active = listFilter === k;
                      return (
                        <Pressable
                          key={k}
                          onPress={() => setListFilter(k)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.accent : colors.bg,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}
                        >
                          <Text style={[styles.chipTxt, { color: active ? colors.onAccent : colors.muted }]}>{lbl}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {mode === 'buy' && (
                <View>
                  <Text style={styles.filterSection}>SÖZLEŞME DURUMU</Text>
                  <View style={styles.filters}>
                    <Pressable
                      onPress={() => setOnlyExpiring(false)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: !onlyExpiring ? colors.accent : colors.bg,
                          borderColor: !onlyExpiring ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipTxt, { color: !onlyExpiring ? colors.onAccent : colors.muted }]}>Tümü</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setOnlyExpiring(true)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: onlyExpiring ? colors.accent : colors.bg,
                          borderColor: onlyExpiring ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipTxt, { color: onlyExpiring ? colors.onAccent : colors.muted }]}>
                        ⏳ Son Yılı (Bosman / İndirimli)
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </ScrollView>

            <View style={styles.filterFooter}>
              <Pressable
                onPress={() => {
                  setLeagueFilter('ALL');
                  setAgeFilter('ALL');
                  setMinRating(0);
                  setOnlyExpiring(false);
                  setListFilter('ALL');
                }}
                style={[styles.filterFootBtn, { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '700' }}>Sıfırla</Text>
              </Pressable>
              <Pressable
                onPress={() => setFilterOpen(false)}
                style={[styles.filterFootBtn, { backgroundColor: colors.accent, flex: 1.4 }]}
              >
                <Text style={{ color: colors.onAccent, fontSize: 13, fontWeight: '800' }}>
                  Uygula ({list.length} oyuncu)
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const ratingColor = (r: number) =>
  r >= 78 ? colors.accent : r >= 68 ? colors.text : r >= 58 ? colors.muted : colors.faint;

const styles = makeStyles(() => ({
  top: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  budgetPill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'flex-end',
  },
  budgetLbl: { color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  budgetVal: { color: colors.accent, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginTop: space.md,
  },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
  segActive: { backgroundColor: colors.accent },
  segTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  search: {
    marginTop: space.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 14,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  ratingBox: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  ratingVal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  ratingPos: { color: colors.faint, fontSize: 9, fontWeight: '700' },
  name: { color: colors.text, fontSize: 14, fontWeight: '700' },
  clubLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  meta: { color: colors.muted, fontSize: 11, flexShrink: 1 },
  actionBtn: {
    minWidth: 74,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  buyBtn: { backgroundColor: colors.accent },
  rivalBtn: { backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.red },
  sellBtn: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  disabledBtn: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  actionPrice: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actionLbl: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8, marginTop: 1 },
  empty: { color: colors.faint, textAlign: 'center', marginTop: space.xl, paddingHorizontal: space.lg },
  filterOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    padding: space.md,
  },
  filterSheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    maxHeight: '80%',
  },
  filterHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.md,
  },
  filterTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  filterClose: { color: colors.muted, fontSize: 18, fontWeight: '700', paddingHorizontal: 4 },
  filterSection: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  filterFooter: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  filterFootBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
