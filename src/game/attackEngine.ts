import { MatchEvent, PlayType, Tactic, TacticSettings } from './types';

export interface AttackStep {
  kind: 'pass' | 'dribble' | 'cross' | 'steal' | 'setPiece' | 'varWait';
  actorIdx: number;
  targetIdx?: number;
  fromX: number; // 0..1 ev sahibi yönünde (soldan sağa)
  fromY: number; // 0..1
  toX: number;
  toY: number;
  loft: number; // 0 = yerden, 0.3..1.0 = havadan yay
  durationMs: number;
  commentary?: string;
  isDefActor?: boolean;
  wallAtX?: number;
}

export type FinishType =
  | 'lowDrive'
  | 'finesse'
  | 'lob'
  | 'header'
  | 'volley'
  | 'rocket'
  | 'roundGK'
  | 'penalty';

export interface ProceduralAttack {
  badge: string;
  steps: AttackStep[];
  totalBuildMs: number;
  shotStartX: number;
  shotStartY: number;
  shooterIdx: number;
  finish: FinishType;
  shotLoft: number;
  shotComment: string;
  isPenalty?: boolean;
  isVarPenalty?: boolean;
}

const rng = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const shortName = (full?: string) => {
  if (!full) return 'Oyuncu';
  const parts = full.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : full;
};

/**
 * FM 2D tarzı prosedürel atak üreticisi:
 * Başlangıç bölgesi × 2-5 paslık dinamik zincir × kanat/ters kanat × 7 farklı şut fiziği
 * = binlerce benzersiz, taktiğe birebir uyumlu 2D pozisyon!
 */
export function generateProceduralAttack(
  play: PlayType,
  ev: MatchEvent,
  tShort: string,
  tactic: Tactic,
  settings: Required<TacticSettings>,
): ProceduralAttack {
  const s = Math.random() < 0.5 ? -1 : 1; // üst veya alt kanat polaritesi
  const y = (v: number) => Math.max(0.08, Math.min(0.92, s > 0 ? v : 1 - v));
  const shooterName = shortName(ev.playerName);
  const assistName = shortName(ev.assistPlayerName || ev.playerName);
  const tempoScale = settings.tempo === 'high' ? 0.86 : settings.tempo === 'low' ? 1.14 : 1.0;
  const dur = (ms: number) => Math.round(ms * tempoScale);

  const steps: AttackStep[] = [];
  let shooterIdx = 9;
  let finish: FinishType = 'lowDrive';
  let badge = 'ATAK';

  if (play === 'penalty') {
    badge = ev.varPenalty ? 'VAR · PENALTI' : 'PENALTI';
    finish = 'penalty';
    if (ev.varPenalty) {
      steps.push({
        kind: 'varWait',
        actorIdx: 9,
        fromX: 0.84,
        fromY: 0.5,
        toX: 0.86,
        toY: 0.5,
        loft: 0,
        durationMs: 1200,
        commentary: '📺 Ceza sahasında düşüş! Hakem VAR monitöründe...',
      });
    }
    steps.push({
      kind: 'setPiece',
      actorIdx: 9,
      fromX: 0.82,
      fromY: 0.5,
      toX: 0.885,
      toY: 0.5,
      loft: 0,
      durationMs: 650,
      commentary: `⚪ ${shooterName} penaltı noktasına geldi, nefesler tutuldu...`,
    });
  } else if (play === 'tikiTaka') {
    const variant = Math.floor(Math.random() * 3);
    badge = variant === 2 ? 'VERKAÇ' : 'TİKİ-TAKA';
    const sx = rng(0.83, 0.89);
    const sy = rng(0.38, 0.62);
    if (variant === 0) {
      // 4 paslık merkez kısa pas üçgeni
      const x1 = rng(0.46, 0.54);
      const x2 = rng(0.58, 0.65);
      const x3 = rng(0.7, 0.77);
      steps.push(
        { kind: 'pass', actorIdx: 2, targetIdx: 6, fromX: 0.34, fromY: y(0.42), toX: x1, toY: y(0.56), loft: 0, durationMs: dur(320), commentary: `🔄 ${tShort} kısa paslarla oyun kuruyor` },
        { kind: 'pass', actorIdx: 6, targetIdx: 7, fromX: x1, fromY: y(0.56), toX: x2, toY: y(0.36), loft: 0, durationMs: dur(310) },
        { kind: 'pass', actorIdx: 7, targetIdx: 10, fromX: x2, fromY: y(0.36), toX: x3, toY: y(0.62), loft: 0, durationMs: dur(310), commentary: `🎯 ${assistName} tek pasla savunma arasına oynadı!` },
        { kind: 'pass', actorIdx: 10, targetIdx: 9, fromX: x3, fromY: y(0.62), toX: sx, toY: sy, loft: 0, durationMs: dur(320) },
      );
      finish = pick(['finesse', 'lowDrive']);
    } else if (variant === 1) {
      // Sahte 9 duvar pası + çapraz ara pas
      steps.push(
        { kind: 'pass', actorIdx: 6, targetIdx: 9, fromX: 0.54, fromY: y(0.65), toX: 0.69, toY: 0.5, loft: 0, durationMs: dur(360), commentary: `🔄 ${tShort} merkezde üçgen kurdu` },
        { kind: 'pass', actorIdx: 9, targetIdx: 8, fromX: 0.69, fromY: 0.5, toX: 0.65, toY: y(0.28), loft: 0, durationMs: dur(320) },
        { kind: 'pass', actorIdx: 8, targetIdx: 10, fromX: 0.65, fromY: y(0.28), toX: sx, toY: sy, loft: 0.15, durationMs: dur(440), commentary: `🎯 ${assistName} savunma arkasına iğne deliğinden pas!` },
      );
      shooterIdx = 10;
      finish = pick(['finesse', 'lob', 'lowDrive']);
    } else {
      // Ceza sahası önünde hızlı verkaç (one-two)
      steps.push(
        { kind: 'dribble', actorIdx: 9, fromX: 0.58, fromY: y(0.55), toX: 0.72, toY: y(0.48), loft: 0, durationMs: dur(400), commentary: `⚡ ${shooterName} merkezden hızlandı` },
        { kind: 'pass', actorIdx: 9, targetIdx: 7, fromX: 0.72, fromY: y(0.48), toX: 0.79, toY: y(0.62), loft: 0, durationMs: dur(320) },
        { kind: 'pass', actorIdx: 7, targetIdx: 9, fromX: 0.79, fromY: y(0.62), toX: sx, toY: sy, loft: 0, durationMs: dur(360), commentary: `🎯 Harika verkaç! ${shooterName} kaleciyle karşı karşıya!` },
      );
      finish = pick(['lowDrive', 'roundGK']);
    }
  } else if (play === 'wingCross') {
    const variant = Math.floor(Math.random() * 3);
    badge = variant === 2 ? 'TERS KANAT' : 'KANAT ORTASI';
    const wingIdx = s > 0 ? 8 : 5;
    const targetX = rng(0.86, 0.91);
    const targetY = rng(0.38, 0.62);
    if (variant === 0) {
      // Kanat bindirmesi + kavisli orta + kafa
      steps.push(
        { kind: 'pass', actorIdx: 6, targetIdx: wingIdx, fromX: 0.52, fromY: 0.5, toX: 0.72, toY: y(0.86), loft: 0.35, durationMs: dur(380), commentary: `🪽 ${tShort} oyunu kanada açtı` },
        { kind: 'dribble', actorIdx: wingIdx, fromX: 0.72, fromY: y(0.86), toX: 0.9, toY: y(0.89), loft: 0, durationMs: dur(420) },
        { kind: 'cross', actorIdx: wingIdx, targetIdx: 9, fromX: 0.9, fromY: y(0.89), toX: targetX, toY: targetY, loft: 0.95, durationMs: dur(520), commentary: `🪽 ${assistName} arka direğe kavisli ortaladı!` },
      );
      finish = pick(['header', 'volley']);
    } else if (variant === 1) {
      // Bek bindirmesi (overlap) + erken orta
      const fbIdx = s > 0 ? 4 : 1;
      steps.push(
        { kind: 'pass', actorIdx: wingIdx, targetIdx: fbIdx, fromX: 0.68, fromY: y(0.76), toX: 0.84, toY: y(0.91), loft: 0, durationMs: dur(420), commentary: `⚡ Bek bindirmesi! ${tShort} kanattan yükleniyor` },
        { kind: 'cross', actorIdx: fbIdx, targetIdx: 9, fromX: 0.84, fromY: y(0.91), toX: targetX, toY: targetY, loft: 0.85, durationMs: dur(540), commentary: `🪽 Ceza sahasına adrese teslim orta!` },
      );
      finish = 'header';
    } else {
      // Ters kanada diyagonal uzun top + tek vuruş orta
      steps.push(
        { kind: 'pass', actorIdx: 5, targetIdx: 8, fromX: 0.48, fromY: y(0.18), toX: 0.78, toY: y(0.86), loft: 0.85, durationMs: dur(520), commentary: `🚀 ${tShort} ters kanada nefis diyagonal top attı!` },
        { kind: 'cross', actorIdx: 8, targetIdx: 9, fromX: 0.78, fromY: y(0.86), toX: targetX, toY: targetY, loft: 0.7, durationMs: dur(480), commentary: `🪽 Tek dokunuşla ceza sahasına kesildi!` },
      );
      finish = pick(['volley', 'header']);
    }
  } else if (play === 'cutback') {
    badge = 'SIFIRDAN PAS';
    const wingIdx = s > 0 ? 8 : 5;
    const sx = rng(0.83, 0.88);
    const sy = rng(0.42, 0.58);
    steps.push(
      { kind: 'pass', actorIdx: 6, targetIdx: wingIdx, fromX: 0.58, fromY: y(0.62), toX: 0.78, toY: y(0.85), loft: 0, durationMs: dur(360), commentary: `💨 ${tShort} kanattan çizgiye indi` },
      { kind: 'dribble', actorIdx: wingIdx, fromX: 0.78, fromY: y(0.85), toX: 0.95, toY: y(0.82), loft: 0, durationMs: dur(440) },
      { kind: 'pass', actorIdx: wingIdx, targetIdx: 9, fromX: 0.95, fromY: y(0.82), toX: sx, toY: sy, loft: 0, durationMs: dur(400), commentary: `⚡ ${assistName} sıfırdan penaltı noktasına yerden çıkardı!` },
    );
    finish = pick(['lowDrive', 'volley']);
  } else if (play === 'counter') {
    const variant = Math.floor(Math.random() * 2);
    badge = 'KONTRA ATAK';
    const sx = rng(0.83, 0.89);
    const sy = rng(0.36, 0.64);
    if (variant === 0) {
      // Kendi yarı sahasından 50m uzun ara pas + 1v1 sprint
      steps.push(
        { kind: 'steal', actorIdx: 2, fromX: 0.24, fromY: y(0.45), toX: 0.34, toY: y(0.48), loft: 0, durationMs: dur(320), commentary: `🚀 ${tShort} kendi sahasından kontraya fırladı!` },
        { kind: 'pass', actorIdx: 2, targetIdx: 9, fromX: 0.34, fromY: y(0.48), toX: 0.68, toY: sy, loft: 0.8, durationMs: dur(500), commentary: `🎯 Savunma arkasına müthiş uzun top!` },
        { kind: 'dribble', actorIdx: 9, fromX: 0.68, fromY: sy, toX: sx, toY: sy, loft: 0, durationMs: dur(440), commentary: `⚡ ${shooterName} kaleciyle karşı karşıya!` },
      );
      finish = pick(['lob', 'lowDrive', 'roundGK']);
    } else {
      // 3'e 2 hızlı kontra + boş arkadaşına pas
      steps.push(
        { kind: 'dribble', actorIdx: 7, fromX: 0.36, fromY: 0.5, toX: 0.62, toY: y(0.38), loft: 0, durationMs: dur(440), commentary: `🚀 ${tShort} 3'e 2 hızlı kontra yakaladı!` },
        { kind: 'pass', actorIdx: 7, targetIdx: 10, fromX: 0.62, fromY: y(0.38), toX: 0.78, toY: y(0.7), loft: 0, durationMs: dur(360) },
        { kind: 'pass', actorIdx: 10, targetIdx: 9, fromX: 0.78, fromY: y(0.7), toX: sx, toY: sy, loft: 0, durationMs: dur(380), commentary: `⚡ Boş köşedeki ${shooterName}'e pas!` },
      );
      finish = 'lowDrive';
    }
  } else if (play === 'highPress') {
    badge = 'ŞOK PRES';
    const sx = rng(0.82, 0.88);
    const sy = rng(0.38, 0.62);
    steps.push(
      { kind: 'steal', actorIdx: 7, fromX: 0.68, fromY: y(0.58), toX: 0.77, toY: y(0.6), loft: 0, durationMs: dur(460), commentary: `🔥 ${tShort} önde şok presle rakibi hataya zorladı!` },
      { kind: 'pass', actorIdx: 7, targetIdx: 9, fromX: 0.77, fromY: y(0.6), toX: sx, toY: sy, loft: 0, durationMs: dur(400), commentary: `⚡ Top kapıldı! ${shooterName} ceza sahasında boş!` },
    );
    finish = pick(['lowDrive', 'finesse']);
  } else if (play === 'buildUpError') {
    badge = 'PAS HATASI!';
    const sx = rng(0.83, 0.89);
    const sy = rng(0.4, 0.6);
    steps.push(
      { kind: 'pass', actorIdx: 0, targetIdx: 2, fromX: 0.93, fromY: 0.5, toX: 0.83, toY: y(0.66), loft: 0, durationMs: dur(420), isDefActor: true, commentary: `⚠️ Savunma geriden kısa pasla çıkmaya çalışıyor...` },
      { kind: 'steal', actorIdx: 9, fromX: 0.83, fromY: y(0.66), toX: sx, toY: sy, loft: 0, durationMs: dur(560), commentary: `😱 KRİTİK PAS HATASI! ${shooterName} araya girdi, kaleci hazırlıksız!` },
    );
    finish = pick(['lowDrive', 'lob']);
  } else if (play === 'longShot') {
    badge = 'UZAKTAN ŞUT';
    const sx = rng(0.7, 0.76);
    const sy = rng(0.36, 0.64);
    steps.push(
      { kind: 'pass', actorIdx: 5, targetIdx: 7, fromX: 0.56, fromY: y(0.75), toX: 0.66, toY: sy, loft: 0, durationMs: dur(420), commentary: `💥 ${tShort} ceza sahası dışında şut açısı arıyor` },
      { kind: 'dribble', actorIdx: 7, fromX: 0.66, fromY: sy, toX: sx, toY: sy, loft: 0, durationMs: dur(460), commentary: `🎯 ${shooterName} önünü boşalttı, gerildi...` },
    );
    shooterIdx = 7;
    finish = 'rocket';
  } else if (play === 'freeKick') {
    badge = 'FRİKİK';
    const sx = rng(0.72, 0.77);
    const sy = rng(0.36, 0.64);
    steps.push({
      kind: 'setPiece',
      actorIdx: 7,
      fromX: sx - 0.03,
      fromY: sy,
      toX: sx,
      toY: sy,
      loft: 0,
      durationMs: 950,
      wallAtX: sx + 0.085,
      commentary: `🎯 Baraj kuruldu! ${shooterName} tehlikeli noktadan frikik kullanacak...`,
    });
    shooterIdx = 7;
    finish = 'finesse';
  } else if (play === 'setPiece') {
    const shortCorner = Math.random() < 0.35;
    badge = shortCorner ? 'KISA KORNER' : 'KORNER';
    const cY = y(0.95);
    const targetX = rng(0.86, 0.91);
    const targetY = rng(0.39, 0.61);
    if (shortCorner) {
      steps.push(
        { kind: 'pass', actorIdx: 8, targetIdx: 6, fromX: 0.97, fromY: cY, toX: 0.88, toY: y(0.84), loft: 0, durationMs: dur(440), commentary: `🚩 ${tShort} paslaşarak kısa korner kullandı!` },
        { kind: 'cross', actorIdx: 6, targetIdx: 9, fromX: 0.88, fromY: y(0.84), toX: targetX, toY: targetY, loft: 0.9, durationMs: dur(560), commentary: `🪽 Ön direğe kavisli orta geldi!` },
      );
    } else {
      steps.push(
        { kind: 'setPiece', actorIdx: 8, fromX: 0.97, fromY: cY, toX: 0.97, toY: cY, loft: 0, durationMs: 380, commentary: `🚩 ${tShort} korner kullanıyor, ceza sahası kalabalık!` },
        { kind: 'cross', actorIdx: 8, targetIdx: 9, fromX: 0.97, fromY: cY, toX: targetX, toY: targetY, loft: 1.0, durationMs: dur(660), commentary: `🪽 Penaltı noktasına yüksek orta!` },
      );
    }
    finish = pick(['header', 'volley']);
  } else {
    // soloDribble — içe kat etme veya slalom dribling
    const cutIn = Math.random() < 0.5;
    badge = cutIn ? 'İÇE KAT ETME' : 'DRİBLİNG';
    const sx = rng(0.82, 0.88);
    const sy = rng(0.38, 0.62);
    if (cutIn) {
      steps.push(
        { kind: 'pass', actorIdx: 6, targetIdx: 9, fromX: 0.52, fromY: 0.5, toX: 0.68, toY: y(0.82), loft: 0, durationMs: dur(360), commentary: `💨 ${shooterName} kanatta bire bir kaldı!` },
        { kind: 'dribble', actorIdx: 9, fromX: 0.68, fromY: y(0.82), toX: sx, toY: sy, loft: 0, durationMs: dur(680), commentary: `⚡ ${shooterName} rakibini geçip içe kat etti!` },
      );
      finish = 'finesse';
    } else {
      steps.push(
        { kind: 'dribble', actorIdx: 9, fromX: 0.52, fromY: y(0.58), toX: 0.69, toY: y(0.42), loft: 0, durationMs: dur(480), commentary: `💨 ${shooterName} çalımlarla savunmanın arasına daldı!` },
        { kind: 'dribble', actorIdx: 9, fromX: 0.69, fromY: y(0.42), toX: sx, toY: sy, loft: 0, durationMs: dur(520), commentary: `🔥 İki savunmacıyı birden geçti!` },
      );
      finish = pick(['lowDrive', 'roundGK', 'finesse']);
    }
  }

  const last = steps[steps.length - 1];
  const totalBuildMs = steps.reduce((sum, st) => sum + st.durationMs, 0);

  const shotCommentByFinish: Record<FinishType, string> = {
    lowDrive: `🔥 ${shooterName} yerden sert vurdu!`,
    finesse: `🎯 ${shooterName} uzak köşeye plaseyi bıraktı!`,
    lob: `✨ ${shooterName} kalecinin üstünden aşırtma denedi!`,
    header: `🔥 ${shooterName} yükseldi, kafayı vurdu!`,
    volley: `💥 ${shooterName} gelişine nefis vole vurdu!`,
    rocket: `💥 ${shooterName} 25 metreden füzeyi yolladı!`,
    roundGK: `⚡ ${shooterName} kaleciyi çalımlayıp vurdu!`,
    penalty: `⚡ ${shooterName} penaltıyı kullandı!`,
  };

  const shotLoftByFinish: Record<FinishType, number> = {
    lowDrive: 0.1,
    finesse: 0.35,
    lob: 0.95,
    header: 0.3,
    volley: 0.45,
    rocket: 0.5,
    roundGK: 0.05,
    penalty: 0.2,
  };

  // Taktik uyumlu küçük etiket vurgusu
  if (tactic === 'totalfutbol' && play === 'wingCross') badge = 'TOTAL FUTBOL';

  return {
    badge,
    steps,
    totalBuildMs,
    shotStartX: last.toX,
    shotStartY: last.toY,
    shooterIdx,
    finish,
    shotLoft: shotLoftByFinish[finish],
    shotComment: shotCommentByFinish[finish],
    isPenalty: play === 'penalty',
    isVarPenalty: Boolean(ev.varPenalty),
  };
}
