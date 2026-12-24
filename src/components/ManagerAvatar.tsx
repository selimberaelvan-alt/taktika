import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ManagerAvatarConfig } from '../game/types';
import { colors, makeStyles } from '../theme';

export const DEFAULT_AVATAR: ManagerAvatarConfig = {
  skin: '#E0AC84',
  hairStyle: 'fade',
  hairColor: '#1E1B18',
  beard: 'stubble',
  glasses: false,
  outfit: 'suit',
  accentColor: '#3DDC84',
};

/**
 * Saf React Native katmanlı minimalist 2D Menajer Avatarı.
 * Her boyutta (36..120px) keskin ve koyu temayla uyumlu görünür.
 */
export function ManagerAvatar({
  avatar = DEFAULT_AVATAR,
  size = 64,
}: {
  avatar?: ManagerAvatarConfig;
  size?: number;
}) {
  const s = size / 100; // 100 baz koordinat ölçeği
  const outfitMain =
    avatar.outfit === 'suit'
      ? '#1A1F28'
      : avatar.outfit === 'tracksuit'
        ? '#14261E'
        : '#181A1F';

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: Math.max(1.5, 2.2 * s),
        },
      ]}
    >
      {/* Arka plan hafif ışıltı */}
      <View
        style={{
          position: 'absolute',
          width: size * 0.85,
          height: size * 0.85,
          borderRadius: size * 0.425,
          backgroundColor: 'rgba(61, 220, 132, 0.08)',
          top: size * 0.12,
        }}
      />

      {/* Omuzlar / Kıyafet */}
      <View
        style={{
          position: 'absolute',
          bottom: -4 * s,
          width: 78 * s,
          height: 36 * s,
          borderTopLeftRadius: 28 * s,
          borderTopRightRadius: 28 * s,
          backgroundColor: outfitMain,
          borderWidth: 1.2 * s,
          borderColor: 'rgba(255,255,255,0.12)',
          alignItems: 'center',
        }}
      >
        {/* Takım elbise: beyaz gömlek V + kravat */}
        {avatar.outfit === 'suit' && (
          <>
            <View
              style={{
                width: 18 * s,
                height: 22 * s,
                backgroundColor: '#E9EEF4',
                borderBottomLeftRadius: 9 * s,
                borderBottomRightRadius: 9 * s,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 4 * s,
                width: 6 * s,
                height: 22 * s,
                backgroundColor: avatar.accentColor,
                borderRadius: 3 * s,
              }}
            />
          </>
        )}
        {/* Eşofman: fermuar çizgisi + yan şerit */}
        {avatar.outfit === 'tracksuit' && (
          <>
            <View
              style={{
                width: 2.5 * s,
                height: 30 * s,
                backgroundColor: avatar.accentColor,
                marginTop: 2 * s,
              }}
            />
            <View
              style={{
                position: 'absolute',
                left: 10 * s,
                top: 8 * s,
                width: 5 * s,
                height: 20 * s,
                borderRadius: 2.5 * s,
                backgroundColor: avatar.accentColor,
                opacity: 0.75,
              }}
            />
            <View
              style={{
                position: 'absolute',
                right: 10 * s,
                top: 8 * s,
                width: 5 * s,
                height: 20 * s,
                borderRadius: 2.5 * s,
                backgroundColor: avatar.accentColor,
                opacity: 0.75,
              }}
            />
          </>
        )}
        {/* Boğazlı kazak: şık yaka */}
        {avatar.outfit === 'turtleneck' && (
          <View
            style={{
              width: 26 * s,
              height: 11 * s,
              backgroundColor: '#232730',
              borderRadius: 5 * s,
              marginTop: -3 * s,
              borderWidth: 1 * s,
              borderColor: avatar.accentColor,
            }}
          />
        )}
      </View>

      {/* Uzun saç arka katmanı */}
      {avatar.hairStyle === 'long' && (
        <View
          style={{
            position: 'absolute',
            top: 22 * s,
            width: 52 * s,
            height: 48 * s,
            borderRadius: 20 * s,
            backgroundColor: avatar.hairColor,
          }}
        />
      )}

      {/* Boyun */}
      <View
        style={{
          position: 'absolute',
          top: 58 * s,
          width: 15 * s,
          height: 16 * s,
          borderRadius: 5 * s,
          backgroundColor: avatar.skin,
        }}
      />

      {/* Kulaklar */}
      <View
        style={{
          position: 'absolute',
          top: 38 * s,
          left: 25 * s,
          width: 7 * s,
          height: 11 * s,
          borderRadius: 4 * s,
          backgroundColor: avatar.skin,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 38 * s,
          right: 25 * s,
          width: 7 * s,
          height: 11 * s,
          borderRadius: 4 * s,
          backgroundColor: avatar.skin,
        }}
      />

      {/* Kafa */}
      <View
        style={{
          position: 'absolute',
          top: 20 * s,
          width: 44 * s,
          height: 46 * s,
          borderRadius: 21 * s,
          backgroundColor: avatar.skin,
          overflow: 'hidden',
          alignItems: 'center',
        }}
      >
        {/* Saç modelleri */}
        {avatar.hairStyle === 'short' && (
          <View
            style={{
              position: 'absolute',
              top: -4 * s,
              width: 48 * s,
              height: 18 * s,
              borderBottomLeftRadius: 12 * s,
              borderBottomRightRadius: 12 * s,
              backgroundColor: avatar.hairColor,
            }}
          />
        )}
        {avatar.hairStyle === 'fade' && (
          <View
            style={{
              position: 'absolute',
              top: -3 * s,
              width: 36 * s,
              height: 15 * s,
              borderRadius: 10 * s,
              backgroundColor: avatar.hairColor,
            }}
          />
        )}
        {avatar.hairStyle === 'curly' && (
          <View style={{ position: 'absolute', top: -4 * s, flexDirection: 'row' }}>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  width: 14 * s,
                  height: 16 * s,
                  borderRadius: 8 * s,
                  backgroundColor: avatar.hairColor,
                  marginHorizontal: -2 * s,
                }}
              />
            ))}
          </View>
        )}
        {avatar.hairStyle === 'long' && (
          <View
            style={{
              position: 'absolute',
              top: -4 * s,
              width: 48 * s,
              height: 19 * s,
              borderBottomLeftRadius: 16 * s,
              borderBottomRightRadius: 16 * s,
              backgroundColor: avatar.hairColor,
            }}
          />
        )}

        {/* Kaşlar */}
        <View style={{ position: 'absolute', top: 18 * s, flexDirection: 'row', gap: 9 * s }}>
          <View style={{ width: 8 * s, height: 2.2 * s, borderRadius: 1 * s, backgroundColor: avatar.hairColor }} />
          <View style={{ width: 8 * s, height: 2.2 * s, borderRadius: 1 * s, backgroundColor: avatar.hairColor }} />
        </View>

        {/* Gözler */}
        <View style={{ position: 'absolute', top: 22.5 * s, flexDirection: 'row', gap: 11 * s }}>
          <View style={{ width: 4.5 * s, height: 4.5 * s, borderRadius: 2.5 * s, backgroundColor: '#12151B' }} />
          <View style={{ width: 4.5 * s, height: 4.5 * s, borderRadius: 2.5 * s, backgroundColor: '#12151B' }} />
        </View>

        {/* Gözlük */}
        {avatar.glasses && (
          <View style={{ position: 'absolute', top: 19.5 * s, flexDirection: 'row', alignItems: 'center' }}>
            <View
              style={{
                width: 13 * s,
                height: 10 * s,
                borderRadius: 3 * s,
                borderWidth: 1.5 * s,
                borderColor: '#E5E9F0',
                backgroundColor: 'rgba(255,255,255,0.1)',
              }}
            />
            <View style={{ width: 4 * s, height: 1.5 * s, backgroundColor: '#E5E9F0' }} />
            <View
              style={{
                width: 13 * s,
                height: 10 * s,
                borderRadius: 3 * s,
                borderWidth: 1.5 * s,
                borderColor: '#E5E9F0',
                backgroundColor: 'rgba(255,255,255,0.1)',
              }}
            />
          </View>
        )}

        {/* Kirli sakal / Tam sakal / Bıyık */}
        {avatar.beard === 'stubble' && (
          <View
            style={{
              position: 'absolute',
              bottom: -2 * s,
              width: 38 * s,
              height: 16 * s,
              borderRadius: 14 * s,
              backgroundColor: avatar.hairColor,
              opacity: 0.35,
            }}
          />
        )}
        {avatar.beard === 'full' && (
          <View
            style={{
              position: 'absolute',
              bottom: -2 * s,
              width: 40 * s,
              height: 18 * s,
              borderRadius: 15 * s,
              backgroundColor: avatar.hairColor,
              opacity: 0.9,
            }}
          />
        )}
        {avatar.beard === 'mustache' && (
          <View
            style={{
              position: 'absolute',
              top: 31 * s,
              width: 16 * s,
              height: 4 * s,
              borderRadius: 2 * s,
              backgroundColor: avatar.hairColor,
            }}
          />
        )}

        {/* Ağız */}
        <View
          style={{
            position: 'absolute',
            top: 35.5 * s,
            width: 10 * s,
            height: 2.2 * s,
            borderRadius: 2 * s,
            backgroundColor: avatar.beard === 'full' ? '#E9EEF4' : 'rgba(60,25,20,0.65)',
          }}
        />
      </View>
    </View>
  );
}

const styles = makeStyles(() => ({
  frame: {
    backgroundColor: '#121820',
    borderColor: colors.accentDim,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
