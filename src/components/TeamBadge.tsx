import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';
import { Team } from '../game/types';

type CrestShape =
  | 'classic'
  | 'heraldic'
  | 'circle'
  | 'hexagon'
  | 'diamond'
  | 'pennant';

type CrestPattern =
  | 'stripes'
  | 'halves'
  | 'sash'
  | 'hoops'
  | 'quarters'
  | 'solid';

type EmblemType =
  | 'lion'
  | 'bull'
  | 'eagle'
  | 'anchor'
  | 'wolf'
  | 'crown'
  | 'star'
  | 'trident'
  | 'sword'
  | 'flame'
  | 'horse'
  | 'dragon'
  | 'lightning'
  | 'tower'
  | 'castle'
  | 'ball';

interface CrestConfig {
  shape: CrestShape;
  pattern: CrestPattern;
  emblem: EmblemType;
}

const CUSTOM_CRESTS: Record<string, CrestConfig> = {
  // Türkiye
  ski: { shape: 'classic', pattern: 'halves', emblem: 'lion' },       // Sarı Kırmızı İstanbul
  sli: { shape: 'heraldic', pattern: 'stripes', emblem: 'bull' },     // Sarı Lacivert İstanbul
  sbi: { shape: 'pennant', pattern: 'stripes', emblem: 'eagle' },     // Siyah Beyaz İstanbul
  tra: { shape: 'classic', pattern: 'stripes', emblem: 'anchor' },    // Trabzon
  tli: { shape: 'hexagon', pattern: 'sash', emblem: 'castle' },       // Turuncu Lacivert
  sam: { shape: 'classic', pattern: 'hoops', emblem: 'horse' },       // Samsun
  izm: { shape: 'heraldic', pattern: 'halves', emblem: 'flame' },     // İzmir / Göztepe
  kon: { shape: 'classic', pattern: 'stripes', emblem: 'eagle' },     // Konya
  bur2: { shape: 'classic', pattern: 'hoops', emblem: 'dragon' },     // Bursa
  ant2: { shape: 'hexagon', pattern: 'stripes', emblem: 'flame' },    // Antalya
  ank: { shape: 'circle', pattern: 'hoops', emblem: 'wolf' },         // Ankara
  koc: { shape: 'heraldic', pattern: 'stripes', emblem: 'lightning' },// Kocaeli
  siv2: { shape: 'classic', pattern: 'stripes', emblem: 'wolf' },     // Sivas

  // İngiltere
  kbl: { shape: 'classic', pattern: 'solid', emblem: 'sword' },       // Kırmızı Beyaz Londra
  mvl: { shape: 'circle', pattern: 'solid', emblem: 'lion' },         // Mavi Londra
  bll: { shape: 'heraldic', pattern: 'solid', emblem: 'star' },       // Beyaz Londra
  klv: { shape: 'heraldic', pattern: 'solid', emblem: 'eagle' },      // Kırmızı Liverpool
  kmn: { shape: 'classic', pattern: 'hoops', emblem: 'trident' },     // Kırmızı Manchester
  aml: { shape: 'circle', pattern: 'sash', emblem: 'anchor' },        // Açık Mavi Manchester

  // İspanya
  bmd: { shape: 'circle', pattern: 'sash', emblem: 'crown' },         // Beyaz Madrid
  kbm: { shape: 'classic', pattern: 'stripes', emblem: 'castle' },    // Kırmızı Beyaz Madrid
  bmb: { shape: 'heraldic', pattern: 'stripes', emblem: 'star' },     // Bordo Mavi Barselona
  bsv: { shape: 'classic', pattern: 'halves', emblem: 'dragon' },     // Valencia
  bil: { shape: 'classic', pattern: 'stripes', emblem: 'lion' },      // Bilbao

  // İtalya
  ksm: { shape: 'pennant', pattern: 'stripes', emblem: 'flame' },     // Kırmızı Siyah Milano
  msm: { shape: 'circle', pattern: 'stripes', emblem: 'dragon' },     // Mavi Siyah Milano
  sbt: { shape: 'hexagon', pattern: 'stripes', emblem: 'horse' },     // Siyah Beyaz Torino
  skr: { shape: 'classic', pattern: 'hoops', emblem: 'wolf' },        // Sarı Kırmızı Roma
  amr: { shape: 'heraldic', pattern: 'solid', emblem: 'eagle' },      // Açık Mavi Roma
  nap: { shape: 'circle', pattern: 'solid', emblem: 'anchor' },       // Napoli

  // Almanya
  mun: { shape: 'circle', pattern: 'quarters', emblem: 'crown' },     // Münih
  dor: { shape: 'diamond', pattern: 'solid', emblem: 'lightning' },   // Dortmund
  lev: { shape: 'classic', pattern: 'sash', emblem: 'lion' },         // Leverkusen
  fra: { shape: 'circle', pattern: 'stripes', emblem: 'eagle' },      // Frankfurt
  kol: { shape: 'pennant', pattern: 'halves', emblem: 'castle' },     // Köln

  // Fransa
  lkp: { shape: 'circle', pattern: 'stripes', emblem: 'tower' },      // Paris
  mar: { shape: 'heraldic', pattern: 'solid', emblem: 'star' },       // Marsilya
  lyo: { shape: 'classic', pattern: 'sash', emblem: 'lion' },         // Lyon

  // Avrupa
  e_klz: { shape: 'classic', pattern: 'halves', emblem: 'eagle' },    // Lizbon Kırmızı
  e_ylz: { shape: 'heraldic', pattern: 'hoops', emblem: 'lion' },     // Lizbon Yeşil
  e_por: { shape: 'classic', pattern: 'stripes', emblem: 'dragon' },  // Porto
  e_ams: { shape: 'circle', pattern: 'stripes', emblem: 'sword' },    // Amsterdam
};

const SHAPES: CrestShape[] = [
  'classic',
  'heraldic',
  'circle',
  'hexagon',
  'diamond',
  'pennant',
];

const PATTERNS: CrestPattern[] = [
  'stripes',
  'halves',
  'sash',
  'hoops',
  'quarters',
  'solid',
];

const EMBLEMS: EmblemType[] = [
  'lion',
  'bull',
  'eagle',
  'anchor',
  'wolf',
  'crown',
  'star',
  'trident',
  'sword',
  'flame',
  'horse',
  'dragon',
  'lightning',
  'tower',
  'castle',
  'ball',
];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getCrestConfig(teamId: string): CrestConfig {
  const custom = CUSTOM_CRESTS[teamId];
  if (custom) return custom;
  const h = hashId(teamId);
  return {
    shape: SHAPES[h % SHAPES.length],
    pattern: PATTERNS[(h >> 3) % PATTERNS.length],
    emblem: EMBLEMS[(h >> 6) % EMBLEMS.length],
  };
}

function getShapePath(shape: CrestShape): string {
  switch (shape) {
    case 'classic':
      return 'M15 11 H85 V48 C85 73 67 86 50 94 C33 86 15 73 15 48 Z';
    case 'heraldic':
      return 'M17 17 Q50 5 83 17 V47 C83 72 65 85 50 94 C35 85 17 72 17 47 Z';
    case 'circle':
      return 'M50 8 A42 42 0 1 0 50 92 A42 42 0 1 0 50 8 Z';
    case 'hexagon':
      return 'M50 7 L87 24 V61 L50 93 L13 61 V24 Z';
    case 'diamond':
      return 'M50 6 L92 50 L50 94 L8 50 Z';
    case 'pennant':
      return 'M17 10 H83 V71 L50 94 L17 71 Z';
  }
}

function luminance(hex: string): number {
  const c = (hex || '#111111').replace('#', '');
  if (c.length < 6) return 100;
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

/** Maskot vektörünün arma renklerine uyumlu ve keskin görünmesi için dolgu/kontur seçimi */
function getEmblemColors(primary: string, secondary: string) {
  const l1 = luminance(primary);
  const l2 = luminance(secondary);
  const avg = (l1 + l2) / 2;

  if (avg > 170) {
    return { fill: '#0F172A', stroke: '#FFFFFF' };
  }
  if (l1 < 55 && l2 < 55) {
    return { fill: '#F8FAFC', stroke: '#020617' };
  }
  return { fill: '#FFFFFF', stroke: '#0B1120' };
}

function renderEmblem(
  emblem: EmblemType,
  fill: string,
  stroke: string,
  scale = 1,
) {
  const sw = 3.2;
  const transform =
    scale === 1
      ? undefined
      : `translate(${50 * (1 - scale)}, ${50 * (1 - scale)}) scale(${scale})`;

  switch (emblem) {
    case 'lion':
      // Armaya entegre aslan başı & yele silüeti
      return (
        <G transform={transform}>
          <Path
            d="M50 20 L57 26 L66 23 L67 32 L76 35 L72 44 L78 52 L70 59 L72 68 L62 71 L56 79 L50 75 L44 79 L38 71 L28 68 L30 59 L22 52 L28 44 L24 35 L33 32 L34 23 L43 26 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          {/* Yüz içi detaylar */}
          <Path
            d="M39 44 L46 47 L41 50 Z M61 44 L54 47 L59 50 Z"
            fill={stroke}
          />
          <Path
            d="M45 55 L55 55 L50 61 Z M44 65 Q50 69 56 65"
            fill="none"
            stroke={stroke}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </G>
      );

    case 'bull':
      // Boynuzlu boğa başı silüeti
      return (
        <G transform={transform}>
          <Path
            d="M20 26 C21 40 28 46 37 44 L34 55 L41 72 L50 77 L59 72 L66 55 L63 44 C72 46 79 40 80 26 C74 34 67 36 59 35 L50 33 L41 35 C33 36 26 34 20 26 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          {/* Gözler & burun halkası */}
          <Circle cx="42" cy="51" r="2.6" fill={stroke} />
          <Circle cx="58" cy="51" r="2.6" fill={stroke} />
          <Path
            d="M44 67 A6 6 0 0 0 56 67"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
          />
        </G>
      );

    case 'eagle':
      // Açık kanatlı kartal silüeti
      return (
        <G transform={transform}>
          <Path
            d="M50 22 L55 27 L52 33 L62 35 L80 26 L74 39 L82 43 L69 50 L74 55 L59 57 L55 68 L61 77 L50 73 L39 77 L45 68 L41 57 L26 55 L31 50 L18 43 L26 39 L20 26 L38 35 L48 33 L45 27 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </G>
      );

    case 'anchor':
      // Denizci çapası
      return (
        <G transform={transform}>
          <Path
            d="M50 22 A6 6 0 1 0 50 34 A6 6 0 1 0 50 22 M50 34 V74 M36 42 H64 M26 56 C27 71 39 77 50 77 C61 77 73 71 74 56"
            fill="none"
            stroke={stroke}
            strokeWidth={8.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M50 22 A6 6 0 1 0 50 34 A6 6 0 1 0 50 22 M50 34 V74 M36 42 H64 M26 56 C27 71 39 77 50 77 C61 77 73 71 74 56"
            fill="none"
            stroke={fill}
            strokeWidth={4.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Polygon points="21,58 27,51 31,60" fill={fill} stroke={stroke} strokeWidth={1.6} />
          <Polygon points="79,58 73,51 69,60" fill={fill} stroke={stroke} strokeWidth={1.6} />
        </G>
      );

    case 'wolf':
      // Sivri kulaklı kurt başı silüeti
      return (
        <G transform={transform}>
          <Path
            d="M30 22 L42 34 L50 31 L58 34 L70 22 L73 45 L66 56 L61 68 L50 78 L39 68 L34 56 L27 45 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Path d="M37 46 L46 49 L40 52 Z M63 46 L54 49 L60 52 Z" fill={stroke} />
          <Polygon points="46,64 54,64 50,70" fill={stroke} />
        </G>
      );

    case 'crown':
      // Kraliyet tacı
      return (
        <G transform={transform}>
          <Path
            d="M22 68 L18 36 L35 49 L50 26 L65 49 L82 36 L78 68 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Rect
            x="23"
            y="68"
            width="54"
            height="8"
            rx="2"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <Circle cx="50" cy="23" r="3.5" fill={fill} stroke={stroke} strokeWidth={2} />
          <Circle cx="18" cy="33" r="3" fill={fill} stroke={stroke} strokeWidth={2} />
          <Circle cx="82" cy="33" r="3" fill={fill} stroke={stroke} strokeWidth={2} />
        </G>
      );

    case 'star':
      // Keskin 5 köşeli yıldız
      return (
        <G transform={transform}>
          <Polygon
            points="50,20 58,40 80,41 63,54 69,75 50,63 31,75 37,54 20,41 42,40"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </G>
      );

    case 'trident':
      // Üç dişli mızrak
      return (
        <G transform={transform}>
          <Path
            d="M50 20 V78 M31 30 V48 C31 56 41 59 50 59 C59 59 69 56 69 48 V30"
            fill="none"
            stroke={stroke}
            strokeWidth={8.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M50 20 V78 M31 30 V48 C31 56 41 59 50 59 C59 59 69 56 69 48 V30"
            fill="none"
            stroke={fill}
            strokeWidth={4.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Polygon points="50,15 44,27 56,27" fill={fill} stroke={stroke} strokeWidth={2} />
          <Polygon points="31,24 26,34 36,34" fill={fill} stroke={stroke} strokeWidth={2} />
          <Polygon points="69,24 64,34 74,34" fill={fill} stroke={stroke} strokeWidth={2} />
        </G>
      );

    case 'sword':
      // Çapraz kılıçlar
      return (
        <G transform={transform}>
          <Path
            d="M26 24 L74 72 M74 24 L26 72 M24 62 L38 76 M76 62 L62 76"
            fill="none"
            stroke={stroke}
            strokeWidth={8.5}
            strokeLinecap="round"
          />
          <Path
            d="M26 24 L74 72 M74 24 L26 72 M24 62 L38 76 M76 62 L62 76"
            fill="none"
            stroke={fill}
            strokeWidth={4.6}
            strokeLinecap="round"
          />
        </G>
      );

    case 'flame':
      // Dinamik alev amblemi
      return (
        <G transform={transform}>
          <Path
            d="M52 18 C58 31 73 38 72 56 C71 69 61 78 50 78 C37 78 28 68 28 55 C28 45 35 38 38 31 C40 37 44 39 45 36 C46 28 48 22 52 18 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Path
            d="M50 47 C54 53 59 57 58 64 C57 69 54 72 50 72 C45 72 42 68 42 63 C42 58 46 53 50 47 Z"
            fill={stroke}
          />
        </G>
      );

    case 'horse':
      // Şahlanan at / şövalye başı
      return (
        <G transform={transform}>
          <Path
            d="M36 76 L39 54 L28 50 L31 39 L44 31 L47 22 L56 27 L67 34 L63 44 L54 46 L66 60 L64 76 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Circle cx="52" cy="36" r="2.4" fill={stroke} />
        </G>
      );

    case 'dragon':
      // Stilize ejderha / grifon başı
      return (
        <G transform={transform}>
          <Path
            d="M24 34 L38 24 L46 31 L58 22 L62 34 L77 37 L69 47 L75 56 L61 59 L66 74 L46 74 L40 61 L27 59 L34 48 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Polygon points="48,43 58,45 52,50" fill={stroke} />
        </G>
      );

    case 'lightning':
      // Keskin şimşek
      return (
        <G transform={transform}>
          <Polygon
            points="56,18 28,53 47,53 42,82 72,46 53,46"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </G>
      );

    case 'tower':
      // İkonik kule silüeti
      return (
        <G transform={transform}>
          <Path
            d="M50 18 L54 38 L61 58 L71 76 H58 L54 64 H46 L42 76 H29 L39 58 L46 38 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Path
            d="M38 56 H62"
            stroke={stroke}
            strokeWidth={3}
            strokeLinecap="round"
          />
        </G>
      );

    case 'castle':
      // 3 burçlu kale amblemi
      return (
        <G transform={transform}>
          <Path
            d="M27 75 V32 H36 V40 H44 V32 H56 V40 H64 V32 H73 V75 H57 V61 A7 7 0 0 0 43 61 V75 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </G>
      );

    case 'ball':
    default:
      // Klasik futbol topu amblemi
      return (
        <G transform={transform}>
          <Circle cx="50" cy="50" r="24" fill={fill} stroke={stroke} strokeWidth={sw} />
          <Polygon points="50,38 59,45 56,56 44,56 41,45" fill={stroke} />
          <Path
            d="M50 38 V26 M59 45 L71 41 M56 56 L64 68 M44 56 L36 68 M41 45 L29 41"
            stroke={stroke}
            strokeWidth={2.4}
          />
        </G>
      );
  }
}

/** FM tarzı vektörel, çok şekilli ve armaya entegre maskotlu kulüp logosu */
export function TeamBadge({ team, size = 32 }: { team: Team; size?: number }) {
  const uid = useId();
  const clipId = `crest_${uid.replace(/[^a-zA-Z0-9_]/g, '')}`;
  const crest = getCrestConfig(team.id);
  const shapePath = getShapePath(crest.shape);

  const primary = team.primary || '#1e293b';
  const secondary = team.secondary || '#f8fafc';
  const { fill: emblemFill, stroke: emblemStroke } = getEmblemColors(primary, secondary);

  // Elmas şeklinde maskotun taşmaması için hafif küçültme
  const emblemScale = crest.shape === 'diamond' ? 0.78 : 0.88;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id={clipId}>
            <Path d={shapePath} />
          </ClipPath>
        </Defs>

        {/* Şeklin içine kırpılmış kulüp renkleri ve deseni */}
        <G clipPath={`url(#${clipId})`}>
          <Rect x="0" y="0" width="100" height="100" fill={primary} />

          {crest.pattern === 'stripes' && (
            <G>
              <Rect x="22" y="0" width="18" height="100" fill={secondary} />
              <Rect x="60" y="0" width="18" height="100" fill={secondary} />
            </G>
          )}

          {crest.pattern === 'halves' && (
            <Rect x="50" y="0" width="50" height="100" fill={secondary} />
          )}

          {crest.pattern === 'hoops' && (
            <G>
              <Rect x="0" y="24" width="100" height="18" fill={secondary} />
              <Rect x="0" y="58" width="100" height="18" fill={secondary} />
            </G>
          )}

          {crest.pattern === 'sash' && (
            <Polygon points="0,78 78,0 100,0 100,22 22,100 0,100" fill={secondary} />
          )}

          {crest.pattern === 'quarters' && (
            <G>
              <Rect x="50" y="0" width="50" height="50" fill={secondary} />
              <Rect x="0" y="50" width="50" height="50" fill={secondary} />
            </G>
          )}

          {/* Üstten hafif parlama efekti (metalik/yayın kalitesi hissi) */}
          <Polygon points="0,0 100,0 100,32 0,56" fill="#FFFFFF" opacity={0.12} />

          {/* Armaya entegre vektörel maskot / amblem */}
          {renderEmblem(crest.emblem, emblemFill, emblemStroke, emblemScale)}
        </G>

        {/* Dış kulüp çerçevesi */}
        <Path
          d={shapePath}
          fill="none"
          stroke={secondary}
          strokeWidth={5.5}
          strokeLinejoin="round"
        />
        {/* İnce dış kontrast çizgisi (koyu/açık zeminde net ayrışma) */}
        <Path
          d={shapePath}
          fill="none"
          stroke="#000000"
          strokeOpacity={0.35}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
