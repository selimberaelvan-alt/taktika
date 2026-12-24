import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ManagerAvatar } from '../components/ManagerAvatar';
import { TeamBadge } from '../components/TeamBadge';
import { Button } from '../components/ui';
import { getLeague, LEAGUES, TEAMS } from '../data/teams';
import { LeagueId, ManagerProfile } from '../game/types';
import { colors, radius, space, makeStyles } from '../theme';

export function TeamSelectScreen({
  manager,
  onBack,
  onStart,
}: {
  manager?: ManagerProfile | null;
  onBack?: () => void;
  onStart: (teamId: string) => void;
}) {
  const [leagueId, setLeagueId] = useState<LeagueId>('tr');
  const [division, setDivision] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string | null>(null);

  const league = getLeague(leagueId);
  const teams = useMemo(
    () =>
      TEAMS.filter((t) => t.leagueId === leagueId && (t.division ?? 1) === division).sort(
        (a, b) => b.baseStrength - a.baseStrength,
      ),
    [leagueId, division],
  );

  const handleSelectLeague = (id: LeagueId) => {
    setLeagueId(id);
    setSelected(null);
  };

  const handleSelectDivision = (div: 1 | 2) => {
    setDivision(div);
    setSelected(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        {manager && onBack && (
          <Pressable onPress={onBack} style={styles.mgrBar}>
            <ManagerAvatar avatar={manager.avatar} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={styles.mgrName} numberOfLines={1}>{manager.name}</Text>
              <Text style={styles.mgrEdit}>← Profili Düzenle</Text>
            </View>
            <Text style={styles.stepTag}>2 / 2</Text>
          </Pressable>
        )}
        <Text style={styles.kicker}>
          {league.name.toUpperCase()} {division === 2 ? '· 2. LİG' : '· 1. LİG'}
        </Text>
        <Text style={styles.title}>Taktika</Text>
        <Text style={styles.sub}>Ligini, kademeni ve yöneteceğin kulübü seç</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.leagueTabs}
        >
          {LEAGUES.map((l) => {
            const active = l.id === leagueId;
            return (
              <Pressable
                key={l.id}
                onPress={() => handleSelectLeague(l.id)}
                style={[styles.leagueChip, active && styles.leagueChipActive]}
              >
                <Text style={[styles.leagueTxt, active && { color: colors.onAccent }]}>{l.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.divToggle}>
          <Pressable
            onPress={() => handleSelectDivision(1)}
            style={[styles.divBtn, division === 1 && styles.divBtnActive]}
          >
            <Text style={[styles.divTxt, division === 1 && { color: colors.onAccent }]}>1. Lig (Üst Lig)</Text>
          </Pressable>
          <Pressable
            onPress={() => handleSelectDivision(2)}
            style={[styles.divBtn, division === 2 && styles.divBtnActive]}
          >
            <Text style={[styles.divTxt, division === 2 && { color: colors.onAccent }]}>2. Lig (Alt Lig)</Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={teams}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.sm }}
        renderItem={({ item }) => {
          const active = item.id === selected;
          return (
            <Pressable
              onPress={() => setSelected(item.id)}
              style={[styles.row, active && { borderColor: colors.accent, backgroundColor: colors.surfaceAlt }]}
            >
              <TeamBadge team={item} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>{item.city}</Text>
              </View>
              <View style={styles.strength}>
                <Text style={styles.strengthVal}>{item.baseStrength}</Text>
                <Text style={styles.strengthLbl}>GÜÇ</Text>
              </View>
            </Pressable>
          );
        }}
      />

      <View style={styles.footer}>
        <Button title="Kariyere Başla" disabled={!selected} onPress={() => selected && onStart(selected)} />
      </View>
    </View>
  );
}

const styles = makeStyles(() => ({
  header: { paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.md },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', marginTop: 2 },
  sub: { color: colors.muted, fontSize: 14, marginTop: 4 },
  leagueTabs: { gap: space.sm, marginTop: space.md, paddingRight: space.lg },
  leagueChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  leagueChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  leagueTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  divToggle: {
    flexDirection: 'row',
    gap: 8,
    marginTop: space.sm,
    backgroundColor: colors.surface,
    padding: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  divBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: radius.sm - 2 },
  divBtnActive: { backgroundColor: colors.accent },
  divTxt: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { color: colors.text, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  strength: { alignItems: 'center', minWidth: 40 },
  strengthVal: { color: colors.text, fontSize: 16, fontWeight: '800' },
  strengthLbl: { color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  footer: { padding: space.lg, borderTopWidth: 1, borderTopColor: colors.border },
  mgrBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  mgrName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  mgrEdit: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  stepTag: { color: colors.faint, fontSize: 11, fontWeight: '800' },
}));
