import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DEFAULT_AVATAR, ManagerAvatar } from '../components/ManagerAvatar';
import { BackIcon } from '../components/NavIcons';
import { Button, Card, SectionTitle } from '../components/ui';
import { LEAGUES } from '../data/teams';
import { LeagueId, ManagerAvatarConfig, ManagerProfile } from '../game/types';
import { colors, makeStyles, radius, space, ThemeMode } from '../theme';

const SKINS = ['#F6D2B8', '#E0AC84', '#C68B59', '#8D5524', '#5C3820'];
const HAIR_COLORS = ['#1E1B18', '#4E342E', '#B5894C', '#9E3E26', '#9AA4B2'];
const ACCENTS = ['#3DDC84', '#4C8DFF', '#F5C518', '#FF4D4F', '#9B6BFF', '#E9EEF4'];

const HAIR_STYLES: { id: ManagerAvatarConfig['hairStyle']; label: string }[] = [
  { id: 'fade', label: 'Kısa Fade' },
  { id: 'short', label: 'Klasik' },
  { id: 'curly', label: 'Kıvırcık' },
  { id: 'long', label: 'Uzun' },
  { id: 'bald', label: 'Kel' },
];

const BEARDS: { id: ManagerAvatarConfig['beard']; label: string }[] = [
  { id: 'none', label: 'Yok' },
  { id: 'stubble', label: 'Kirli' },
  { id: 'full', label: 'Tam Sakal' },
  { id: 'mustache', label: 'Bıyık' },
];

const OUTFITS: { id: ManagerAvatarConfig['outfit']; label: string }[] = [
  { id: 'suit', label: 'Takım Elbise' },
  { id: 'tracksuit', label: 'Eşofman' },
  { id: 'turtleneck', label: 'Boğazlı' },
];

const STYLES: { id: ManagerProfile['style']; title: string; desc: string }[] = [
  { id: 'tactician', title: 'Taktik Deha', desc: 'Yönetim güveni +5 ile başlar' },
  { id: 'motivator', title: 'Ateşli Lider', desc: 'Takım morali +6 ile başlar' },
  { id: 'scout', title: 'Genç Avcısı', desc: 'Akademi Sv. 2 ile başlar' },
];

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export function ManagerCreateScreen({
  initial,
  themeMode = 'dark',
  onToggleTheme,
  onBack,
  onNext,
}: {
  initial?: ManagerProfile | null;
  themeMode?: ThemeMode;
  onToggleTheme?: () => void;
  onBack?: () => void;
  onNext: (profile: ManagerProfile) => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [age, setAge] = useState(initial?.age ?? 38);
  const [nationality, setNationality] = useState<LeagueId>(initial?.nationality ?? 'tr');
  const [style, setStyle] = useState<ManagerProfile['style']>(initial?.style ?? 'tactician');
  const [avatar, setAvatar] = useState<ManagerAvatarConfig>(initial?.avatar ?? DEFAULT_AVATAR);

  const randomize = () => {
    setAvatar({
      skin: pick(SKINS),
      hairStyle: pick(HAIR_STYLES).id,
      hairColor: pick(HAIR_COLORS),
      beard: pick(BEARDS).id,
      glasses: Math.random() < 0.35,
      outfit: pick(OUTFITS).id,
      accentColor: pick(ACCENTS),
    });
  };

  const handleContinue = () => {
    onNext({
      name: name.trim() || 'Teknik Direktör',
      age,
      nationality,
      style,
      avatar,
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 32 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {onBack && (
              <Pressable
                onPress={onBack}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                  borderRadius: 6,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
                hitSlop={8}
              >
                <BackIcon color={colors.text} size={14} />
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Ana Menü</Text>
              </Pressable>
            )}
            <Text style={styles.kicker}>TAKTİKA · 1 / 2</Text>
          </View>
          {onToggleTheme && (
            <Pressable onPress={onToggleTheme} style={styles.themeBtn}>
              <Text style={styles.themeTxt}>
                {themeMode === 'dark' ? '🌙 Koyu' : '☀️ Aydınlık'}
              </Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.title}>Menajer Profilini Oluştur</Text>
        <Text style={styles.sub}>Adını, görünümünü ve teknik direktör tarzını belirle</Text>

        {/* Canlı Avatar Önizleme */}
        <Card style={styles.previewCard}>
          <ManagerAvatar avatar={avatar} size={112} />
          <View style={{ alignItems: 'center', gap: 3 }}>
            <Text style={styles.previewName}>{name.trim() || 'Teknik Direktör'}</Text>
            <Text style={styles.previewSub}>
              {age} yaş · {LEAGUES.find((l) => l.id === nationality)?.country ?? 'Türkiye'}
            </Text>
          </View>
          <Pressable onPress={randomize} style={styles.randBtn}>
            <Text style={styles.randTxt}>🎲 Rastgele Tip</Text>
          </Pressable>
        </Card>

        {/* Kimlik */}
        <SectionTitle>Kimlik</SectionTitle>
        <Card style={{ gap: space.md }}>
          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>AD SOYAD</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Örn: Fatih Kaya"
              placeholderTextColor={colors.faint}
              maxLength={28}
              style={styles.input}
            />
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.lbl}>YAŞ</Text>
            <View style={styles.ageRow}>
              <Pressable onPress={() => setAge((a) => Math.max(28, a - 1))} style={styles.stepBtn}>
                <Text style={styles.stepTxt}>-</Text>
              </Pressable>
              <Text style={styles.ageVal}>{age}</Text>
              <Pressable onPress={() => setAge((a) => Math.min(65, a + 1))} style={styles.stepBtn}>
                <Text style={styles.stepTxt}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>UYRUK</Text>
            <View style={styles.chipRow}>
              {LEAGUES.map((l) => {
                const active = nationality === l.id;
                return (
                  <Pressable
                    key={l.id}
                    onPress={() => setNationality(l.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipTxt, active && { color: colors.onAccent }]}>{l.short}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Card>

        {/* Görünüm Özelleştirme */}
        <SectionTitle>Görünüm</SectionTitle>
        <Card style={{ gap: space.md }}>
          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>TEN RENGİ</Text>
            <View style={styles.swatchRow}>
              {SKINS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setAvatar((a) => ({ ...a, skin: c }))}
                  style={[styles.swatch, { backgroundColor: c }, avatar.skin === c && styles.swatchActive]}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>SAÇ MODELİ</Text>
            <View style={styles.chipRow}>
              {HAIR_STYLES.map((h) => {
                const active = avatar.hairStyle === h.id;
                return (
                  <Pressable
                    key={h.id}
                    onPress={() => setAvatar((a) => ({ ...a, hairStyle: h.id }))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipTxt, active && { color: colors.onAccent }]}>{h.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>SAÇ & SAKAL RENGİ</Text>
            <View style={styles.swatchRow}>
              {HAIR_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setAvatar((a) => ({ ...a, hairColor: c }))}
                  style={[styles.swatch, { backgroundColor: c }, avatar.hairColor === c && styles.swatchActive]}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>SAKAL / BIYIK</Text>
            <View style={styles.chipRow}>
              {BEARDS.map((b) => {
                const active = avatar.beard === b.id;
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => setAvatar((a) => ({ ...a, beard: b.id }))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipTxt, active && { color: colors.onAccent }]}>{b.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.lbl}>GÖZLÜK</Text>
            <Pressable
              onPress={() => setAvatar((a) => ({ ...a, glasses: !a.glasses }))}
              style={[styles.chip, { flex: 0, paddingHorizontal: 16 }, avatar.glasses && styles.chipActive]}
            >
              <Text style={[styles.chipTxt, avatar.glasses && { color: colors.onAccent }]}>
                {avatar.glasses ? 'Takılı' : 'Yok'}
              </Text>
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>KIYAFET</Text>
            <View style={styles.chipRow}>
              {OUTFITS.map((o) => {
                const active = avatar.outfit === o.id;
                return (
                  <Pressable
                    key={o.id}
                    onPress={() => setAvatar((a) => ({ ...a, outfit: o.id }))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipTxt, active && { color: colors.onAccent }]}>{o.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.lbl}>KRAVAT / DETAY RENGİ</Text>
            <View style={styles.swatchRow}>
              {ACCENTS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setAvatar((a) => ({ ...a, accentColor: c }))}
                  style={[styles.swatch, { backgroundColor: c }, avatar.accentColor === c && styles.swatchActive]}
                />
              ))}
            </View>
          </View>
        </Card>

        {/* Menajer Uzmanlığı */}
        <SectionTitle>Menajer Tarzı</SectionTitle>
        <View style={{ gap: 8 }}>
          {STYLES.map((st) => {
            const active = style === st.id;
            return (
              <Pressable
                key={st.id}
                onPress={() => setStyle(st.id)}
                style={[styles.styleRow, active && styles.styleRowActive]}
              >
                <Text style={[styles.styleTitle, active && { color: colors.accent }]}>{st.title}</Text>
                <Text style={styles.styleDesc}>{st.desc}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Takım Seçimine Geç →" onPress={handleContinue} />
      </View>
    </View>
  );
}

const styles = makeStyles(() => ({
  kicker: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  themeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  themeTxt: { color: colors.text, fontSize: 11, fontWeight: '800' },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 2 },
  sub: { color: colors.muted, fontSize: 12, marginTop: 4, marginBottom: space.md },
  previewCard: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg },
  previewName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  previewSub: { color: colors.muted, fontSize: 12 },
  randBtn: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.accentBg,
    borderWidth: 1,
    borderColor: colors.accentDim,
  },
  randTxt: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  lbl: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ageRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTxt: { color: colors.text, fontSize: 16, fontWeight: '800' },
  ageVal: { color: colors.accent, fontSize: 16, fontWeight: '800', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flex: 1,
    minWidth: 56,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  swatchRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  swatchActive: { borderColor: colors.accent, borderWidth: 3 },
  styleRow: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
  },
  styleRowActive: { borderColor: colors.accent, backgroundColor: colors.accentBg },
  styleTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  styleDesc: { color: colors.muted, fontSize: 12 },
  footer: {
    padding: space.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
}));
