import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AcademyView } from '../components/AcademyView';
import { ContractModal } from '../components/ContractModal';
import { PlayerProfileModal } from '../components/PlayerProfileModal';
import { Card, SectionTitle } from '../components/ui';
import { TRAINING_OPTIONS } from '../game/career';
import { DEFAULT_FOREIGN_RULES, formatMoney, playerValue, playerWage } from '../game/finance';
import {
  FORMATIONS,
  formationLabel,
  isAvailable,
  isOutOfPosition,
  pickStartingXI,
  POSITIONS,
  resolveLineup,
} from '../game/lineup';
import { playerRole } from '../game/positions';
import {
  describeTacticProfile,
  formationPositions,
  getTactic,
  normalizeTacticSettings,
  presetSettingsForTactic,
  TACTICS,
} from '../game/tactics';
import { Formation, GameState, Player, Position, Tactic, TacticSettings, TrainingFocus } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

const POS_LABEL: Record<Position, string> = {
  KL: 'Kaleci',
  DEF: 'Defans',
  OS: 'Orta Saha',
  FV: 'Forvet',
};

const shortName = (full: string) => {
  const parts = full.split(' ');
  return parts.length > 1 ? parts[parts.length - 1] : full;
};

export function SquadScreen({
  game,
  onFormation,
  onLineup,
  onTactic,
  onTacticSettings,
  onTraining,
  onRoles,
  onToggleForSale,
  onOfferContract,
  onRenewContract,
  onExerciseBuyOption,
  onSaveLineupPreset,
}: {
  game: GameState;
  onFormation: (f: Formation, nextLineup: string[]) => void;
  onLineup: (nextLineup: string[]) => void;
  onTactic: (t: Tactic) => void;
  onTacticSettings: (s: TacticSettings) => void;
  onTraining: (tr: TrainingFocus) => void;
  onRoles: (captainId?: string, penaltyTakerId?: string, freeKickTakerId?: string, cornerTakerId?: string) => void;
  onToggleForSale: (playerId: string) => void;
  onOfferContract: (prospectId: string, wageOffer: number) => { accepted: boolean; reason?: string };
  onRenewContract: (playerId: string, years: number, wage: number, releaseClause?: number) => void;
  onExerciseBuyOption: (playerId: string) => void;
  onSaveLineupPreset: (slot: 'main' | 'rotation', ids: string[]) => void;
}) {
  const [subTab, setSubTab] = useState<'squad' | 'tactics' | 'academy'>('squad');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renewPlayer, setRenewPlayer] = useState<Player | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [autoMenuOpen, setAutoMenuOpen] = useState(false);
  const myTeam = game.teams.find((t) => t.id === game.userTeamId) ?? null;
  const activeTactic = getTactic(game.tactic);
  const settings = normalizeTacticSettings(game.tacticSettings);
  const tacticProfile = useMemo(
    () => describeTacticProfile(game.tactic, settings),
    [game.tactic, settings],
  );
  const previewCoords = useMemo(
    () => formationPositions(game.formation, settings, game.tactic),
    [game.formation, settings, game.tactic],
  );
  const [boardW, setBoardW] = useState(300);
  const activeTraining = TRAINING_OPTIONS.find((x) => x.id === (game.training ?? 'balanced')) ?? TRAINING_OPTIONS[0];
  const loanedOut = useMemo(
    () => game.players.filter((p) => p.loanFromTeamId === game.userTeamId),
    [game.players, game.userTeamId],
  );

  const squad = useMemo(
    () => game.players.filter((p) => p.teamId === game.userTeamId),
    [game.players, game.userTeamId],
  );

  const foreignRule = game.foreignRules?.[game.leagueId] ?? DEFAULT_FOREIGN_RULES[game.leagueId];
  const xi = useMemo(
    () =>
      resolveLineup(
        game.players,
        game.userTeamId,
        game.lineup,
        game.formation,
        false,
        game.leagueId,
        foreignRule.maxXI,
      ),
    [game.players, game.userTeamId, game.lineup, game.formation, game.leagueId, foreignRule.maxXI],
  );
  const xiIds = useMemo(() => new Set(xi.map((p) => p.id)), [xi]);
  const xiForeignCount = useMemo(
    () => xi.filter((p) => p.nationality && p.nationality !== game.leagueId).length,
    [xi, game.leagueId],
  );
  const squadForeignCount = useMemo(
    () => squad.filter((p) => p.nationality && p.nationality !== game.leagueId).length,
    [squad, game.leagueId],
  );

  const bench = useMemo(
    () =>
      squad
        .filter((p) => !xiIds.has(p.id))
        .sort((a, b) => {
          const avA = isAvailable(a) ? 0 : 1;
          const avB = isAvailable(b) ? 0 : 1;
          if (avA !== avB) return avA - avB;
          return POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || b.rating - a.rating;
        }),
    [squad, xiIds],
  );

  const selectedPlayer = selectedId ? squad.find((p) => p.id === selectedId) ?? null : null;
  const totalWage = squad.reduce((s, p) => s + playerWage(p), 0);
  const avgXI = xi.length ? Math.round(xi.reduce((s, p) => s + p.rating, 0) / xi.length) : 0;

  const handleSelectFormation = (f: Formation) => {
    setSelectedId(null);
    const autoXI = pickStartingXI(game.players, game.userTeamId, f, true, game.leagueId, foreignRule.maxXI).map((p) => p.id);
    onFormation(f, autoXI);
  };

  /** ⭐ As 11: her mevkide en yüksek reytingli oyuncuları kendi mevkisinde dizer */
  const handlePickMainXI = () => {
    setSelectedId(null);
    setAutoMenuOpen(false);
    const bestXI = pickStartingXI(game.players, game.userTeamId, game.formation, false, game.leagueId, foreignRule.maxXI).map((p) => p.id);
    onLineup(bestXI);
  };

  /** 🔄 Rotasyon 11: kondisyonu %75 altındaki oyuncuları çıkarıp yerine en yüksek reytingli dinç oyuncuyu alır */
  const handlePickRotationXI = () => {
    setSelectedId(null);
    setAutoMenuOpen(false);
    const isF = (p: Player) => Boolean(p.nationality && p.nationality !== game.leagueId);
    const current = [...xi];
    const usedIds = new Set(current.map((p) => p.id));
    let foreigns = current.filter(isF).length;
    const availSubs = squad.filter((p) => isAvailable(p) && !usedIds.has(p.id));

    const next = current.map((starter) => {
      if ((starter.stamina ?? 100) >= 75) return starter;
      const starterF = isF(starter);
      const canUse = (cand: Player) =>
        !usedIds.has(cand.id) &&
        (cand.stamina ?? 100) >= 75 &&
        (!isF(cand) || starterF || foreigns < foreignRule.maxXI);

      // Önce aynı mevkideki en yüksek reytingli dinç oyuncu
      const samePos = availSubs
        .filter((c) => c.pos === starter.pos && canUse(c))
        .sort((a, b) => b.rating - a.rating)[0];
      // Kaleci değilse ve aynı mevkide dinç yedek yoksa, en yüksek reytingli dinç saha oyuncusu
      const fallback =
        !samePos && starter.pos !== 'KL'
          ? availSubs.filter((c) => c.pos !== 'KL' && canUse(c)).sort((a, b) => b.rating - a.rating)[0]
          : undefined;
      const pick = samePos ?? fallback;
      if (!pick) return starter;

      usedIds.delete(starter.id);
      usedIds.add(pick.id);
      if (isF(pick) && !starterF) foreigns++;
      else if (!isF(pick) && starterF) foreigns--;
      return pick;
    });

    onLineup(next.map((p) => p.id));
  };

  const handleTapPlayer = (p: Player) => {
    if (!isAvailable(p)) {
      const reason = p.injured > 0 ? `Sakat (${p.injured} hafta)` : `Cezalı (${p.suspended} maç)`;
      Alert.alert(p.name, `Bu oyuncu şu an oynayamaz: ${reason}`);
      return;
    }

    if (!selectedPlayer) {
      setSelectedId(p.id);
      return;
    }

    if (selectedPlayer.id === p.id) {
      setSelectedId(null);
      return;
    }

    const aInXI = xiIds.has(selectedPlayer.id);
    const bInXI = xiIds.has(p.id);

    // İkisi de ilk 11'de veya ikisi de yedekteyse sadece seçimi değiştir
    if (aInXI === bInXI) {
      setSelectedId(p.id);
      return;
    }

    // Kaleci kuralı: sahada tam 1 kaleci olmalı
    if ((selectedPlayer.pos === 'KL') !== (p.pos === 'KL')) {
      Alert.alert('Geçersiz Değişim', 'Kaleci yalnızca başka bir kaleci ile değiştirilebilir.');
      setSelectedId(null);
      return;
    }

    const outId = aInXI ? selectedPlayer.id : p.id;
    const inId = aInXI ? p.id : selectedPlayer.id;
    const outP = aInXI ? selectedPlayer : p;
    const inP = aInXI ? p : selectedPlayer;
    const outIsForeign = Boolean(outP.nationality && outP.nationality !== game.leagueId);
    const inIsForeign = Boolean(inP.nationality && inP.nationality !== game.leagueId);
    if (inIsForeign && !outIsForeign && xiForeignCount >= foreignRule.maxXI) {
      Alert.alert(
        'Yabancı Sınırı',
        `Bu ligde ilk 11'de en fazla ${foreignRule.maxXI} yabancı oynayabilir (${xiForeignCount}/${foreignRule.maxXI}).`,
      );
      setSelectedId(null);
      return;
    }
    const nextIds = xi.map((x) => (x.id === outId ? inId : x.id));
    onLineup(nextIds);
    setSelectedId(null);
  };

  const rows: Position[] = ['FV', 'OS', 'DEF', 'KL'];

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Kadro</Text>
          <Text style={styles.sub}>
            Ort: <Text style={{ color: colors.accent, fontWeight: '700' }}>{avgXI}</Text> · Yabancı 11:{' '}
            <Text style={{ color: xiForeignCount >= foreignRule.maxXI ? colors.yellow : colors.text, fontWeight: '700' }}>
              {xiForeignCount}/{foreignRule.maxXI}
            </Text>{' '}
            (Kadro {squadForeignCount}/{foreignRule.maxSquad})
          </Text>
        </View>
        {subTab === 'squad' && (
          <Pressable onPress={() => setAutoMenuOpen((v) => !v)} style={styles.autoBtn}>
            <Text style={styles.autoBtnTxt}>Oto 11 {autoMenuOpen ? '▴' : '▾'}</Text>
          </Pressable>
        )}
      </View>

      {subTab === 'squad' && autoMenuOpen && (
        <View style={styles.autoDrop}>
          <Pressable onPress={handlePickMainXI} style={styles.autoDropItem}>
            <Text style={styles.autoDropTitle}>⭐ As 11</Text>
            <Text style={styles.autoDropSub}>Her mevkide en yüksek reytingli oyuncular</Text>
          </Pressable>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Pressable onPress={handlePickRotationXI} style={styles.autoDropItem}>
            <Text style={[styles.autoDropTitle, { color: colors.blue }]}>🔄 Rotasyon 11</Text>
            <Text style={styles.autoDropSub}>Kondisyonu %75 altındakiler yerine en iyi dinç yedekler</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.seg}>
        <Pressable
          onPress={() => setSubTab('squad')}
          style={[styles.segBtn, subTab === 'squad' && styles.segActive]}
        >
          <Text style={[styles.segTxt, subTab === 'squad' && { color: colors.onAccent }]}>A Takım</Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('tactics')}
          style={[styles.segBtn, subTab === 'tactics' && styles.segActive]}
        >
          <Text style={[styles.segTxt, subTab === 'tactics' && { color: colors.onAccent }]}>Taktik</Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('academy')}
          style={[styles.segBtn, subTab === 'academy' && styles.segActive]}
        >
          <Text style={[styles.segTxt, subTab === 'academy' && { color: colors.onAccent }]}>
            Akademi ({(game.academy ?? []).length})
          </Text>
        </Pressable>
      </View>

      {subTab === 'academy' ? (
        <AcademyView game={game} onOfferContract={onOfferContract} />
      ) : subTab === 'tactics' ? (
        <View>
          {/* Canlı Mini Taktik Tahtası Önizlemesi */}
          <View style={styles.tacBoard} onLayout={(e) => setBoardW(e.nativeEvent.layout.width)}>
            <View style={styles.tacMidLine} />
            <View style={styles.tacCircle} />
            {/* Savunma çizgisi göstergesi */}
            <View
              style={[
                styles.tacDefLine,
                {
                  left: Math.max(
                    24,
                    (previewCoords[2]?.[0] ?? 0.16) * boardW,
                  ),
                },
              ]}
            />
            {previewCoords.map(([px, py], i) => (
              <View
                key={i}
                style={[
                  styles.tacDot,
                  {
                    backgroundColor: i === 0 ? '#F5C518' : myTeam?.primary ?? colors.accent,
                    borderColor: myTeam?.secondary ?? '#FFFFFF',
                    left: Math.max(4, Math.min(boardW - 18, px * boardW - 7)),
                    top: Math.max(4, Math.min(116, py * 130 - 7)),
                  },
                ]}
              >
                <Text style={styles.tacDotTxt}>{i + 1}</Text>
              </View>
            ))}
            <View style={styles.tacBoardTag}>
              <Text style={styles.tacBoardTagTxt}>
                {game.formation} · {activeTactic.name} ·{' '}
                {settings.mentality === 'attacking'
                  ? 'Ofansif'
                  : settings.mentality === 'defensive'
                    ? 'Defansif'
                    : 'Dengeli'}
              </Text>
            </View>
          </View>

          <SectionTitle>Diziliş</SectionTitle>
          <View style={styles.chips}>
            {(Object.keys(FORMATIONS) as Formation[]).map((f) => {
              const active = f === game.formation;
              return (
                <Pressable
                  key={f}
                  onPress={() => handleSelectFormation(f)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && { color: colors.onAccent }]}>{f}</Text>
                </Pressable>
              );
            })}
          </View>

          <SectionTitle>Oyun Felsefesi</SectionTitle>
          <View style={styles.tacticGrid}>
            {TACTICS.map((t) => {
              const active = t.id === game.tactic;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onTactic(t.id)}
                  style={[styles.tacticChip, active && styles.tacticChipActive]}
                >
                  <Text style={[styles.tacticName, active && { color: colors.onAccent }]}>{t.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Card style={styles.tacticCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={[styles.tacticTagline, { flex: 1 }]}>{activeTactic.tagline}</Text>
              <Pressable
                onPress={() => onTacticSettings(presetSettingsForTactic(game.tactic))}
                style={styles.presetBtn}
              >
                <Text style={styles.presetBtnTxt}>Önerilen Ayar</Text>
              </Pressable>
            </View>
            <Text style={styles.tacticPro}>+ {activeTactic.pros}</Text>
            <Text style={styles.tacticCon}>- {activeTactic.cons}</Text>
          </Card>

          <SectionTitle>Detaylı Taktik Ayarları</SectionTitle>
          <Card style={{ gap: space.md }}>
            <SettingRow
              label="Mantalite"
              value={settings.mentality}
              options={[
                ['defensive', 'Defansif'],
                ['balanced', 'Dengeli'],
                ['attacking', 'Ofansif'],
              ]}
              onPick={(v) =>
                onTacticSettings({ ...settings, mentality: v as Required<TacticSettings>['mentality'] })
              }
            />
            <SettingRow
              label="Tempo"
              value={settings.tempo}
              options={[
                ['low', 'Düşük'],
                ['normal', 'Normal'],
                ['high', 'Yüksek'],
              ]}
              onPick={(v) => onTacticSettings({ ...settings, tempo: v as TacticSettings['tempo'] })}
            />
            <SettingRow
              label="Savunma Çizgisi"
              value={settings.line}
              options={[
                ['deep', 'Derin'],
                ['normal', 'Orta'],
                ['high', 'Önde (Ofsayt)'],
              ]}
              onPick={(v) => onTacticSettings({ ...settings, line: v as TacticSettings['line'] })}
            />
            <SettingRow
              label="Pas Tarzı"
              value={settings.passing}
              options={[
                ['short', 'Kısa Pas'],
                ['mixed', 'Karışık'],
                ['direct', 'Direkt Uzun'],
              ]}
              onPick={(v) => onTacticSettings({ ...settings, passing: v as TacticSettings['passing'] })}
            />
            <SettingRow
              label="Oyun Genişliği"
              value={settings.width}
              options={[
                ['narrow', 'Dar (Merkez)'],
                ['normal', 'Normal'],
                ['wide', 'Geniş (Kanat)'],
              ]}
              onPick={(v) => onTacticSettings({ ...settings, width: v as Required<TacticSettings>['width'] })}
            />
            <SettingRow
              label="Baskı Şiddeti"
              value={settings.pressing}
              options={[
                ['low', 'Düşük'],
                ['normal', 'Orta'],
                ['high', 'Şok Pres'],
              ]}
              onPick={(v) =>
                onTacticSettings({ ...settings, pressing: v as Required<TacticSettings>['pressing'] })
              }
            />
            <SettingRow
              label="Geriden Oyun Kurma"
              value={settings.buildUp}
              options={[
                ['shortFromBack', 'Kısa Pasla Çık'],
                ['balanced', 'Dengeli'],
                ['longClear', 'Uzun Vur'],
              ]}
              onPick={(v) =>
                onTacticSettings({ ...settings, buildUp: v as Required<TacticSettings>['buildUp'] })
              }
            />
            <SettingRow
              label="Hücum Odağı"
              value={settings.attackFocus}
              options={[
                ['center', 'Merkezden'],
                ['mixed', 'Karışık'],
                ['wings', 'Kanatlardan'],
              ]}
              onPick={(v) =>
                onTacticSettings({ ...settings, attackFocus: v as Required<TacticSettings>['attackFocus'] })
              }
            />
            <SettingRow
              label="Müdahale Sertliği"
              value={settings.tackling}
              options={[
                ['cautious', 'Temkinli'],
                ['normal', 'Normal'],
                ['aggressive', 'Sert'],
              ]}
              onPick={(v) =>
                onTacticSettings({ ...settings, tackling: v as Required<TacticSettings>['tackling'] })
              }
            />
          </Card>

          {/* Canlı Taktik Analizi: Güçlü Yanlar & Zayıf Noktalar */}
          <Card style={{ marginTop: space.sm, gap: 6 }}>
            <Text style={{ color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>
              CANLI TAKTİK ANALİZİ (2D MOTOR ETKİSİ)
            </Text>
            {tacticProfile.strengths.map((st, idx) => (
              <Text key={`s${idx}`} style={styles.tacticPro}>✅ {st}</Text>
            ))}
            {tacticProfile.risks.map((rk, idx) => (
              <Text key={`r${idx}`} style={styles.tacticCon}>⚠️ {rk}</Text>
            ))}
          </Card>

          <SectionTitle>Haftalık Antrenman & Roller</SectionTitle>
          <View style={styles.tacticGrid}>
            {TRAINING_OPTIONS.map((tr) => {
              const active = tr.id === (game.training ?? 'balanced');
              return (
                <Pressable
                  key={tr.id}
                  onPress={() => onTraining(tr.id)}
                  style={[styles.tacticChip, active && styles.tacticChipActive]}
                >
                  <Text style={[styles.tacticName, active && { color: colors.onAccent }]}>{tr.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>{activeTraining.desc}</Text>

          <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.sm }}>
            <Pressable
              onPress={() => {
                if (!xi.length) return;
                const idx = xi.findIndex((p) => p.id === game.captainId);
                const next = xi[(idx + 1) % xi.length];
                onRoles(next.id, game.penaltyTakerId, game.freeKickTakerId, game.cornerTakerId);
              }}
              style={styles.rolePill}
            >
              <Text style={styles.roleLbl}>KAPTAN (C)</Text>
              <Text style={styles.roleVal} numberOfLines={1}>
                {xi.find((p) => p.id === game.captainId)?.name ?? xi[0]?.name ?? '-'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const outfield = xi.filter((p) => p.pos !== 'KL');
                if (!outfield.length) return;
                const idx = outfield.findIndex((p) => p.id === game.penaltyTakerId);
                const next = outfield[(idx + 1) % outfield.length];
                onRoles(game.captainId, next.id, game.freeKickTakerId, game.cornerTakerId);
              }}
              style={styles.rolePill}
            >
              <Text style={styles.roleLbl}>PENALTICI (P)</Text>
              <Text style={styles.roleVal} numberOfLines={1}>
                {xi.find((p) => p.id === game.penaltyTakerId)?.name ?? xi.find((p) => p.pos !== 'KL')?.name ?? '-'}
              </Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>
            <Pressable
              onPress={() => {
                const outfield = xi.filter((p) => p.pos !== 'KL');
                if (!outfield.length) return;
                const idx = outfield.findIndex((p) => p.id === game.freeKickTakerId);
                const next = outfield[(idx + 1) % outfield.length];
                onRoles(game.captainId, game.penaltyTakerId, next.id, game.cornerTakerId);
              }}
              style={styles.rolePill}
            >
              <Text style={styles.roleLbl}>🎯 FRİKİKÇİ</Text>
              <Text style={styles.roleVal} numberOfLines={1}>
                {xi.find((p) => p.id === game.freeKickTakerId)?.name ?? xi.find((p) => p.pos === 'OS' || p.pos === 'FV')?.name ?? '-'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const outfield = xi.filter((p) => p.pos !== 'KL');
                if (!outfield.length) return;
                const idx = outfield.findIndex((p) => p.id === game.cornerTakerId);
                const next = outfield[(idx + 1) % outfield.length];
                onRoles(game.captainId, game.penaltyTakerId, game.freeKickTakerId, next.id);
              }}
              style={styles.rolePill}
            >
              <Text style={styles.roleLbl}>🚩 KORNERCİ</Text>
              <Text style={styles.roleVal} numberOfLines={1}>
                {xi.find((p) => p.id === game.cornerTakerId)?.name ?? xi.find((p) => p.pos === 'OS')?.name ?? '-'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>
            🤝 Takım Uyumu (Kimya): <Text style={{ color: colors.accent, fontWeight: '800' }}>%{game.cohesion ?? 80}</Text> — Birlikte oynadıkça artar, çok transfer yapılınca geçici düşer.
          </Text>
        </View>
      ) : (
        <>

      {selectedPlayer ? (
        <View style={styles.swapBanner}>
          <Text style={styles.swapText} numberOfLines={1}>
            <Text style={{ fontWeight: '800', color: colors.accent }}>{selectedPlayer.name}</Text> seçildi — değiştirmek
            için {xiIds.has(selectedPlayer.id) ? 'yedekten' : 'sahadan'} birine dokun
          </Text>
          <Pressable onPress={() => setSelectedId(null)} hitSlop={8}>
            <Text style={styles.cancelTxt}>İptal</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.hint}>Oyuncuları değiştirmek için sahadan ve yedeklerden birer oyuncuya dokun.</Text>
      )}

      {/* Minimal Koyu Saha Görünümü */}
      <View style={styles.pitch}>
        <View style={styles.pitchHalfLine} />
        <View style={styles.pitchCircle} />
        {rows.map((pos) => {
          const line = xi.filter((p) => p.pos === pos);
          return (
            <View key={pos} style={styles.pitchRow}>
              {line.map((p) => {
                const isSel = selectedId === p.id;
                const canSwap =
                  selectedPlayer &&
                  !xiIds.has(selectedPlayer.id) &&
                  (selectedPlayer.pos === 'KL') === (p.pos === 'KL');
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => handleTapPlayer(p)}
                    style={[
                      styles.node,
                      isSel && styles.nodeSelected,
                      canSwap && styles.nodeTarget,
                    ]}
                  >
                    <View style={[styles.nodeBadge, { borderColor: ratingColor(p.rating) }]}>
                      <Text style={[styles.nodeRating, { color: ratingColor(p.rating) }]}>{p.rating}</Text>
                    </View>
                    <Text style={styles.nodeName} numberOfLines={1}>
                      {shortName(p.name)}
                    </Text>
                    <View style={styles.miniBar}>
                      <View
                        style={[
                          styles.miniBarFill,
                          {
                            width: `${p.stamina ?? 100}%`,
                            backgroundColor: staminaColor(p.stamina ?? 100),
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.nodePos, { color: staminaColor(p.stamina ?? 100) }]}>
                      {playerRole(p)} · %{p.stamina ?? 100}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </View>

      <SectionTitle>Yedekler & Kadro ({bench.length})</SectionTitle>
      <Card style={{ padding: 0 }}>
        {bench.map((p, i) => {
          const avail = isAvailable(p);
          const isSel = selectedId === p.id;
          const canSwap =
            avail &&
            selectedPlayer &&
            xiIds.has(selectedPlayer.id) &&
            (selectedPlayer.pos === 'KL') === (p.pos === 'KL');
          return (
            <Pressable
              key={p.id}
              onPress={() => handleTapPlayer(p)}
              style={[
                styles.row,
                i < bench.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                isSel && { backgroundColor: colors.accentBg },
                canSwap && { backgroundColor: colors.surfaceAlt },
                !avail && { opacity: 0.55 },
              ]}
            >
              <View style={[styles.posTag, { borderColor: posColor(p.pos) }]}>
                <Text style={[styles.posTagTxt, { color: posColor(p.pos) }]}>{playerRole(p)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {p.name}
                  {p.loanFromTeamId && (
                    <Text style={{ color: colors.blue, fontSize: 10 }}>  KİRALIK</Text>
                  )}
                  {p.nationality && p.nationality !== game.leagueId && (
                    <Text style={{ color: colors.blue, fontSize: 10 }}>  YAB</Text>
                  )}
                  {(p.form ?? 0) > 0 && <Text style={{ color: colors.accent }}> ↑</Text>}
                  {(p.form ?? 0) < 0 && <Text style={{ color: colors.red }}> ↓</Text>}
                  {p.forSale && <Text style={{ color: colors.yellow, fontSize: 10 }}>  🏷️ SATILIK</Text>}
                  {(p.morale ?? 75) < 40 && <Text style={{ color: '#FF9F43', fontSize: 10 }}>  MUTSUZ</Text>}
                  {p.injured > 0 && (
                    <Text style={styles.inj}>  {p.injuryType ?? 'SAKAT'} ({p.injured} hf)</Text>
                  )}
                  {p.suspended > 0 && <Text style={styles.susp}>  CEZALI ({p.suspended})</Text>}
                </Text>
                <Text style={styles.meta}>
                  {p.age} yaş · {formatMoney(playerValue(p))} ·{' '}
                  <Text style={{ color: staminaColor(p.stamina ?? 100), fontWeight: '700' }}>
                    %{p.stamina ?? 100}
                  </Text>{' '}
                  ·{' '}
                  <Text style={{ color: p.contractYears <= 1 ? colors.red : colors.faint }}>
                    {p.contractYears}y
                  </Text>
                </Text>
              </View>
              <Pressable onPress={() => setProfilePlayer(p)} style={styles.renewBtn} hitSlop={6}>
                <Text style={styles.renewTxt}>i</Text>
              </Pressable>
              {p.loanFromTeamId && p.loanBuyOption ? (
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      'Satın Alma Opsiyonunu Kullan',
                      `${p.name} (${p.rating}) için ${formatMoney(p.loanBuyOption!)} ödeyerek bonservisini kalıcı olarak almak istiyor musun?`,
                      [
                        { text: 'Vazgeç', style: 'cancel' },
                        { text: `Al (${formatMoney(p.loanBuyOption!)})`, onPress: () => onExerciseBuyOption(p.id) },
                      ],
                    )
                  }
                  style={[styles.renewBtn, { borderColor: colors.accentDim }]}
                  hitSlop={6}
                >
                  <Text style={[styles.renewTxt, { color: colors.accent }]}>Al {formatMoney(p.loanBuyOption)}</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setRenewPlayer(p)} style={styles.renewBtn} hitSlop={6}>
                  <Text style={[styles.renewTxt, p.contractYears <= 1 && { color: colors.red }]}>Söz.</Text>
                </Pressable>
              )}
              <Text style={[styles.rating, { color: ratingColor(p.rating) }]}>
                {p.rating}
                {p.lastDelta && p.lastDelta !== 0 ? (
                  <Text style={{ fontSize: 10, color: p.lastDelta > 0 ? colors.accent : colors.red }}>
                    {p.lastDelta > 0 ? `+${p.lastDelta}` : p.lastDelta}
                  </Text>
                ) : null}
              </Text>
            </Pressable>
          );
        })}
      </Card>

      <SectionTitle>İlk 11 İstatistikleri</SectionTitle>
      <Card style={{ padding: 0 }}>
        {xi.map((p, i) => (
          <Pressable
            key={p.id}
            onPress={() => handleTapPlayer(p)}
            style={[
              styles.row,
              i < xi.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
              selectedId === p.id && { backgroundColor: colors.accentBg },
            ]}
          >
            <View style={[styles.posTag, { borderColor: posColor(p.pos) }]}>
              <Text style={[styles.posTagTxt, { color: posColor(p.pos) }]}>{playerRole(p)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {p.name}
                {isOutOfPosition(p, i, game.formation) && (
                  <Text style={{ color: colors.yellow, fontSize: 10 }}>  ⚠️ MEVKİ DIŞI</Text>
                )}
                {p.forSale && <Text style={{ color: colors.yellow, fontSize: 10 }}>  🏷️ SATILIK</Text>}
              </Text>
              <Text style={styles.meta}>
                {POS_LABEL[p.pos]} · {p.age} yaş{p.potential > p.rating ? ` · Pot ${p.potential}` : ''} ·{' '}
                <Text style={{ color: staminaColor(p.stamina ?? 100), fontWeight: '700' }}>%{p.stamina ?? 100}</Text> ·{' '}
                <Text style={{ color: p.contractYears <= 1 ? colors.red : colors.faint }}>{p.contractYears}y</Text> ·{' '}
                {formatMoney(playerValue(p))}
              </Text>
            </View>
            <Pressable onPress={() => setRenewPlayer(p)} style={styles.renewBtn} hitSlop={6}>
              <Text style={[styles.renewTxt, p.contractYears <= 1 && { color: colors.red }]}>Söz.</Text>
            </Pressable>
            <Text style={[styles.rating, { color: ratingColor(p.rating) }]}>{p.rating}</Text>
          </Pressable>
        ))}
      </Card>
      {loanedOut.length > 0 && (
        <>
          <SectionTitle>Kiradaki Oyuncular ({loanedOut.length})</SectionTitle>
          <Card style={{ gap: 6 }}>
            {loanedOut.map((p) => {
              const club = game.teams.find((t) => t.id === p.teamId);
              return (
                <Text key={p.id} style={styles.meta}>
                  ✈️ <Text style={{ color: colors.text, fontWeight: '700' }}>{p.name}</Text> ({p.rating}/{p.potential}) →{' '}
                  {club?.name ?? '-'}
                </Text>
              );
            })}
          </Card>
        </>
      )}
        </>
      )}
      <ContractModal
        player={renewPlayer}
        mode="renew"
        onSign={onRenewContract}
        onClose={() => setRenewPlayer(null)}
      />
      <PlayerProfileModal
        player={profilePlayer ? (game.players.find((x) => x.id === profilePlayer.id) ?? profilePlayer) : null}
        team={myTeam}
        onToggleForSale={onToggleForSale}
        onClose={() => setProfilePlayer(null)}
      />
    </ScrollView>
  );
}

const staminaColor = (s: number) => (s >= 75 ? colors.accent : s >= 50 ? colors.yellow : colors.red);

function SettingRow({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onPick: (val: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {options.map(([k, txt]) => {
          const active = value === k;
          return (
            <Pressable
              key={k}
              onPress={() => onPick(k)}
              style={[
                {
                  flex: 1,
                  paddingVertical: 7,
                  borderRadius: radius.sm,
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                },
                active && { backgroundColor: colors.accent, borderColor: colors.accent },
              ]}
            >
              <Text style={{ color: active ? colors.onAccent : colors.text, fontSize: 11, fontWeight: '700' }}>
                {txt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const ratingColor = (r: number) =>
  r >= 78 ? colors.accent : r >= 68 ? colors.text : r >= 58 ? colors.muted : colors.faint;

const posColor = (pos: Position) =>
  pos === 'KL' ? colors.yellow : pos === 'DEF' ? colors.blue : pos === 'OS' ? colors.accent : colors.red;

const styles = makeStyles(() => ({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  autoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  autoBtnTxt: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginBottom: space.md,
  },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
  segActive: { backgroundColor: colors.accent },
  segTxt: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  tacticGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tacticChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tacticChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  tacticName: { color: colors.text, fontSize: 12, fontWeight: '700' },
  tacticCard: { marginTop: space.sm, paddingVertical: 10, paddingHorizontal: space.md, gap: 3 },
  tacticTagline: { color: colors.text, fontSize: 13, fontWeight: '700' },
  tacticPro: { color: colors.accent, fontSize: 11 },
  tacticCon: { color: colors.muted, fontSize: 11 },
  hint: { color: colors.faint, fontSize: 12, marginTop: space.sm, marginBottom: space.md },
  swapBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
    marginBottom: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    backgroundColor: colors.accentBg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.accentDim,
  },
  swapText: { color: colors.text, fontSize: 12, flex: 1 },
  cancelTxt: { color: colors.red, fontSize: 12, fontWeight: '700' },
  pitch: {
    backgroundColor: '#0F1A14',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#1D3326',
    paddingVertical: space.lg,
    paddingHorizontal: space.sm,
    gap: space.md,
    overflow: 'hidden',
    position: 'relative',
  },
  pitchHalfLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
    backgroundColor: '#1D3326',
  },
  pitchCircle: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: '#1D3326',
    top: '50%',
    left: '50%',
    marginLeft: -36,
    marginTop: -36,
  },
  pitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  node: {
    alignItems: 'center',
    width: 60,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  nodeSelected: {
    backgroundColor: 'rgba(61, 220, 132, 0.22)',
    borderWidth: 1,
    borderColor: colors.accent,
  },
  nodeTarget: {
    backgroundColor: 'rgba(61, 220, 132, 0.1)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accentDim,
  },
  nodeBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeRating: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  nodeName: { color: colors.text, fontSize: 10, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  miniBar: { width: 38, height: 3, borderRadius: 2, backgroundColor: colors.border, marginTop: 3, overflow: 'hidden' },
  miniBarFill: { height: 3 },
  nodePos: { color: colors.faint, fontSize: 8, fontWeight: '700', marginTop: 1 },
  renewBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  renewTxt: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  rolePill: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: 8,
  },
  roleLbl: { color: colors.accent, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  roleVal: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 11,
  },
  posTag: {
    width: 36,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
  },
  posTagTxt: { fontSize: 10, fontWeight: '800' },
  name: { color: colors.text, fontSize: 14, fontWeight: '600' },
  susp: { color: colors.red, fontSize: 10, fontWeight: '800' },
  inj: { color: '#FF9F43', fontSize: 10, fontWeight: '800' },
  meta: { color: colors.faint, fontSize: 11, marginTop: 2 },
  rating: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tacBoard: {
    height: 130,
    backgroundColor: '#0D2116',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#244A34',
    overflow: 'hidden',
    position: 'relative',
    marginBottom: space.md,
  },
  tacMidLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  tacCircle: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    top: 43,
    left: '50%',
    marginLeft: -22,
  },
  tacDefLine: {
    position: 'absolute',
    top: 6,
    bottom: 24,
    width: 1.5,
    backgroundColor: 'rgba(61, 220, 132, 0.5)',
  },
  tacDot: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tacDotTxt: { color: '#FFFFFF', fontSize: 7, fontWeight: '900' },
  tacBoardTag: {
    position: 'absolute',
    bottom: 4,
    right: 6,
    backgroundColor: 'rgba(11, 13, 16, 0.8)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tacBoardTagTxt: { color: colors.accent, fontSize: 9.5, fontWeight: '800' },
  presetBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.accentDim,
    backgroundColor: colors.accentBg,
  },
  presetBtnTxt: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  autoDrop: {
    marginTop: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.accentDim,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  autoDropItem: {
    paddingHorizontal: space.md,
    paddingVertical: 10,
    gap: 2,
  },
  autoDropTitle: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  autoDropSub: { color: colors.muted, fontSize: 11 },
}));
