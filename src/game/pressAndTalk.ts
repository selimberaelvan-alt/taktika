import { isRival } from './negotiation';
import { computeTable } from './table';
import { getTactic } from './tactics';
import { GameState, Match, TeamTalk } from './types';

export type MatchContextKind =
  | 'final'
  | 'playoff'
  | 'friendly'
  | 'europe'
  | 'cup'
  | 'derby'
  | 'titleRace'
  | 'relegation'
  | 'underdog'
  | 'favorite'
  | 'standard';

export interface PressOption {
  id: string;
  label: string;
  headline: string;
  moraleDelta: number;
  talkEffect?: TeamTalk;
}

export interface PressQuestion {
  week: number;
  context: MatchContextKind;
  importanceBadge: string;
  journalist: string;
  question: string;
  options: PressOption[];
}

export interface MatchTalkChoice {
  id: string;
  tone: TeamTalk;
  title: string;
  speech: string;
  effectHint: string;
}

export interface TalkReaction {
  talk: TeamTalk;
  motivated: number;
  nervous: number;
  neutral: number;
  quote: string;
  summary: string;
}

export function detectMatchContext(state: GameState, nextMatch?: Match): {
  kind: MatchContextKind;
  badge: string;
  oppName: string;
  isHome: boolean;
  strengthDiff: number;
} {
  const me = state.teams.find((t) => t.id === state.userTeamId)!;
  const oppId = nextMatch ? (nextMatch.homeId === me.id ? nextMatch.awayId : nextMatch.homeId) : undefined;
  const opp = oppId ? state.teams.find((t) => t.id === oppId) : undefined;
  const isHome = nextMatch ? nextMatch.homeId === me.id : true;
  const oppName = opp?.name ?? 'Rakip';
  const strengthDiff = opp ? me.baseStrength - opp.baseStrength : 0;

  if (nextMatch?.cupId === 'friendly') {
    return { kind: 'friendly', badge: '⚽ HAZIRLIK MAÇI', oppName, isHome, strengthDiff };
  }
  if (nextMatch?.roundName?.startsWith('Yükselme Play-Off')) {
    return { kind: 'playoff', badge: `🏟️ ${nextMatch.roundName.toUpperCase()}`, oppName, isHome, strengthDiff };
  }
  if (nextMatch?.cupId === 'superCup' || nextMatch?.roundName === 'Final') {
    return { kind: 'final', badge: '🏆 FİNAL MAÇI', oppName, isHome, strengthDiff };
  }
  if (nextMatch?.cupId === 'ucl' || nextMatch?.cupId === 'uel' || nextMatch?.cupId === 'uecl') {
    return { kind: 'europe', badge: `🌍 AVRUPA · ${(nextMatch.roundName ?? 'ELEME').toUpperCase()}`, oppName, isHome, strengthDiff };
  }
  if (nextMatch?.cupId === 'domestic') {
    return { kind: 'cup', badge: `🏅 KUPA · ${(nextMatch.roundName ?? 'ELEME').toUpperCase()}`, oppName, isHome, strengthDiff };
  }
  if (opp && isRival(me, opp)) {
    return { kind: 'derby', badge: '🔥 EZELİ DERBİ', oppName, isHome, strengthDiff };
  }

  const table = computeTable(state);
  const myPos = table.findIndex((r) => r.teamId === me.id) + 1;
  const oppPos = opp ? table.findIndex((r) => r.teamId === opp.id) + 1 : 10;

  if (state.currentWeek >= 8 && myPos > 0 && myPos <= 4 && oppPos > 0 && oppPos <= 4) {
    return { kind: 'titleRace', badge: '⚔️ ZİRVE YARIŞI', oppName, isHome, strengthDiff };
  }
  if (state.currentWeek >= 10 && myPos >= Math.max(12, table.length - 4)) {
    return { kind: 'relegation', badge: '🚨 KRİTİK DÜŞME HATTI', oppName, isHome, strengthDiff };
  }
  if (strengthDiff <= -6) {
    return { kind: 'underdog', badge: '⚡ DEV RAKİP SINAVI', oppName, isHome, strengthDiff };
  }
  if (strengthDiff >= 6) {
    return { kind: 'favorite', badge: '🎯 FAVORİ MAÇI', oppName, isHome, strengthDiff };
  }
  return { kind: 'standard', badge: isHome ? '🏟️ EV SAHİBİ LİG MAÇI' : '✈️ DEPLASMAN LİG MAÇI', oppName, isHome, strengthDiff };
}

function pickBySeed<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

/** Maçın önemine, rakibe, form durumuna ve taktiğe göre zengin basın soruları üretir. */
export function getWeeklyPressQuestion(state: GameState, nextMatch?: Match): PressQuestion {
  const me = state.teams.find((t) => t.id === state.userTeamId)!;
  const ctx = detectMatchContext(state, nextMatch);
  const seed = state.season * 101 + state.currentWeek * 17 + (nextMatch?.id.length ?? 0) * 7;

  const recent = [...state.matches]
    .filter((m) => m.played && (m.homeId === me.id || m.awayId === me.id))
    .sort((a, b) => b.week - a.week)
    .slice(0, 3);
  const wins = recent.filter((m) => (m.homeId === me.id ? m.homeGoals > m.awayGoals : m.awayGoals > m.homeGoals)).length;
  const losses = recent.filter((m) => (m.homeId === me.id ? m.homeGoals < m.awayGoals : m.awayGoals < m.homeGoals)).length;

  const myPlayers = state.players.filter((p) => p.teamId === me.id);
  const topScorer = [...myPlayers].sort((a, b) => b.goals - a.goals || b.rating - a.rating)[0];
  const youngStar = [...myPlayers].filter((p) => p.age <= 22).sort((a, b) => b.rating - a.rating)[0];
  const injuredList = myPlayers.filter((p) => p.injured > 0).sort((a, b) => b.rating - a.rating);
  const injuredStar = injuredList[0];
  const suspendedStar = myPlayers.filter((p) => p.suspended > 0).sort((a, b) => b.rating - a.rating)[0];
  const xiPlayers = state.lineup.map((id) => myPlayers.find((p) => p.id === id)).filter(Boolean);
  const avgStam =
    xiPlayers.length > 0
      ? xiPlayers.reduce((s, p) => s + (p!.stamina ?? 100), 0) / xiPlayers.length
      : 90;
  const oppId = nextMatch ? (nextMatch.homeId === me.id ? nextMatch.awayId : nextMatch.homeId) : undefined;
  const h2hRec = oppId ? state.h2h?.[oppId] : undefined;
  const tacticName = getTactic(state.tactic).name;

  if (ctx.kind === 'friendly') {
    return {
      week: state.currentWeek,
      context: ctx.kind,
      importanceBadge: ctx.badge,
      journalist: 'Kamp Muhabiri',
      question: `Sezon öncesi kampında ${ctx.oppName} ile hazırlık maçına çıkıyorsunuz. Bu maçta önceliğiniz skor mu, yoksa yeni taktik ve oyuncuların uyumu mu?`,
      options: [
        { id: 'fr1', label: 'Hazırlık maçında bile kazanma alışkanlığı şart, ciddiyetle oynayacağız!', headline: `"Hazırlıkta bile kazanacağız!" — Yüksek tempo (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' },
        { id: 'fr2', label: 'Önceliğimiz taktiksel diziliş, pas uyumu ve sakatlıksız bir 90 dakika.', headline: `"Taktik ve uyum önceliğimiz." — Dengeli kamp (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' },
        { id: 'fr3', label: 'Gençler ve yeni transferler kendilerini baskısızca göstersin istiyorum.', headline: `"Herkes kendini gösterecek." — Rahat ortam (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' },
      ],
    };
  }

  if (ctx.kind === 'playoff') {
    return {
      week: state.currentWeek,
      context: ctx.kind,
      importanceBadge: ctx.badge,
      journalist: 'Play-Off Özel Yayını',
      question: `Bütün sezonun emeği 90 dakikaya sığıyor! ${ctx.oppName} karşısında 1. Lig kapısını aralayabilecek misiniz?`,
      options: [
        { id: 'po1', label: 'Bu lig bize dar geliyor! Çıkıp 1. Lig biletimizi söke söke alacağız!', headline: `"1. Lig bizim hakkımız!" — Müthiş motivasyon (+6 moral).`, moraleDelta: 6, talkEffect: 'aggressive' },
        { id: 'po2', label: 'Play-off maçları hata affetmez, sakin kalan ve planına sadık kalan yükselir.', headline: `"Sakin kalan yükselir." — Yüksek konsantrasyon (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' },
        { id: 'po3', label: 'Oyuncularım buraya kadar inanılmaz mücadele etti, onlara sonsuz güveniyorum.', headline: `"Bu kadro 1. Lig'i hak ediyor." — Kenetlenmiş ekip (+6 moral).`, moraleDelta: 6, talkEffect: 'supportive' },
      ],
    };
  }

  if (ctx.kind === 'final') {
    const q = pickBySeed(
      [
        {
          journalist: 'Final Özel Yayını',
          question: `Kupa finaline dakikalar kaldı! ${ctx.oppName} karşısında kupayı kaldırmak için en kritik detay ne olacak?`,
          options: [
            { id: 'f1', label: 'Kupayı şehrimize götürmeden sahadan çıkmayacağız!', headline: `"Kupa bizim olacak!" — Final öncesi büyük ateş (+6 moral).`, moraleDelta: 6, talkEffect: 'aggressive' as TeamTalk },
            { id: 'f2', label: 'Finaller detaylarla kazanılır, soğukkanlı kalan kazanır.', headline: `"Soğukkanlılık kupayı getirir." — Yüksek konsantrasyon (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            { id: 'f3', label: 'Buraya kadar muhteşem geldik, oyuncularım bu anın tadını çıkarsın.', headline: `"Baskı yok, keyif alın." — Takım rahatladı (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
          ],
        },
        {
          journalist: 'Spor Merkezi',
          question: `Penaltılara kalma ihtimali de olan büyük bir final... ${ctx.oppName} karşısında 90 dakikada işi bitirebilir misiniz?`,
          options: [
            { id: 'f4', label: 'Penaltılara bırakmayacağız, ilk düdükten itibaren baskı kuracağız!', headline: `"90 dakikada bitireceğiz!" — Hücum yemini (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' as TeamTalk },
            { id: 'f5', label: 'Her senaryoya çalıştık, sabırlı ve kontrollü oynayacağız.', headline: `"Her senaryoya hazırız." — Taktik disiplin (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            { id: 'f6', label: 'Kadro derinliğime ve karakterime sonuna kadar inanıyorum.', headline: `"Karakterimiz fark yaratacak." — Güçlü birlik (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
          ],
        },
      ],
      seed,
    );
    return { week: state.currentWeek, context: ctx.kind, importanceBadge: ctx.badge, ...q };
  }

  if (ctx.kind === 'derby') {
    const q = pickBySeed(
      [
        {
          journalist: 'Derbi Özel Muhabiri',
          question: `Ezeli rakibiniz ${ctx.oppName} ile nefes kesecek bir derbi! Tribünler tıklım tıklım, taraftara ne söz verirsiniz?`,
          options: [
            { id: 'd1', label: 'Bu şehirde söz sahibi biziz, sahada bunu göstereceğiz!', headline: `"Şehir bizim!" — Derbi öncesi ortam alevlendi (+6 moral).`, moraleDelta: 6, talkEffect: 'aggressive' as TeamTalk },
            { id: 'd2', label: 'Derbiler duygularla değil, akılla kazanılır. Kart görmeden oynayacağız.', headline: `"Akılla oynayan kazanır." — Sakin ve disiplinli (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            { id: 'd3', label: 'Oyuncularım bu formanın ağırlığını biliyor, taraftarımız gurur duyacak.', headline: `"Taraftar gurur duyacak." — Kenetlenmiş soyunma odası (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
          ],
        },
        {
          journalist: 'Tribün Hattı',
          question: `${ctx.oppName} teknik direktörü maç öncesi iddialı konuştu. Bu sözlere bir cevabınız var mı?`,
          options: [
            { id: 'd4', label: 'Cevabımızı mikrofonlarda değil, 90 dakika boyunca sahada vereceğiz!', headline: `"Cevabımız sahada!" — Takım hırslandı (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' as TeamTalk },
            { id: 'd5', label: 'Rakibin ne dediğiyle ilgilenmiyoruz, tek odağımız kendi oyunumuz.', headline: `"Sadece kendi oyunumuza odaklıyız." — Profesyonel duruş (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            { id: 'd6', label: 'Derbi atmosferi futbolun güzelliğidir, hak eden kazansın.', headline: `"Hak eden kazansın." — Stres azaldı (+3 moral).`, moraleDelta: 3, talkEffect: 'supportive' as TeamTalk },
          ],
        },
      ],
      seed,
    );
    return { week: state.currentWeek, context: ctx.kind, importanceBadge: ctx.badge, ...q };
  }

  if (ctx.kind === 'europe') {
    const q = pickBySeed(
      [
        {
          journalist: 'Avrupa Futbol Muhabiri',
          question: `Avrupa sahnesinde ${ctx.oppName} karşısındasınız. Ülke puanı ve kulüp prestiji açısından bu maça nasıl hazırlanıldı?`,
          options: [
            { id: 'e1', label: 'Avrupa\'da korkak futbolla ilerlenmez, cesurca hücum edeceğiz!', headline: `"Avrupa'da cesur futbol!" — Yüksek özgüven (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' as TeamTalk },
            { id: 'e2', label: 'Avrupa temposu farklıdır, savunma bloklarımızı kusursuz tutacağız.', headline: `"Avrupa disiplini şart." — Taktik odak (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            { id: 'e3', label: 'Oyuncularımın kendilerini Avrupa\'ya kanıtlaması için harika bir sahne.', headline: `"Avrupa sahnesi bizim!" — Gençler motive (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
          ],
        },
      ],
      seed,
    );
    return { week: state.currentWeek, context: ctx.kind, importanceBadge: ctx.badge, ...q };
  }

  if (ctx.kind === 'titleRace') {
    return {
      week: state.currentWeek,
      context: ctx.kind,
      importanceBadge: ctx.badge,
      journalist: 'Zirve Analiz',
      question: `Şampiyonluk yarışındaki doğrudan rakibiniz ${ctx.oppName} ile 6 puanlık bir maça çıkıyorsunuz. Beraberlik iyi bir sonuç mu?`,
      options: [
        { id: 't1', label: 'Beraberlik için sahaya çıkmayız, şampiyonluk isteyen bu maçı kazanır!', headline: `"Şampiyon gibi oynayacağız!" — Liderlik mesajı (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' },
        { id: 't2', label: 'Uzun bir maraton, kaybetmemek de değerli; dengeli oynayacağız.', headline: `"Maraton uzun, sabırlı olacağız." — Soğukkanlı yaklaşım (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' },
        { id: 't3', label: 'Oyuncularım baskı altında en iyi oyununu oynuyor, onlara güvenim tam.', headline: `"Baskı bizi büyütür." — Özgüvenli kadro (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' },
      ],
    };
  }

  if (ctx.kind === 'relegation') {
    return {
      week: state.currentWeek,
      context: ctx.kind,
      importanceBadge: ctx.badge,
      journalist: 'Lig Gündemi',
      question: `Alt sıralardan kurtulmak için ${ctx.oppName} maçı hayati önem taşıyor. Takımdaki stresle nasıl başa çıkıyorsunuz?`,
      options: [
        { id: 'r1', label: 'Her topa ölümüne basacağız, savaşmadan kimseye puan yok!', headline: `"Savaşma zamanı!" — Yüksek mücadele hırsı (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' },
        { id: 'r2', label: 'Puan durumuna bakmıyoruz, sadece önümüzdeki 90 dakikaya odaklıyız.', headline: `"Sadece 90 dakikaya odaklıyız." — Panik önlendi (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' },
        { id: 'r3', label: 'Bu kulüp ve bu oyuncular buradan çıkacak kaliteye fazlasıyla sahip.', headline: `"Bu kadro ligde kalacak!" — Soyunma odası rahatladı (+6 moral).`, moraleDelta: 6, talkEffect: 'supportive' },
      ],
    };
  }

  if (ctx.kind === 'underdog') {
    return {
      week: state.currentWeek,
      context: ctx.kind,
      importanceBadge: ctx.badge,
      journalist: 'Maç Önü Stüdyosu',
      question: `Kâğıt üzerinde ${ctx.oppName} net favori gösteriliyor. Sürpriz bir sonuç çıkarabilecek misiniz?`,
      options: [
        { id: 'u1', label: 'Futbol kâğıt üzerinde oynanmaz! Onlara hayatlarının en zor maçını yaşatacağız.', headline: `"Kâğıt üzerinde maç kazanılmaz!" — Meydan okuma (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' },
        { id: 'u2', label: 'Kompakt kalıp geçiş anlarını değerlendirirsek şansımız yüksek.', headline: `"Planımız hazır, fırsat kollayacağız." — Taktiksel inanç (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' },
        { id: 'u3', label: 'Kaybedecek hiçbir şeyimiz yok, oyuncularım korkusuzca oynasın.', headline: `"Kaybedecek bir şeyimiz yok!" — Baskısız özgür oyun (+6 moral).`, moraleDelta: 6, talkEffect: 'supportive' },
      ],
    };
  }

  if (ctx.kind === 'cup') {
    return {
      week: state.currentWeek,
      context: ctx.kind,
      importanceBadge: ctx.badge,
      journalist: 'Kupa Muhabiri',
      question: `Tek maç eleme usulü kupa mücadelesinde telafi yok. ${ctx.oppName} karşısında rotasyon düşünüyor musunuz?`,
      options: [
        { id: 'c1', label: 'Kupayı ciddiye alıyoruz, en güçlü oyunumuzla turu geçeceğiz!', headline: `"Kupa bizim hedefimiz!" — Ciddi hazırlık (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' },
        { id: 'c2', label: 'Hata yapmayan turu geçer, kontrollü ve risksiz oynayacağız.', headline: `"Hatasız oyun turu getirir." — Disiplin (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' },
        { id: 'c3', label: 'Kadromuzdaki herkese şans vermek için harika bir fırsat.', headline: `"Tüm kadroma güveniyorum." — Yedekler motive (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' },
      ],
    };
  }

  // Form serisi, kadro durumu (sakatlık, ceza, yorgunluk, yönetim baskısı, uyum, H2H) ve genel lig soruları!
  const situationalPool: Omit<PressQuestion, 'week' | 'context' | 'importanceBadge'>[] = [
    ...(injuredStar
      ? [
          {
            journalist: 'Sağlık & Kadro Muhabiri',
            question: `${injuredStar.name} (${injuredStar.injuryType ?? 'sakatlık'} · ${injuredStar.injured} hf) bugün sahada olamayacak${injuredList.length > 1 ? ` ve toplam ${injuredList.length} sakatınız var` : ''}. Bu eksikliği nasıl telafi edeceksiniz?`,
            options: [
              { id: 'g_i1', label: 'Eksikler bahane olamaz, sahadaki 11 formanın hakkını verecek!', headline: `"Sakatlık bahane değil!" — Hırslı mesaj (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
              { id: 'g_i2', label: 'Kadro derinliğimiz var, yerine oynayacak arkadaşımız bu fırsatı değerlendirecektir.', headline: `"Yedeklerimize güvenim tam." — Kadro rahatladı (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
              { id: 'g_i3', label: 'Oyun planımızda küçük taktiksel ayarlamalarla açığı kapatacağız.', headline: `"Taktiksel çözümümüz hazır." — Sakin yaklaşım (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            ],
          },
        ]
      : []),
    ...(suspendedStar
      ? [
          {
            journalist: 'Disiplin Hattı',
            question: `Kart cezalısı ${suspendedStar.name} bu maçta yok. Takım içi kart disiplini konusunda oyuncularınızı uyardınız mı?`,
            options: [
              { id: 'g_s1', label: 'Mücadeleci bir takımız, sert oynamaktan korkmuyoruz ama daha akıllı olacağız.', headline: `"Mücadeleden vazgeçmeyiz." — Özgüven korundu (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
              { id: 'g_s2', label: 'Gereksiz kartları önlemek için bu hafta özellikle sakinlik üzerine çalıştık.', headline: `"Daha disiplinli olacağız." — Kart riski azaldı (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
              { id: 'g_s3', label: `${suspendedStar.name}'in yokluğunda forma giyecek oyuncuya güvenim tam.`, headline: `"Herkes göreve hazır." — Yedekler motive (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
            ],
          },
        ]
      : []),
    ...(avgStam < 75
      ? [
          {
            journalist: 'Fikstür Analisti',
            question: `Yoğun maç takvimi nedeniyle ilk 11'inizin kondisyonu %${Math.round(avgStam)} civarında. Yorgunluk bu maçta sizi zorlar mı?`,
            options: [
              { id: 'g_f1', label: 'Topu koşturup tempoyu kontrol edersek yorgunluk sorun olmaz.', headline: `"Enerjimizi akıllı kullanacağız." — Kontrollü plan (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
              { id: 'g_f2', label: 'Bu seviyede yorgunluk mazeret değil, son düdüğe kadar savaşacağız!', headline: `"Yorgunluk mazeret değil!" — Yüksek direnç (+3 moral).`, moraleDelta: 3, talkEffect: 'aggressive' as TeamTalk },
              { id: 'g_f3', label: 'Geniş kadromuz ve 5 değişiklik hakkımızla tempoyu diri tutacağız.', headline: `"Kulübemiz fark yaratacak." — Tüm kadro hazır (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
            ],
          },
        ]
      : []),
    ...((state.cohesion ?? 80) < 68
      ? [
          {
            journalist: 'Transfer Masası',
            question: `Yeni transferlerle birlikte takım uyumu (%${state.cohesion ?? 65}) henüz oturma aşamasında. Sahada iletişim sorunu yaşar mısınız?`,
            options: [
              { id: 'g_c1', label: 'Kaliteli oyuncular çabuk anlaşır, bugün sahada bunu göstereceğiz.', headline: `"Kalite uyumu hızlandırır." — Yeni transferler rahat (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
              { id: 'g_c2', label: 'Basit ve disiplinli oynayarak uyum sürecini en az hatayla atlatacağız.', headline: `"Basit oyunla kazanacağız." — Sakin başlangıç (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
              { id: 'g_c3', label: 'Mücadele ve iştah her türlü uyum eksiğini kapatır!', headline: `"İştahımız her şeye yeter!" — Yüksek hırs (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
            ],
          },
        ]
      : []),
    ...((state.boardTrust ?? 72) < 48
      ? [
          {
            journalist: 'Kulüp Kulisi',
            question: `Yönetim güveni %${state.boardTrust} seviyesine indi ve koltuğunuzun sallandığı konuşuluyor. Bu baskıyla maça nasıl çıkıyorsunuz?`,
            options: [
              { id: 'g_b1', label: 'Ben işime bakıyorum, bugün alacağımız galibiyet tüm tartışmaları bitirir!', headline: `"Cevabımız 3 puan olacak!" — Meydan okuma (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
              { id: 'g_b2', label: 'Baskı benim omuzlarımda; oyuncularım sadece futbola odaklansın.', headline: `"Baskıyı üstleniyorum." — Oyuncular rahatladı (+6 moral).`, moraleDelta: 6, talkEffect: 'supportive' as TeamTalk },
              { id: 'g_b3', label: 'Panik yok, planımıza sadık kalarak çıkışa geçeceğiz.', headline: `"Soğukkanlı çıkış." — Dengeli duruş (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            ],
          },
        ]
      : []),
    ...(h2hRec && h2hRec.l >= 2 && h2hRec.w === 0
      ? [
          {
            journalist: 'İstatistik Servisi',
            question: `${ctx.oppName} karşısında oynadığınız son maçlarda henüz galibiyetiniz yok (${h2hRec.w}G ${h2hRec.d}B ${h2hRec.l}M). Bu şanssızlığı bugün kırabilir misiniz?`,
            options: [
              { id: 'g_h1', label: 'Geçmiş istatistikler bugünü belirlemez, o seriyi bugün bitiriyoruz!', headline: `"Şanssızlık bugün bitiyor!" — İntikam ateşi (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' as TeamTalk },
              { id: 'g_h2', label: 'Önceki maçlardan ders çıkardık, bu kez çok daha hazırlıklıyız.', headline: `"Dersimizi aldık." — Taktiksel olgunluk (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
              { id: 'g_h3', label: 'Oyuncularıma güveniyorum, bu kez gülen taraf biz olacağız.', headline: `"Bu kez biz kazanacağız." — Özgüven (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
            ],
          },
        ]
      : []),
  ];

  // Durumsal (FM tarzı) acil bir gündem varsa %65 ihtimalle öncelikli sorulur!
  if (situationalPool.length > 0 && Math.abs(seed) % 3 !== 0) {
    const pickedSit = pickBySeed(situationalPool, seed);
    return { week: state.currentWeek, context: ctx.kind, importanceBadge: ctx.badge, ...pickedSit };
  }

  const generalPool: Omit<PressQuestion, 'week' | 'context' | 'importanceBadge'>[] = [
    ...(losses >= 2
      ? [
          {
            journalist: 'Maç Saati Muhabiri',
            question: 'Son haftalardaki puan kayıpları sonrası eleştiriler artıyor. Üzerinizde baskı hissediyor musunuz?',
            options: [
              { id: 'g_l1', label: 'Sorumluluk tamamen bende, oyuncularıma sonuna kadar güveniyorum.', headline: `"Oyuncularımın arkasındayım." — Soyunma odası rahatladı (+6 moral).`, moraleDelta: 6, talkEffect: 'supportive' as TeamTalk },
              { id: 'g_l2', label: 'Artık bahane yok, bugün sahada sert bir reaksiyon bekliyorum!', headline: `"Reaksiyon zamanı!" — Hırslı ama gergin (+2 moral).`, moraleDelta: 2, talkEffect: 'aggressive' as TeamTalk },
              { id: 'g_l3', label: 'İstatistikler doğru yolda olduğumuzu gösteriyor, sabırlı kalacağız.', headline: `"Doğru yoldayız." — Sakinlik korundu (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
            ],
          },
        ]
      : []),
    ...(wins >= 2
      ? [
          {
            journalist: 'Lig Analiz Muhabiri',
            question: `Harika bir galibiyet serisi yakaladınız! ${topScorer?.name ?? 'Takım'} ve yükselen form grafiği hakkında ne dersiniz?`,
            options: [
              { id: 'g_w1', label: `${topScorer?.name ?? 'Kadromuz'} müthiş çalışıyor, bu seri daha yeni başladı!`, headline: `"Seri devam edecek!" — Özgüven tavan (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
              { id: 'g_w2', label: 'Ayaklarımız yere basmalı, en tehlikeli düşman rehavettir.', headline: `"Rehavete yer yok." — Odaklı hazırlık (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
              { id: 'g_w3', label: 'Kim gelirse gelsin kazanmak için sahaya çıkıyoruz!', headline: `"Durdurulamaz bir ritim!" — Yüksek tempo (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
            ],
          },
        ]
      : []),
    {
      journalist: 'Taktik Masası',
      question: `Son dönemde "${tacticName}" felsefeniz çok konuşuluyor. ${ctx.oppName} karşısında da bu plandan şaşmayacak mısınız?`,
      options: [
        { id: 'g_t1', label: 'Kendi kimliğimizi rakibe kabul ettireceğiz, geri adım yok!', headline: `"${tacticName} kimliğimizden vazgeçmeyiz!" — Takım kenetlendi (+5 moral).`, moraleDelta: 5, talkEffect: 'aggressive' as TeamTalk },
        { id: 'g_t2', label: 'Rakibin zayıf noktalarına göre küçük taktiksel dokunuşlarımız olacak.', headline: `"Taktiksel sürprizlerimiz var." — Akılcı yaklaşım (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
        { id: 'g_t3', label: 'Önemli olan sistem değil, oyuncularımın sahadaki özgüveni ve yaratıcılığı.', headline: `"Yaratıcılığa güveniyorum." — Oyuncular özgür (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
      ],
    },
    ...(youngStar
      ? [
          {
            journalist: 'Genç Yetenek Raporu',
            question: `Genç oyuncunuz ${youngStar.name} (${youngStar.age} yaş) dikkatleri üzerine çekiyor. Bu maçta ona özel bir rol verecek misiniz?`,
            options: [
              { id: 'g_y1', label: `${youngStar.name} hazır, sahaya çıkıp fark yaratmasını bekliyorum!`, headline: `"Genç yıldız sahneye çıkıyor!" — Gençlerde büyük moral (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
              { id: 'g_y2', label: 'Gençleri adım adım, baskı altına sokmadan geliştiriyoruz.', headline: `"Sabırlı gelişim." — Dengeli yaklaşım (+3 moral).`, moraleDelta: 3, talkEffect: 'calm' as TeamTalk },
              { id: 'g_y3', label: 'Yaş değil performans konuşur; formayı hak eden oynar!', headline: `"Formayı hak eden oynar!" — Kadro rekabeti arttı (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
            ],
          },
        ]
      : []),
    {
      journalist: 'Futbol Ekspres',
      question: ctx.isHome
        ? `Kendi taraftarınız önünde ${ctx.oppName} ile oynuyorsunuz. İç saha avantajını nasıl kullanacaksınız?`
        : `Zorlu ${ctx.oppName} deplasmanında nasıl bir oyun planı izlemeyi düşünüyorsunuz?`,
      options: [
        { id: 'g_v1', label: 'İlk 15 dakikada yüksek tempoyla rakibi boğacağız!', headline: `"Erken golle işi bitireceğiz!" — Hücum ateşi (+4 moral).`, moraleDelta: 4, talkEffect: 'aggressive' as TeamTalk },
        { id: 'g_v2', label: 'Sabırlı pas oyunu ve sıkı savunmayla maçı kontrol edeceğiz.', headline: `"Kontrol bizde olacak." — Sakin oyun (+4 moral).`, moraleDelta: 4, talkEffect: 'calm' as TeamTalk },
        { id: 'g_v3', label: 'Birlikte hareket ettiğimiz sürece her stadyumda kazanabiliriz.', headline: `"Takım ruhu her şeydir." — Yüksek birlik (+5 moral).`, moraleDelta: 5, talkEffect: 'supportive' as TeamTalk },
      ],
    },
  ];

  const chosen = pickBySeed(generalPool, seed);
  return { week: state.currentWeek, context: ctx.kind, importanceBadge: ctx.badge, ...chosen };
}

/** Maçın önemine ve takımın anlık durumuna (sakatlık, yorgunluk, seri) özel soyunma odası konuşmaları üretir. */
export function getMatchTalkOptions(state: GameState, nextMatch?: Match): MatchTalkChoice[] {
  const ctx = detectMatchContext(state, nextMatch);
  const myPlayers = state.players.filter((p) => p.teamId === state.userTeamId);
  const injuredStar = myPlayers.filter((p) => p.injured > 0).sort((a, b) => b.rating - a.rating)[0];
  const xiPlayers = state.lineup.map((id) => myPlayers.find((p) => p.id === id)).filter(Boolean);
  const avgStam =
    xiPlayers.length > 0 ? xiPlayers.reduce((s, p) => s + (p!.stamina ?? 100), 0) / xiPlayers.length : 90;

  if (ctx.kind === 'friendly') {
    return [
      { id: 'tfr1', tone: 'supportive', title: '✨ Özgürce Oynayın', speech: 'Hazırlık maçındayız, sonuçtan çok pas bağlantılarımıza ve uyuma odaklanın.', effectHint: 'Sıfır baskı · Takım uyumu +' },
      { id: 'tfr2', tone: 'calm', title: '🧠 Yeni Planı Deneyin', speech: 'Antrenmanda çalıştığımız taktiği sahada görmek istiyorum. Sakatlıksız bitirin.', effectHint: 'Taktik disiplin · Düşük sakatlık riski' },
      { id: 'tfr3', tone: 'aggressive', title: '🔥 Formayı Kapma Zamanı', speech: 'İlk 11 garantisi kimsenin değil! Bugün iyi oynayan sezona 11\'de başlar!', effectHint: 'Yüksek tempo · Rekabet artışı' },
      { id: 'tfr4', tone: 'supportive', title: '🤝 Yeni Arkadaşlara Destek', speech: 'Takıma yeni katılan arkadaşlarınıza sahada yardımcı olun, birlikte ritim bulalım.', effectHint: 'Yüksek moral · Hızlı uyum' },
    ];
  }

  if (ctx.kind === 'playoff') {
    return [
      { id: 'tpo1', tone: 'aggressive', title: '🔥 1. Lig Kapısını Kırın!', speech: `Bütün sezon bu an için ter döktünüz! ${ctx.oppName} karşısında 1. Lig biletini kapın!`, effectHint: 'Maksimum hırs · Yüksek hücum' },
      { id: 'tpo2', tone: 'calm', title: '🧊 Panik Yok, Akılla Oynayın', speech: 'Play-off maçında sakin kalan kazanır. Basit hata yapmayın, fırsatları değerlendirin.', effectHint: 'Düşük hata · Sağlam savunma' },
      { id: 'tpo3', tone: 'supportive', title: '❤️ Her Şeyi Hak Ettiniz', speech: 'Bu kulübü buraya siz taşıdınız. Çıkın, kendinize inanın ve tarih yazın!', effectHint: 'Stresi alır · Yüksek moral' },
      { id: 'tpo4', tone: 'aggressive', title: '⚡ İlk Yarıdan İşi Bitirin', speech: 'Rakibe nefes aldırmayın! Erken golle morallerini yerle bir edin!', effectHint: 'Yüksek pres · Erken baskı' },
    ];
  }

  // Durumsal FM bonusu (sakat arkadaş / yorgun kadro varsa standart 4. seçeneğin yerine özel konuşma gelir!)
  const dynamicExtra: MatchTalkChoice | null = injuredStar
    ? {
        id: 'tdyn_inj',
        tone: 'supportive',
        title: `🩹 ${injuredStar.name} İçin Kazanın!`,
        speech: `${injuredStar.name} (${injuredStar.injuryType ?? 'sakat'}) bugün bizimle değil ama kalbi burada. Onun için de koşun!`,
        effectHint: 'Sakatlıkta kenetlenme · Yüksek moral',
      }
    : avgStam < 75
      ? {
          id: 'tdyn_stam',
          tone: 'calm',
          title: '🔋 Enerjiyi Akıllı Kullanın',
          speech: 'Yoğun fikstürden çıkıyoruz. Gereksiz koşular yerine topu hızlı çevirin, akıllıca kazanın.',
          effectHint: 'Yorgun kadroda ideal · Kontrollü tempo',
        }
      : null;

  if (ctx.kind === 'final') {
    return [
      { id: 'tf1', tone: 'aggressive', title: '🔥 Tarih Yazma Gecesi', speech: 'Bugün sadece bir maç değil, tarih yazıyoruz! O kupayı almadan bu sahadan çıkmak yok!', effectHint: 'Çok yüksek hücum hırsı · Gerginlik riski' },
      { id: 'tf2', tone: 'calm', title: '🧠 Soğukkanlı Şampiyonlar', speech: 'Finallerde heyecan yapan kaybeder. Planımıza sadık kalın, her topun değerini bilin.', effectHint: 'Savunma güvenliği · Düşük kart riski' },
      { id: 'tf3', tone: 'supportive', title: '❤️ Anın Tadını Çıkarın', speech: 'Buraya tırnaklarınızla kazıyarak geldiniz. Kendinize inanın, taraftarı gururlandırın!', effectHint: 'Baskıyı azaltır · Yüksek moral' },
      { id: 'tf4', tone: 'aggressive', title: '⚡ İlk Düdükten Baskı', speech: `${ctx.oppName} neye uğradığını şaşırsın! İlk 20 dakikada fişi çekin!`, effectHint: 'Erken tempo · Yüksek yorgunluk' },
    ];
  }

  if (ctx.kind === 'derby') {
    return [
      { id: 'td1', tone: 'aggressive', title: '🔥 Bu Şehir Bizim!', speech: `${ctx.oppName} karşısında tek bir ikili mücadele bile kaybetmeyeceksiniz! Taraftar için savaşın!`, effectHint: 'Derbide çok etkili · Kart riski artar' },
      { id: 'td2', tone: 'calm', title: '🧊 Provokasyona Gelmeyin', speech: 'Sert oynayacaklar, sinirlerinizi bozmaya çalışacaklar. Sakin kalın, 11 kişi bitirin ve kazanın!', effectHint: 'Kart riskini düşürür · Kontrollü oyun' },
      { id: 'td3', tone: 'supportive', title: '🤝 Kalitenizi Gösterin', speech: 'Biz onlardan daha iyi bir takımız. Kendi futbolunuzu oynarsanız kazanan biz oluruz.', effectHint: 'Özgüven artışı · Dengeli etki' },
      { id: 'td4', tone: 'aggressive', title: '⚔️ Hesaplaşma Vakti', speech: 'Tribünler sizden zafer bekliyor. Sahaya çıkın ve kim olduğumuzu herkese hatırlatın!', effectHint: 'Hücum gücü + · Bazı gençler gerilebilir' },
    ];
  }

  if (ctx.kind === 'europe') {
    return [
      { id: 'te1', tone: 'supportive', title: '🌍 Avrupa Sizi İzliyor', speech: 'Bütün Avrupa bu maçı izliyor. Korkmadan, cesurca kendi kalitenizi gösterin!', effectHint: 'Yüksek motivasyon · Özgüven' },
      { id: 'te2', tone: 'calm', title: '📐 Taktiksel Kusursuzluk', speech: 'Avrupa\'da basit hatalar affedilmez. Bloklar arası mesafeyi koruyun, akıllı oynayın.', effectHint: 'Savunma sağlamlığı · Az hata' },
      { id: 'te3', tone: 'aggressive', title: '🔥 Gözünü Korkutun!', speech: `${ctx.oppName} büyük isim olabilir ama sahada 11\'e 11\'iz! Geri çekilmek yok!`, effectHint: 'Yüksek pres & hücum ateşi' },
      { id: 'te4', tone: 'supportive', title: '💪 Birlikte İnanıyoruz', speech: 'Bu turu geçecek güç bu odada var. Birbiriniz için koşun, tarih yazalım!', effectHint: 'Takım uyumu ve direnç' },
    ];
  }

  if (ctx.kind === 'relegation') {
    return [
      { id: 'tr1', tone: 'supportive', title: '🛡️ Baskıyı Unutun', speech: 'Puan tablosunu kafanızdan silin. Sadece futbolunuza odaklanın, ben arkanızdayım.', effectHint: 'Düşük moralde en güvenli seçim' },
      { id: 'tr2', tone: 'aggressive', title: '🚨 Mücadele Etmeyen Oynayamaz!', speech: 'Artık kredi bitti! Her topa canını dişine takıp basacaksınız, bu maçı alacağız!', effectHint: 'Sert tepki · Gerginlik riski yüksek' },
      { id: 'tr3', tone: 'calm', title: '🔒 Önce Gol Yemeyin', speech: 'Panik yaparsak hata yaparız. Önce savunmayı kilitleyin, gol mutlaka gelecek.', effectHint: 'Savunma odaklı · Sakinlik' },
      { id: 'tr4', tone: 'supportive', title: '❤️ Taraftar İçin Ayağa Kalkın', speech: 'Zor günler geçirdik ama bugün çıkış maçımız olacak. Kendinize güvenin!', effectHint: 'Moral toparlar · Dengeli oyun' },
    ];
  }

  if (ctx.kind === 'underdog') {
    return [
      { id: 'tu1', tone: 'supportive', title: '⚡ Kaybedecek Hiçbir Şey Yok', speech: `Herkes ${ctx.oppName} kazanır diyor. Üzerinizde sıfır baskı var, çıkın ve sürprizi yapın!`, effectHint: 'Dev maçlarda çok etkili · Sıfır stres' },
      { id: 'tu2', tone: 'calm', title: '🧱 Sabırla Fırsat Bekleyin', speech: 'Top onlarda kalabilir, sakın dağılmayın. Yakaladığımız 2-3 fırsatı affetmeyeceğiz.', effectHint: 'Kontra & savunma disiplini' },
      { id: 'tu3', tone: 'aggressive', title: '🔥 Korkmadan Üstlerine Gidin!', speech: 'Büyük isimlere saygı duyup çekilirsek kaybederiz. Göğüs göğüse çarpışın!', effectHint: 'Yüksek risk · Sürpriz hücum gücü' },
      { id: 'tu4', tone: 'supportive', title: '🌟 Kendinizi Kanıtlayın', speech: 'Büyük maçlar büyük oyuncular doğurur. Bugün adınızı herkese ezberletin!', effectHint: 'Genç ve hırslı oyuncularda çok etkili' },
    ];
  }

  if (ctx.kind === 'favorite') {
    return [
      { id: 'tv1', tone: 'aggressive', title: '⚡ Rehavet Yok, Erken Bitirin!', speech: `Kâğıt üstünde favoriyiz ama ciddiyetsizliği affetmem! ${ctx.oppName} karşısında 3 puanı net alın!`, effectHint: 'Rehaveti önler · Yüksek hücum' },
      { id: 'tv2', tone: 'calm', title: '🎯 Sabırlı Olun, Kilidi Açın', speech: 'Kapanacaklar, acele etmeyin. Topu hızlı çevirin, boşluklar mutlaka açılacak.', effectHint: 'Kontrollü oyun · Az top kaybı' },
      { id: 'tv3', tone: 'supportive', title: '✨ Güzel Futbol İzletin', speech: 'Kalitemiz ortada. Keyif alarak, birbirinize pas atarak rahat bir galibiyet alın.', effectHint: 'Rahat atmosfer · Yüksek moral' },
      { id: 'tv4', tone: 'aggressive', title: '🔥 Farklı Galibiyet İstiyorum', speech: 'Bugün averaj ve özgüven günü! Taraftara unutulmaz bir skor hediye edin!', effectHint: 'Çok ofansif · Savunmada boşluk riski' },
    ];
  }

  // Standart / Zirve / Kupa maçları
  return [
    { id: 'ts1', tone: 'aggressive', title: '🔥 Kazanmaktan Başka Yol Yok', speech: `${ctx.oppName} karşısında 3 puanı söke söke alacağız! Tempoyu yüksek tutun!`, effectHint: 'Hücum gücü + · Kart & gerginlik riski' },
    { id: 'ts2', tone: 'calm', title: '🧠 Planımıza Sadık Kalın', speech: 'Antrenmanda çalıştığımız her şeyi sahaya yansıtın. Disiplinli kalırsak kazanırız.', effectHint: 'Savunma dengesi · Düşük kart riski' },
    { id: 'ts3', tone: 'supportive', title: '🤝 Size Sonuna Kadar Güveniyorum', speech: 'Harika bir grubuz. Sahada birbirinize destek olun, sonucunu alacağız.', effectHint: 'Yüksek moral · Sıfır gerginlik' },
    dynamicExtra ?? { id: 'ts4', tone: 'calm', title: '🎯 İlk Golü Biz Bulalım', speech: 'Maça konsantre başlayın, basit hata yapmayın. Kontrolü elimize alınca maç bizim.', effectHint: 'Dengeli odak · Sağlam başlangıç' },
  ];
}

/**
 * Soyunma odası konuşmasının maç bağlamına göre oyuncu tepkilerini hesaplar.
 */
export function evaluateTeamTalk(state: GameState, talk: TeamTalk, nextMatch?: Match): TalkReaction {
  const me = state.teams.find((t) => t.id === state.userTeamId)!;
  const ctx = detectMatchContext(state, nextMatch);
  const squad = state.players.filter((p) => p.teamId === me.id && p.injured === 0);
  const avgMorale = squad.reduce((s, p) => s + (p.morale ?? 75), 0) / Math.max(1, squad.length);

  let motivated = 0;
  let nervous = 0;
  let neutral = 0;

  for (const p of squad.slice(0, 11)) {
    const r = Math.random();
    if (talk === 'aggressive') {
      const ctxBonus = ctx.kind === 'derby' || ctx.kind === 'final' || ctx.kind === 'favorite' ? 0.14 : ctx.kind === 'underdog' || ctx.kind === 'relegation' ? -0.14 : 0;
      const goodChance = (avgMorale < 55 ? 0.36 : 0.6) + ctxBonus;
      if (r < goodChance) motivated++;
      else if (r < goodChance + 0.25) nervous++;
      else neutral++;
    } else if (talk === 'calm') {
      const ctxBonus = ctx.kind === 'europe' || ctx.kind === 'final' || ctx.kind === 'underdog' || !ctx.isHome ? 0.12 : 0;
      const goodChance = 0.62 + ctxBonus;
      if (r < goodChance) motivated++;
      else if (r < goodChance + 0.08) nervous++;
      else neutral++;
    } else {
      const ctxBonus = ctx.kind === 'underdog' || ctx.kind === 'relegation' || avgMorale < 65 ? 0.16 : 0;
      const goodChance = 0.66 + ctxBonus;
      if (r < goodChance) motivated++;
      else if (r < goodChance + 0.06) nervous++;
      else neutral++;
    }
  }

  const speaker = squad[Math.floor(Math.random() * Math.min(5, squad.length))];
  const speakerName = speaker?.name ?? 'Kaptan';

  const quote =
    motivated >= 8
      ? `${speakerName}: "Hocam herkes ateşlendi, sahayı onlara dar edeceğiz!"`
      : motivated >= 6
        ? `${speakerName}: "Arkandayız hocam, planı harfiyen uygulayacağız."`
        : nervous >= 4
          ? `${speakerName}: "Üzerimizde biraz baskı var ama elimizden geleni yapacağız."`
          : `${speakerName}: "Mesajı aldık, 90 dakika odaklanacağız."`;

  const summary = `✅ ${motivated} motive · 😐 ${neutral} sakin${nervous > 0 ? ` · 😟 ${nervous} gergin` : ''}`;
  return { talk, motivated, nervous, neutral, quote, summary };
}

export interface HalftimeTalkChoice {
  id: string;
  tone: TeamTalk;
  label: string;
  reaction: string;
}

/** Devre arası skoruna özel 3 soyunma odası konuşması */
export function getHalftimeTalkOptions(myGoals: number, oppGoals: number): HalftimeTalkChoice[] {
  if (myGoals < oppGoals) {
    return [
      { id: 'ht_l1', tone: 'aggressive', label: '🔥 Bu oyunu kabul etmiyorum, geri döneceğiz!', reaction: 'Takım ateşlendi! 2. yarıda yüksek hücum baskısı.' },
      { id: 'ht_l2', tone: 'supportive', label: '💪 Panik yok, 45 dakika daha var, size inanıyorum!', reaction: 'Oyuncular rahatladı ve özgüven kazandı.' },
      { id: 'ht_l3', tone: 'calm', label: '🧠 Sakin olun, boşlukları bulup oyunu çevirelim.', reaction: 'Takım taktik disipline odaklandı.' },
    ];
  }
  if (myGoals > oppGoals) {
    return [
      { id: 'ht_w1', tone: 'calm', label: '🧊 Rehavete kapılmayın, skoru akıllıca koruyun!', reaction: 'Savunma konsantrasyonu arttı.' },
      { id: 'ht_w2', tone: 'aggressive', label: '⚡ Durmak yok, farkı açıp işi bitirin!', reaction: 'Hücum hattı 2. yarıya iştahlı çıkıyor!' },
      { id: 'ht_w3', tone: 'supportive', label: '👏 Harika ilk yarı! Aynen böyle devam edin!', reaction: 'Soyunma odasında moraller tavan!' },
    ];
  }
  return [
    { id: 'ht_d1', tone: 'aggressive', label: '🔥 İkinci yarıda fişi çekin, bu maç bizim!', reaction: 'Takım 2. yarıda daha ofansif oynayacak!' },
    { id: 'ht_d2', tone: 'calm', label: '🧠 Sabırlı olun, ilk hata yapan kaybeder.', reaction: 'Kontrollü ve risksiz 2. yarı planı.' },
    { id: 'ht_d3', tone: 'supportive', label: '🤝 Bir gol bulursak maç kopar, güveniyorum!', reaction: 'Oyuncular motive şekilde sahaya dönüyor.' },
  ];
}

/** Maç sonu raporunun üstünde çıkacak dinamik Taktika Gazete Manşeti */
export function buildPostMatchHeadline(state: GameState, match: Match): { paper: string; headline: string } {
  const home = state.teams.find((t) => t.id === match.homeId);
  const away = state.teams.find((t) => t.id === match.awayId);
  if (!home || !away) return { paper: 'TAKTİKA SPOR', headline: 'Kritik mücadele sona erdi!' };

  const rival = isRival(home, away);
  const diff = Math.abs(match.homeGoals - match.awayGoals);
  const winner =
    match.homeGoals > match.awayGoals
      ? home
      : match.awayGoals > match.homeGoals
        ? away
        : match.penaltyWinnerId
          ? state.teams.find((t) => t.id === match.penaltyWinnerId) ?? home
          : null;
  const loser = winner ? (winner.id === home.id ? away : home) : null;
  const lateGoal = match.events.find((e) => e.type === 'goal' && e.minute >= 85);
  const motm = match.manOfTheMatch;

  if (match.cupId === 'superCup' && winner) {
    return { paper: 'TAKTİKA ÖZEL', headline: `SÜPER KUPA ${winner.name.toUpperCase()}'IN! (${match.homeGoals}-${match.awayGoals}${match.penaltyScore ? ` P:${match.penaltyScore}` : ''})` };
  }
  if (match.penaltyScore && winner) {
    return { paper: 'TAKTİKA MANŞET', headline: `NEFES KESEN PENALTILARDA ZAFER ${winner.name.toUpperCase()}'IN! (${match.penaltyScore})` };
  }
  if (rival && winner) {
    return { paper: 'DERBİ ÖZEL', headline: `DERBİDE GÜLEN ${winner.name.toUpperCase()}! ${motm ? `${motm.playerName} geceye damga vurdu!` : 'Şehirde büyük coşku!'}` };
  }
  if (rival && !winner) {
    return { paper: 'DERBİ ÖZEL', headline: `DERBİDE KAZANAN ÇIKMADI: ${home.short} ${match.homeGoals}-${match.awayGoals} ${away.short}` };
  }
  if (winner && loser && winner.baseStrength + 6 <= loser.baseStrength) {
    return { paper: 'TAKTİKA MANŞET', headline: `DEV SÜRPRİZ! ${winner.name.toUpperCase()}, ${loser.name}'İ DEVİRDİ!` };
  }
  if (diff >= 3 && winner) {
    return { paper: 'TAKTİKA SPOR', headline: `${winner.name.toUpperCase()}'DAN GOL ŞOVU! (${match.homeGoals}-${match.awayGoals})` };
  }
  if (lateGoal && winner) {
    return { paper: 'TAKTİKA MANŞET', headline: `SON DAKİKA DRAMI! ${lateGoal.playerName} ${lateGoal.minute}'te ${winner.short}'e zaferi getirdi!` };
  }
  if (winner && motm) {
    return { paper: 'TAKTİKA SPOR', headline: `${winner.name} kazandı — Gecenin yıldızı ${motm.playerName} (${motm.rating.toFixed(1)})!` };
  }
  return { paper: 'TAKTİKA SPOR', headline: `PUANLAR PAYLAŞILDI: ${home.name} ${match.homeGoals}-${match.awayGoals} ${away.name}` };
}
