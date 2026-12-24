import { Formation, PlayType, Tactic, TacticSettings } from './types';

export interface TacticInfo {
  id: Tactic;
  name: string;
  tagline: string;
  pros: string;
  cons: string;
  /** Kendi gol ihtimali çarpanı */
  attMult: number;
  /** Rakibin gol ihtimali çarpanı (düşük = daha iyi savunma) */
  concedeMult: number;
  /** 90 dakikada yorgunluk kaybı oranı */
  fatigueRate: number;
  /** Sarı kart ihtimali çarpanı */
  yellowMult: number;
  /** Sakatlık ihtimali çarpanı */
  injuryMult: number;
  /** Orta saha ağırlığı bonusu */
  midBonus: number;
  /** Savunma/orta saha gol katılım çarpanı */
  fluidAttack: number;
}

export const TACTICS: TacticInfo[] = [
  {
    id: 'balanced',
    name: 'Dengeli',
    tagline: 'Standart oyun planı',
    pros: 'Dengeli hücum ve savunma',
    cons: 'Özel bir üstünlük sağlamaz',
    attMult: 1.0,
    concedeMult: 1.0,
    fatigueRate: 0.08,
    yellowMult: 1.0,
    injuryMult: 1.0,
    midBonus: 0,
    fluidAttack: 1.0,
  },
  {
    id: 'tikitaka',
    name: 'Tiki-Taka',
    tagline: 'Kısa pas ve topa sahip olma',
    pros: 'Orta saha hakimiyeti, az kart, az gol yeme',
    cons: 'Hücumda daha sabırlı, bitiricilik biraz düşer',
    attMult: 0.96,
    concedeMult: 0.86,
    fatigueRate: 0.07,
    yellowMult: 0.82,
    injuryMult: 0.92,
    midBonus: 3.5,
    fluidAttack: 1.2,
  },
  {
    id: 'gegenpress',
    name: 'Gegenpress',
    tagline: 'Önde şok pres ve yüksek tempo',
    pros: 'Çok yüksek gol şansı (+%16) ve rakibi hataya zorlama',
    cons: 'Hızlı yorulma, fazla kart ve sakatlık riski',
    attMult: 1.16,
    concedeMult: 1.08,
    fatigueRate: 0.16,
    yellowMult: 1.3,
    injuryMult: 1.35,
    midBonus: 1.5,
    fluidAttack: 1.1,
  },
  {
    id: 'totalfutbol',
    name: 'Total Futbol',
    tagline: 'Akıcı mevki değişimi, herkes hücum & savunma',
    pros: 'Genel hücum (+%10) ve orta saha/defanstan gol katkısı',
    cons: 'Yüksek kondisyon tüketimi, savunmada boşluk riski',
    attMult: 1.1,
    concedeMult: 1.04,
    fatigueRate: 0.13,
    yellowMult: 1.05,
    injuryMult: 1.15,
    midBonus: 2.5,
    fluidAttack: 1.6,
  },
  {
    id: 'counter',
    name: 'Kontra Atak',
    tagline: 'Derin savunma, hızlı geçiş hücumu',
    pros: 'Sağlam savunma (-%12 gol yeme) ve hızlı çıkışlar',
    cons: 'Topa az sahip olur, zayıf rakiplere karşı kısır kalabilir',
    attMult: 1.02,
    concedeMult: 0.88,
    fatigueRate: 0.08,
    yellowMult: 1.05,
    injuryMult: 0.95,
    midBonus: -1,
    fluidAttack: 0.85,
  },
  {
    id: 'catenaccio',
    name: 'Katı Savunma',
    tagline: 'Kapalı savunma, skoru koruma',
    pros: 'Çok zor gol yer (-%22), sert blok',
    cons: 'Hücum gücü ciddi düşer, sarı kart riski artar',
    attMult: 0.78,
    concedeMult: 0.78,
    fatigueRate: 0.06,
    yellowMult: 1.22,
    injuryMult: 1.0,
    midBonus: -1.5,
    fluidAttack: 0.75,
  },
];

export function getTactic(id: Tactic): TacticInfo {
  return TACTICS.find((t) => t.id === id) ?? TACTICS[0];
}

export function aiTactic(teamId: string, baseStrength: number): Tactic {
  let h = 0;
  for (const ch of teamId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool: Tactic[] =
    baseStrength >= 78
      ? ['tikitaka', 'gegenpress', 'totalfutbol', 'balanced']
      : baseStrength >= 70
        ? ['balanced', 'counter', 'gegenpress', 'tikitaka']
        : ['counter', 'catenaccio', 'balanced'];
  return pool[h % pool.length];
}

export const DEFAULT_TACTIC_SETTINGS: Required<TacticSettings> = {
  tempo: 'normal',
  line: 'normal',
  passing: 'mixed',
  mentality: 'balanced',
  width: 'normal',
  pressing: 'normal',
  buildUp: 'balanced',
  attackFocus: 'mixed',
  tackling: 'normal',
};

export function normalizeTacticSettings(s?: Partial<TacticSettings>): Required<TacticSettings> {
  return {
    tempo: s?.tempo ?? 'normal',
    line: s?.line ?? 'normal',
    passing: s?.passing ?? 'mixed',
    mentality: s?.mentality ?? 'balanced',
    width: s?.width ?? 'normal',
    pressing: s?.pressing ?? 'normal',
    buildUp: s?.buildUp ?? 'balanced',
    attackFocus: s?.attackFocus ?? 'mixed',
    tackling: s?.tackling ?? 'normal',
  };
}

/** Felsefeye uygun önerilen / yapay zeka detaylı taktik ayarları */
export function presetSettingsForTactic(tactic: Tactic): Required<TacticSettings> {
  switch (tactic) {
    case 'tikitaka':
      return {
        tempo: 'normal',
        line: 'high',
        passing: 'short',
        mentality: 'attacking',
        width: 'narrow',
        pressing: 'normal',
        buildUp: 'shortFromBack',
        attackFocus: 'center',
        tackling: 'cautious',
      };
    case 'gegenpress':
      return {
        tempo: 'high',
        line: 'high',
        passing: 'direct',
        mentality: 'attacking',
        width: 'normal',
        pressing: 'high',
        buildUp: 'balanced',
        attackFocus: 'mixed',
        tackling: 'aggressive',
      };
    case 'totalfutbol':
      return {
        tempo: 'high',
        line: 'high',
        passing: 'short',
        mentality: 'attacking',
        width: 'wide',
        pressing: 'high',
        buildUp: 'shortFromBack',
        attackFocus: 'wings',
        tackling: 'normal',
      };
    case 'counter':
      return {
        tempo: 'high',
        line: 'deep',
        passing: 'direct',
        mentality: 'defensive',
        width: 'wide',
        pressing: 'low',
        buildUp: 'longClear',
        attackFocus: 'wings',
        tackling: 'normal',
      };
    case 'catenaccio':
      return {
        tempo: 'low',
        line: 'deep',
        passing: 'direct',
        mentality: 'defensive',
        width: 'narrow',
        pressing: 'low',
        buildUp: 'longClear',
        attackFocus: 'center',
        tackling: 'aggressive',
      };
    default:
      return { ...DEFAULT_TACTIC_SETTINGS };
  }
}

/**
 * Hem HÜCUM EDEN takımın felsefesini/ayarlarını HEM de SAVUNAN takımın taktiksel zayıf noktalarını
 * hesaba katarak gerçekçi pozisyon/gol tipi seçer!
 * - Tiki-Taka / Geriden Kısa Pas oynayana karşı -> pas hatası (buildUpError) & önde pres golleri artar
 * - Gegenpress / Önde Savunma oynayana karşı -> kontra atak (counter) & savunma arkası koşular artar
 * - Katı Savunma / Derin Çizgi oynayana karşı -> uzaktan şut (longShot), kanat ortası & frikik artar
 * - Sert Müdahale yapan takıma karşı -> frikik (freeKick) & penaltı riski artar
 */
export function pickPlayType(
  tactic: Tactic,
  rawSettings?: Partial<TacticSettings>,
  penalty?: boolean,
  oppTactic: Tactic = 'balanced',
  rawOppSettings?: Partial<TacticSettings>,
): PlayType {
  if (penalty) return 'penalty';
  const s = normalizeTacticSettings(rawSettings);
  const os = normalizeTacticSettings(rawOppSettings);
  const w: Record<Exclude<PlayType, 'penalty'>, number> = {
    tikiTaka: 10,
    wingCross: 12,
    cutback: 10,
    counter: 11,
    longShot: 9,
    highPress: 8,
    buildUpError: 4,
    setPiece: 8,
    freeKick: 7,
    soloDribble: 9,
  };

  // --- 1) HÜCUM EDEN TAKIMIN TARZI ---
  if (tactic === 'tikitaka') {
    w.tikiTaka += 28;
    w.cutback += 10;
    w.soloDribble += 6;
    w.counter -= 6;
  } else if (tactic === 'gegenpress') {
    w.highPress += 28;
    w.counter += 12;
    w.cutback += 6;
  } else if (tactic === 'totalfutbol') {
    w.tikiTaka += 16;
    w.wingCross += 14;
    w.cutback += 14;
    w.soloDribble += 8;
  } else if (tactic === 'counter') {
    w.counter += 32;
    w.wingCross += 10;
    w.tikiTaka -= 7;
  } else if (tactic === 'catenaccio') {
    w.counter += 18;
    w.setPiece += 18;
    w.freeKick += 10;
    w.longShot += 8;
    w.tikiTaka -= 7;
  }

  if (s.passing === 'short') {
    w.tikiTaka += 14;
    w.cutback += 6;
  } else if (s.passing === 'direct') {
    w.counter += 14;
    w.wingCross += 8;
    w.longShot += 5;
  }

  if (s.attackFocus === 'wings' || s.width === 'wide') {
    w.wingCross += 18;
    w.cutback += 16;
  }
  if (s.attackFocus === 'center' || s.width === 'narrow') {
    w.tikiTaka += 14;
    w.soloDribble += 10;
    w.longShot += 8;
    w.wingCross -= 6;
  }
  if (s.pressing === 'high') {
    w.highPress += 18;
    w.buildUpError += 8;
  }
  if (s.mentality === 'attacking') {
    w.soloDribble += 6;
    w.longShot += 5;
  } else if (s.mentality === 'defensive') {
    w.counter += 10;
    w.setPiece += 8;
  }

  // --- 2) SAVUNAN TAKIMIN ZAYIF NOKTASI (Gerçekçi Risk-Ödül!) ---
  // Tiki-Taka veya Geriden Kısa Pas oynayan rakip -> pas hatasından gol/pozisyon yer!
  if (oppTactic === 'tikitaka' || os.buildUp === 'shortFromBack') {
    w.buildUpError += 24;
    w.highPress += 14;
  }
  // Gegenpress / Total Futbol / Önde Savunma oynayan rakip -> kontradan ve ara pastan gol yer!
  if (oppTactic === 'gegenpress' || oppTactic === 'totalfutbol' || os.line === 'high') {
    w.counter += 26;
    w.soloDribble += 8;
  }
  // Katı Savunma / Derin Çizgi oynayan rakip -> uzaktan şut, orta ve duran toptan gol yer!
  if (oppTactic === 'catenaccio' || os.line === 'deep') {
    w.longShot += 18;
    w.wingCross += 12;
    w.setPiece += 10;
    w.counter -= 6;
  }
  // Sert müdahale yapan rakip -> tehlikeli yerden frikik verir!
  if (os.tackling === 'aggressive') {
    w.freeKick += 18;
  }

  const entries = Object.entries(w) as [Exclude<PlayType, 'penalty'>, number][];
  const total = entries.reduce((sum, [, val]) => sum + Math.max(2, val), 0);
  let r = Math.random() * total;
  for (const [key, val] of entries) {
    r -= Math.max(2, val);
    if (r <= 0) return key;
  }
  return 'wingCross';
}

/** Taktik ekranı için canlı Güçlü Yanlar & Riskler özeti üretir */
export function describeTacticProfile(tactic: Tactic, rawSettings?: Partial<TacticSettings>): {
  strengths: string[];
  risks: string[];
} {
  const s = normalizeTacticSettings(rawSettings);
  const strengths: string[] = [];
  const risks: string[] = [];

  if (tactic === 'tikitaka' || s.passing === 'short') strengths.push('Kısa pas üçgenleri & top hakimiyeti');
  if (tactic === 'gegenpress' || s.pressing === 'high') strengths.push('Önde şok presle top kapma');
  if (tactic === 'counter' || s.passing === 'direct') strengths.push('Savunma arkasına hızlı kontra');
  if (s.attackFocus === 'wings' || s.width === 'wide') strengths.push('Kanat bindirmeleri & sıfırdan ortalar');
  if (s.attackFocus === 'center') strengths.push('Merkezden delme & yay dışından şut');
  if (s.tackling === 'aggressive') strengths.push('İkili mücadele üstünlüğü');

  if (tactic === 'tikitaka' || s.buildUp === 'shortFromBack') risks.push('Geriden çıkarken pas hatası riski');
  if (tactic === 'gegenpress' || tactic === 'totalfutbol' || s.line === 'high') risks.push('Savunma arkasına kontra yeme riski');
  if (tactic === 'catenaccio' || s.line === 'deep') risks.push('Uzaktan şut & ceza sahası baskısı');
  if (s.tackling === 'aggressive') risks.push('Kart, frikik ve penaltı verme riski');
  if (s.tempo === 'high' && s.pressing === 'high') risks.push('Yüksek kondisyon tüketimi');

  return {
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
  };
}

const FORMATION_BASE_COORDS: Record<Formation, [number, number][]> = {
  '4-4-2': [
    [0.045, 0.5],
    [0.19, 0.14], [0.16, 0.38], [0.16, 0.62], [0.19, 0.86],
    [0.35, 0.14], [0.32, 0.39], [0.32, 0.61], [0.35, 0.86],
    [0.47, 0.36], [0.47, 0.64],
  ],
  '4-3-3': [
    [0.045, 0.5],
    [0.2, 0.13], [0.16, 0.38], [0.16, 0.62], [0.2, 0.87],
    [0.31, 0.5], [0.36, 0.28], [0.36, 0.72],
    [0.47, 0.16], [0.49, 0.5], [0.47, 0.84],
  ],
  '4-2-3-1': [
    [0.045, 0.5],
    [0.19, 0.14], [0.16, 0.38], [0.16, 0.62], [0.19, 0.86],
    [0.29, 0.37], [0.29, 0.63],
    [0.4, 0.16], [0.41, 0.5], [0.4, 0.84],
    [0.49, 0.5],
  ],
  '4-5-1': [
    [0.045, 0.5],
    [0.18, 0.14], [0.15, 0.38], [0.15, 0.62], [0.18, 0.86],
    [0.32, 0.13], [0.3, 0.32], [0.29, 0.5], [0.3, 0.68], [0.32, 0.87],
    [0.47, 0.5],
  ],
  '3-5-2': [
    [0.045, 0.5],
    [0.17, 0.24], [0.15, 0.5], [0.17, 0.76],
    [0.33, 0.11], [0.31, 0.33], [0.29, 0.5], [0.31, 0.67], [0.33, 0.89],
    [0.47, 0.36], [0.47, 0.64],
  ],
  '3-4-3': [
    [0.045, 0.5],
    [0.17, 0.24], [0.15, 0.5], [0.17, 0.76],
    [0.34, 0.14], [0.32, 0.39], [0.32, 0.61], [0.34, 0.86],
    [0.47, 0.18], [0.49, 0.5], [0.47, 0.82],
  ],
  '5-3-2': [
    [0.045, 0.5],
    [0.22, 0.11], [0.16, 0.3], [0.14, 0.5], [0.16, 0.7], [0.22, 0.89],
    [0.33, 0.27], [0.31, 0.5], [0.33, 0.73],
    [0.46, 0.37], [0.46, 0.63],
  ],
};

/**
 * Formasyon + savunma çizgisi + oyun genişliği + mantaliteye göre
 * ev sahibi yönünde (soldan sağa) 11 oyuncunun taban (x, y) koordinatlarını döndürür.
 */
export function formationPositions(
  formation: Formation,
  rawSettings?: Partial<TacticSettings>,
  tactic: Tactic = 'balanced',
): [number, number][] {
  const s = normalizeTacticSettings(rawSettings);
  const base = FORMATION_BASE_COORDS[formation] ?? FORMATION_BASE_COORDS['4-4-2'];
  const lineShift = s.line === 'high' ? 0.055 : s.line === 'deep' ? -0.045 : 0;
  const mentShift = s.mentality === 'attacking' ? 0.045 : s.mentality === 'defensive' ? -0.04 : 0;
  const tacShift =
    tactic === 'gegenpress' || tactic === 'totalfutbol' ? 0.025 : tactic === 'catenaccio' ? -0.035 : 0;
  const widthScale = s.width === 'wide' ? 1.14 : s.width === 'narrow' ? 0.8 : 1.0;

  return base.map(([bx, by], idx) => {
    if (idx === 0) return [bx, by];
    const x = Math.max(0.1, Math.min(0.58, bx + lineShift + mentShift + tacShift));
    const y = Math.max(0.07, Math.min(0.93, 0.5 + (by - 0.5) * widthScale));
    return [x, y];
  });
}
