import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { exportNamePack, parseNamePack, TaktikaNamePack } from '../game/namePack';
import { playerRole } from '../game/positions';
import { GameState, Player, Team } from '../game/types';
import { colors, makeStyles, radius, space } from '../theme';
import { TeamBadge } from './TeamBadge';
import { Button } from './ui';

type EditorTab = 'players' | 'teams' | 'pack';

/**
 * Oyun içi Kulüp & Oyuncu İsim Editörü:
 * Kullanıcı kendi kariyerindeki herhangi bir oyuncunun veya kulübün adını/kısaltmasını güvenle düzenleyebilir.
 */
export function EditorModal({
  visible,
  game,
  onRenamePlayer,
  onRenameTeam,
  onImportNamePack,
  onClose,
}: {
  visible: boolean;
  game: GameState;
  onRenamePlayer: (playerId: string, newName: string) => void;
  onRenameTeam: (teamId: string, newName: string, newShort: string) => void;
  onImportNamePack: (pack: TaktikaNamePack) => { teamsUpdated: number; playersUpdated: number };
  onClose: () => void;
}) {
  const [tab, setTab] = useState<EditorTab>('players');
  const [onlyMyClub, setOnlyMyClub] = useState(true);
  const [query, setQuery] = useState('');
  const [busyPack, setBusyPack] = useState(false);
  const [pasteJson, setPasteJson] = useState('');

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

  const handleImportFile = async () => {
    try {
      setBusyPack(true);
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      let raw = '';
      try {
        const resp = await fetch(asset.uri);
        raw = await resp.text();
      } catch {
        raw = await new File(asset.uri).text();
      }
      const pack = parseNamePack(raw);
      const { teamsUpdated, playersUpdated } = onImportNamePack(pack);
      Alert.alert(
        'İsim Paketi Uygulandı',
        `${pack.packName ? `${pack.packName}\n\n` : ''}${teamsUpdated} kulüp ve ${playersUpdated} oyuncu adı güncellendi ve kaydına işlendi.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Dosya okunamadı.';
      Alert.alert('Yükleme Hatası', msg);
    } finally {
      setBusyPack(false);
    }
  };

  const handleExportFile = async (onlyCurrentLeague: boolean) => {
    try {
      setBusyPack(true);
      const pack = exportNamePack(game, onlyCurrentLeague);
      const filename = onlyCurrentLeague
        ? `taktika-isim-paketi-${game.leagueId}.json`
        : 'taktika-isim-paketi-tum-ligler.json';
      const outFile = new File(Paths.cache, filename);
      outFile.write(JSON.stringify(pack, null, 2));
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Paylaşım Kullanılamıyor', `Dosya oluşturuldu: ${outFile.uri}`);
        return;
      }
      await Sharing.shareAsync(outFile.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Taktika İsim Paketi (.json)',
        UTI: 'public.json',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Dosya dışa aktarılamadı.';
      Alert.alert('Dışa Aktarma Hatası', msg);
    } finally {
      setBusyPack(false);
    }
  };

  const handleApplyPastedJson = () => {
    if (!pasteJson.trim()) {
      Alert.alert('Boş Metin', 'Lütfen önce geçerli bir JSON isim paketi yapıştırın.');
      return;
    }
    try {
      const pack = parseNamePack(pasteJson);
      const { teamsUpdated, playersUpdated } = onImportNamePack(pack);
      setPasteJson('');
      Alert.alert(
        'İsim Paketi Uygulandı',
        `${teamsUpdated} kulüp ve ${playersUpdated} oyuncu adı güncellendi ve kaydına işlendi.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Geçersiz JSON biçimi.';
      Alert.alert('Biçim Hatası', msg);
    }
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
                <Text style={[styles.segTxt, tab === 'players' && { color: colors.onAccent }]}>Oyuncular</Text>
              </Pressable>
              <Pressable
                onPress={() => setTab('teams')}
                style={[styles.segBtn, tab === 'teams' && styles.segActive]}
              >
                <Text style={[styles.segTxt, tab === 'teams' && { color: colors.onAccent }]}>Kulüpler</Text>
              </Pressable>
              <Pressable
                onPress={() => setTab('pack')}
                style={[styles.segBtn, tab === 'pack' && styles.segActive]}
              >
                <Text style={[styles.segTxt, tab === 'pack' && { color: colors.onAccent }]}>Paket (.json)</Text>
              </Pressable>
            </View>

            {tab !== 'pack' && (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={tab === 'players' ? 'Oyuncu veya kulüp ara...' : 'Kulüp adı veya kısaltma ara...'}
                placeholderTextColor={colors.faint}
                style={styles.search}
              />
            )}

            {tab === 'players' && (
              <View style={styles.filterRow}>
                <Pressable
                  onPress={() => setOnlyMyClub(true)}
                  style={[styles.pill, onlyMyClub && styles.pillActive]}
                >
                  <Text style={[styles.pillTxt, onlyMyClub && { color: colors.onAccent }]}>Sadece Kendi Kadrom</Text>
                </Pressable>
                <Pressable
                  onPress={() => setOnlyMyClub(false)}
                  style={[styles.pill, !onlyMyClub && styles.pillActive]}
                >
                  <Text style={[styles.pillTxt, !onlyMyClub && { color: colors.onAccent }]}>Tüm Dünya</Text>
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
                      <Text style={styles.posTxt}>{playerRole(p)}</Text>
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
          ) : tab === 'teams' ? (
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
          ) : (
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 36, gap: 14 }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.packCard}>
                <Text style={styles.kicker}>DOSYADAN YÜKLE</Text>
                <Text style={styles.packTitle}>İsim Paketi Yükle (.json)</Text>
                <Text style={styles.packDesc}>
                  Telefonundaki bir .json isim paketini seç; tüm eşleşen kulüp ve oyuncu adları aktif kaydına anında uygulanır.
                  Oyuncular mevki ve güç sırasına göre eşleştiği için aynı dosya yeni açtığın tüm kariyerlerde de çalışır.
                </Text>
                <Button
                  title={busyPack ? 'İşleniyor...' : 'Dosya Seç ve Kayda Uygula (.json)'}
                  disabled={busyPack}
                  onPress={handleImportFile}
                />
              </View>

              <View style={styles.packCard}>
                <Text style={styles.kicker}>ŞABLON & DIŞA AKTAR</Text>
                <Text style={styles.packTitle}>Mevcut Kaydı Dosya Olarak Kaydet</Text>
                <Text style={styles.packDesc}>
                  Kendi isim paketini kolayca hazırlamak için önce şablonu dışa aktar, bilgisayar veya telefonda isimleri düzenle, sonra yukarıdan yükle.
                </Text>
                <View style={{ gap: 8 }}>
                  <Button
                    title="Sadece Bu Ligi Dışa Aktar (.json)"
                    variant="ghost"
                    disabled={busyPack}
                    onPress={() => handleExportFile(true)}
                  />
                  <Button
                    title="Tüm Ligleri Dışa Aktar (.json)"
                    variant="ghost"
                    disabled={busyPack}
                    onPress={() => handleExportFile(false)}
                  />
                </View>
              </View>

              <View style={styles.packCard}>
                <Text style={styles.kicker}>HIZLI YAPIŞTIR</Text>
                <Text style={styles.packTitle}>JSON Metni ile Uygula</Text>
                <TextInput
                  value={pasteJson}
                  onChangeText={setPasteJson}
                  multiline
                  placeholder={'{\n  "teams": { "tr_gs": { "name": "...", "short": "..." } },\n  "squads": { "tr_gs": { "FV": ["..."] } }\n}'}
                  placeholderTextColor={colors.faint}
                  style={styles.jsonInput}
                />
                <Button
                  title="Yapıştırılan Paketi Uygula"
                  variant="ghost"
                  onPress={handleApplyPastedJson}
                />
              </View>
            </ScrollView>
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
    backgroundColor: colors.overlay,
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
  packCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: 10,
  },
  packTitle: { color: colors.text, fontSize: 16, fontWeight: '900' },
  packDesc: { color: colors.muted, fontSize: 12.5, lineHeight: 18 },
  jsonInput: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 10,
    color: colors.text,
    fontSize: 11.5,
    minHeight: 110,
    textAlignVertical: 'top',
  },
}));
