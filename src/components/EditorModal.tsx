import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GameState, Player, Team } from '../game/types';
import { colors, makeStyles, radius, space } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Button } from './ui';

type EditorTab = 'players' | 'teams';

/**
 * Oyun içi Kulüp & Oyuncu İsim Editörü:
 * Kullanıcı kendi kariyerindeki herhangi bir oyuncunun veya kulübün adını/kısaltmasını güvenle düzenleyebilir.
 */
export function EditorModal({
  visible,
  game,
  onRenamePlayer,
  onRenameTeam,
  onClose,
}: {
  visible: boolean;
  game: GameState;
  onRenamePlayer: (playerId: string, newName: string) => void;
  onRenameTeam: (teamId: string, newName: string, newShort: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<EditorTab>('players');
  const [onlyMyClub, setOnlyMyClub] = useState(true);
  const [query, setQuery] = useState('');

  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [playerNameInput, setPlayerNameInput] = useState('');

  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [teamShortInput, setTeamShortInput] = useState('');

  const teamMap = useMemo(() => new Map(game.teams.map((t) => [t.id, t])), [game.teams]);

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return game.players
      .filter((p) => (onlyMyClub ? p.teamId === game.userTeamId : p.teamId !== 'FREE'))
      .filter((p) => {
        if (!q) return true;
        const t = teamMap.get(p.teamId);
        return p.name.toLowerCase().includes(q) || (t?.name.toLowerCase().includes(q) ?? false);
      })
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 120);
  }, [game.players, game.userTeamId, onlyMyClub, query, teamMap]);

  const filteredTeams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return game.teams
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.short.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.id === game.userTeamId) return -1;
        if (b.id === game.userTeamId) return 1;
        if (a.leagueId === game.leagueId && b.leagueId !== game.leagueId) return -1;
        if (b.leagueId === game.leagueId && a.leagueId !== game.leagueId) return 1;
        return b.baseStrength - a.baseStrength;
      });
  }, [game.teams, game.userTeamId, game.leagueId, query]);

  const openPlayerEdit = (p: Player) => {
    setEditingPlayer(p);
    setPlayerNameInput(p.name);
  };

  const savePlayerEdit = () => {
    if (!editingPlayer) return;
    const clean = playerNameInput.trim();
    if (clean.length < 2) {
      Alert.alert('Geçersiz İsim', 'Oyuncu adı en az 2 karakter olmalıdır.');
      return;
    }
    onRenamePlayer(editingPlayer.id, clean);
    setEditingPlayer(null);
  };

  const openTeamEdit = (t: Team) => {
    setEditingTeam(t);
    setTeamNameInput(t.name);
    setTeamShortInput(t.short);
  };

  const saveTeamEdit = () => {
    if (!editingTeam) return;
    const cleanName = teamNameInput.trim();
    const cleanShort = teamShortInput.trim().toUpperCase().slice(0, 3);
    if (cleanName.length < 2 || cleanShort.length < 2) {
      Alert.alert('Geçersiz Bilgi', 'Kulüp adı en az 2, kısaltma en az 2 karakter olmalıdır.');
      return;
    }
    onRenameTeam(editingTeam.id, cleanName, cleanShort);
    setEditingTeam(null);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>KARİYER DÜZENLEYİCİ</Text>
              <Text style={styles.title}>Kadro & İsim Editörü</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>Kapat</Text>
            </Pressable>
          </View>

          <View style={styles.controls}>
            <View style={styles.seg}>
              <Pressable
                onPress={() => setTab('players')}
                style={[styles.segBtn, tab === 'players' && styles.segActive]}
              >
                <Text style={[styles.segTxt, tab === 'players' && { color: '#06120B' }]}>Oyuncular</Text>
              </Pressable>
              <Pressable
                onPress={() => setTab('teams')}
                style={[styles.segBtn, tab === 'teams' && styles.segActive]}
              >
                <Text style={[styles.segTxt, tab === 'teams' && { color: '#06120B' }]}>Kulüpler ({game.teams.length})</Text>
              </Pressable>
            </View>

            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tab === 'players' ? 'Oyuncu veya kulüp ara...' : 'Kulüp adı veya kısaltma ara...'}
              placeholderTextColor={colors.faint}
              style={styles.search}
            />

            {tab === 'players' && (
              <View style={styles.filterRow}>
                <Pressable
                  onPress={() => setOnlyMyClub(true)}
                  style={[styles.pill, onlyMyClub && styles.pillActive]}
                >
                  <Text style={[styles.pillTxt, onlyMyClub && { color: '#06120B' }]}>Sadece Kendi Kadrom</Text>
                </Pressable>
                <Pressable
                  onPress={() => setOnlyMyClub(false)}
                  style={[styles.pill, !onlyMyClub && styles.pillActive]}
                >
                  <Text style={[styles.pillTxt, !onlyMyClub && { color: '#06120B' }]}>Tüm Dünya</Text>
                </Pressable>
              </View>
            )}
          </View>

          {tab === 'players' ? (
            <FlatList
              data={filteredPlayers}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 32, gap: 8 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: p }) => {
                const t = teamMap.get(p.teamId);
                return (
                  <Pressable onPress={() => openPlayerEdit(p)} style={styles.row}>
                    <View style={styles.ovrBox}>
                      <Text style={styles.ovrTxt}>{p.rating}</Text>
                      <Text style={styles.posTxt}>{p.pos}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {t?.name ?? '-'} · {p.age} yaş
                      </Text>
                    </View>
                    <View style={styles.editTag}>
                      <Text style={styles.editTagTxt}>Düzenle</Text>
                    </View>
                  </Pressable>
                );
              }}
            />
          ) : (
            <FlatList
              data={filteredTeams}
              keyExtractor={(t) => t.id}
              contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 32, gap: 8 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: t }) => (
                <Pressable onPress={() => openTeamEdit(t)} style={styles.row}>
                  <TeamBadge team={t} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{t.name}</Text>
                    <Text style={styles.rowSub}>
                      {t.short} · {t.leagueId.toUpperCase()} {(t.division ?? 1)}. Lig · Güç {t.baseStrength}
                    </Text>
                  </View>
                  <View style={styles.editTag}>
                    <Text style={styles.editTagTxt}>Düzenle</Text>
                  </View>
                </Pressable>
              )}
            />
          )}

          {/* Oyuncu Adı Düzenleme Dialogu */}
          <Modal visible={!!editingPlayer} transparent animationType="fade" onRequestClose={() => setEditingPlayer(null)}>
            <View style={styles.dialogOverlay}>
              <View style={styles.dialogCard}>
                <Text style={styles.kicker}>OYUNCU ADINI DÜZENLE</Text>
                <Text style={styles.dialogSub}>
                  {editingPlayer?.pos} · Güç {editingPlayer?.rating} · {editingPlayer?.age} yaş
                </Text>
                <TextInput
                  value={playerNameInput}
                  onChangeText={setPlayerNameInput}
                  autoFocus
                  maxLength={32}
                  style={styles.input}
                  placeholder="Yeni oyuncu adı"
                  placeholderTextColor={colors.faint}
                />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Button title="Vazgeç" variant="ghost" onPress={() => setEditingPlayer(null)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="Kaydet" onPress={savePlayerEdit} />
                  </View>
                </View>
              </View>
            </View>
          </Modal>

          {/* Kulüp Adı & Kısaltma Düzenleme Dialogu */}
          <Modal visible={!!editingTeam} transparent animationType="fade" onRequestClose={() => setEditingTeam(null)}>
            <View style={styles.dialogOverlay}>
              <View style={styles.dialogCard}>
                <Text style={styles.kicker}>KULÜP BİLGİLERİNİ DÜZENLE</Text>
                <Text style={styles.inputLbl}>Kulüp Adı</Text>
                <TextInput
                  value={teamNameInput}
                  onChangeText={setTeamNameInput}
                  autoFocus
                  maxLength={32}
                  style={styles.input}
                  placeholder="Yeni kulüp adı"
                  placeholderTextColor={colors.faint}
                />
                <Text style={styles.inputLbl}>Kısaltma (3 Harf)</Text>
                <TextInput
                  value={teamShortInput}
                  onChangeText={(v) => setTeamShortInput(v.toUpperCase().slice(0, 3))}
                  maxLength={3}
                  autoCapitalize="characters"
                  style={styles.input}
                  placeholder="Örn: SKİ"
                  placeholderTextColor={colors.faint}
                />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Button title="Vazgeç" variant="ghost" onPress={() => setEditingTeam(null)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="Kaydet" onPress={saveTeamEdit} />
                  </View>
                </View>
              </View>
            </View>
          </Modal>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 2 },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  controls: { padding: space.lg, gap: 10 },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: radius.sm, alignItems: 'center' },
  segActive: { backgroundColor: colors.accent },
  segTxt: { color: colors.muted, fontSize: 12.5, fontWeight: '800' },
  search: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 13,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillTxt: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
  },
  ovrBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ovrTxt: { color: colors.text, fontSize: 13, fontWeight: '900' },
  posTxt: { color: colors.faint, fontSize: 8.5, fontWeight: '800' },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  rowSub: { color: colors.muted, fontSize: 11.5, marginTop: 1 },
  editTag: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editTagTxt: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  dialogOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4,8,14,0.78)',
    justifyContent: 'center',
    padding: space.lg,
  },
  dialogCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: 10,
  },
  dialogSub: { color: colors.muted, fontSize: 12 },
  inputLbl: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 2 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
}));
