import { formatMoney, playerValue, renewalWageDemand, SQUAD_MAX, SQUAD_MIN } from './finance';
import { GameState, IncomingOffer, Player, Team } from './types';

export interface NegotiationLog {
  from: 'club' | 'user';
  text: string;
}

export interface NegotiationSession {
  player: Player;
  seller: Team;
  buyer: Team;
  marketValue: number;
  initialAsk: number;
  currentAsk: number;
  /** Kulübün gizli minimum kabul eşiği */
  minAccept: number;
  /** Oyuncunun yeni kulüp için talep ettiği haftalık maaş (dev kulüpten düşüyorsa artar!) */
  playerWageDemand: number;
  maxPatience: number;
  patience: number;
  reluctance: 'rival' | 'giant' | 'leagueRival' | 'star' | 'expiring' | 'normal';
  reluctanceLabel?: string;
  status: 'active' | 'accepted' | 'collapsed';
  finalPrice?: number;
  logs: NegotiationLog[];
}

const round2 = (v: number) => Math.max(0.05, Math.round(v * 100) / 100);

export function isRival(a: Team, b: Team): boolean {
  return Boolean(a.rivals?.includes(b.id) || b.rivals?.includes(a.id));
}

export function startNegotiation(player: Player, seller: Team, buyer: Team): NegotiationSession {
  const val = playerValue(player);
  const rival = isRival(seller, buyer);
  const sellerRep = seller.reputation ?? seller.baseStrength;
  const buyerRep = buyer.reputation ?? buyer.baseStrength;
  const strengthGap = sellerRep - buyerRep; // >0: satıcı itibarı daha yüksek (dinamik itibar!)
  const giantGap = strengthGap >= 6;
  const sameLeagueBig = seller.leagueId === buyer.leagueId && sellerRep >= 74 && buyerRep >= 74;
  const star = player.rating >= seller.baseStrength + 2;
  const expiring = player.contractYears === 1;

  let askMult = 1.25;
  let minMult = 1.02;
  let patience = 4;
  let reluctance: NegotiationSession['reluctance'] = 'normal';
  let reluctanceLabel: string | undefined;
  let opening = `Tekliflere açığız. ${player.name} için beklentimiz aşağıda.`;

  if (rival) {
    askMult = expiring ? 1.35 : 1.85;
    minMult = expiring ? 1.15 : 1.55;
    patience = 2;
    reluctance = 'rival';
    reluctanceLabel = 'Ezeli Rakip';
    opening = `${buyer.name} gibi ezeli bir rakibimize oyuncu satmaya hiç niyetimiz yok. Çok yüksek bir bonservis ödemelisiniz.`;
  } else if (giantGap && !expiring) {
    // Büyük kulüpten (ör. Beyaz Madrid) daha alt seviye kulübe (ör. Beşiktaş) transfer çok zor!
    const extra = Math.min(0.65, 0.35 + (strengthGap - 6) * 0.05);
    askMult = 1.45 + extra;
    minMult = 1.28 + extra * 0.7;
    patience = 2;
    reluctance = 'giant';
    reluctanceLabel = 'Dev Kulüp';
    opening = `${seller.name} olarak kadromuzu bozmak istemiyoruz ve oyuncu da ayrılmaya sıcak bakmıyor. Ancak olağanüstü bir teklif masaya gelebilir.`;
  } else if (player.forSale && !rival) {
    // Kulüp oyuncuyu satılık listesine koymuş -> piyasa değerine yakın indirimli satış!
    askMult = 1.02;
    minMult = 0.85;
    patience = 4;
    reluctance = 'expiring';
    reluctanceLabel = 'Satılık Listesinde';
    opening = `${player.name} transfer listemizde. Makul bir bonservis teklifine hemen anlaşabiliriz.`;
  } else if (expiring) {
    // Sözleşmesinin son yılı: bedelsiz kaybetmemek için ciddi indirimle satarlar!
    askMult = giantGap ? 1.15 : 0.95;
    minMult = giantGap ? 0.95 : 0.72;
    patience = 4;
    reluctance = 'expiring';
    reluctanceLabel = 'Son Yıl İndirimi';
    opening = `${player.name} sözleşmesinin son yılında. Bedelsiz kaybetmemek için uygun bir bonservise anlaşabiliriz.`;
  } else if (sameLeagueBig) {
    askMult = 1.48;
    minMult = 1.26;
    patience = 3;
    reluctance = 'leagueRival';
    reluctanceLabel = 'Doğrudan Rakip';
    opening = `Aynı ligde yarışan bir kulübe oyuncu vermek kolay değil. İndirim beklemeyin.`;
  } else if (star) {
    askMult = 1.38;
    minMult = 1.18;
    patience = 3;
    reluctance = 'star';
    reluctanceLabel = 'Kilit Oyuncu';
    opening = `${player.name} ilk 11'imizin en önemli parçalarından biri. Değerinin üstünde bir teklif bekliyoruz.`;
  }

  const jitter = 0.96 + Math.random() * 0.08;
  const initialAsk = round2(val * askMult * jitter);
  const minAccept = round2(Math.min(initialAsk, val * minMult * jitter));

  // Oyuncunun maaş talebi (büyük kulüpten daha küçük kulübe geliyorsa ikna primi ister!)
  const baseDemand = renewalWageDemand(player);
  const prestigeWageMult = strengthGap >= 6 ? 1.35 : strengthGap >= 3 ? 1.18 : 1.05;
  const playerWageDemand = Math.max(0.004, Math.round(baseDemand * prestigeWageMult * 10000) / 10000);

  return {
    player,
    seller,
    buyer,
    marketValue: val,
    initialAsk,
    currentAsk: initialAsk,
    minAccept,
    playerWageDemand,
    maxPatience: patience,
    patience,
    reluctance,
    reluctanceLabel,
    status: 'active',
    logs: [{ from: 'club', text: `${opening} Talebimiz: ${formatMoney(initialAsk)}.` }],
  };
}

export function submitOffer(session: NegotiationSession, rawOffer: number): NegotiationSession {
  if (session.status !== 'active') return session;
  const offer = round2(rawOffer);
  const logs: NegotiationLog[] = [
    ...session.logs,
    { from: 'user', text: `${formatMoney(offer)} teklif edildi.` },
  ];

  // Serbest kalma maddesi ödendiyse kulüp pazarlıksız kabul etmek zorunda!
  const hitClause = Boolean(session.player.releaseClause && offer >= session.player.releaseClause);
  // Kabul eşiği
  if (hitClause || offer >= session.currentAsk || offer >= session.minAccept) {
    return {
      ...session,
      status: 'accepted',
      finalPrice: offer,
      logs: [
        ...logs,
        {
          from: 'club',
          text: hitClause
            ? `📜 Serbest kalma maddesi (${formatMoney(offer)}) karşılandı! Kulüp satışı engellemiyor.`
            : session.reluctance === 'rival'
              ? `Bu rakamı reddedemeyiz... ${formatMoney(offer)} karşılığında anlaşma sağlandı.`
              : `Anlaştık! ${formatMoney(offer)} karşılığında transferi onaylıyoruz.`,
        },
      ],
    };
  }

  // Çok düşük (hakaret sayılabilecek) teklif
  const insultRatio = session.reluctance === 'rival' ? 0.82 : 0.72;
  if (offer < session.minAccept * insultRatio) {
    const nextPatience = Math.max(0, session.patience - 2);
    if (nextPatience <= 0) {
      return {
        ...session,
        patience: 0,
        status: 'collapsed',
        logs: [
          ...logs,
          {
            from: 'club',
            text:
              session.reluctance === 'rival'
                ? 'Bizimle dalga mı geçiyorsunuz? Görüşmeler burada bitti!'
                : 'Bu teklif ciddiyetten çok uzak. Masadan kalkıyoruz.',
          },
        ],
      };
    }
    return {
      ...session,
      patience: nextPatience,
      logs: [
        ...logs,
        {
          from: 'club',
          text: `Bu rakamı ciddiye alamayız. Beklentimiz hâlâ ${formatMoney(session.currentAsk)}.`,
        },
      ],
    };
  }

  // Makul pazarlık teklifi
  const nextPatience = session.patience - 1;
  if (nextPatience <= 0) {
    return {
      ...session,
      patience: 0,
      status: 'collapsed',
      logs: [
        ...logs,
        {
          from: 'club',
          text: 'Ortak noktada buluşamadık. Bu transfer görüşmesini sonlandırıyoruz.',
        },
      ],
    };
  }

  // Kulüp biraz indirim yapar (minAccept'in altına inmeden)
  const concession = session.reluctance === 'rival' ? 0.3 : 0.5;
  const newAsk = round2(
    Math.max(session.minAccept, session.currentAsk - (session.currentAsk - session.minAccept) * concession),
  );

  return {
    ...session,
    currentAsk: newAsk,
    patience: nextPatience,
    logs: [
      ...logs,
      {
        from: 'club',
        text:
          newAsk < session.currentAsk
            ? `Teklifiniz hâlâ düşük ama orta yolu bulabiliriz. ${formatMoney(newAsk)} seviyesine inebiliriz.`
            : `Daha fazla indirim yapamayız. Son beklentimiz ${formatMoney(newAsk)}.`,
      },
    ],
  };
}

// ==================== GELEN TRANSFER TEKLİFLERİ (SATIŞ PAZARLIĞI) ====================

let offerSeq = 0;

/** Haftalık olarak kullanıcının oyuncularına rakip kulüplerden teklif üretir. */
export function generateIncomingOffers(state: GameState): IncomingOffer[] {
  // 3 haftadan eski veya bitmiş teklifleri temizle
  const existing = (state.incomingOffers ?? []).filter(
    (o) => o.status === 'active' && state.currentWeek - o.week < 3,
  );
  if (existing.length >= 3) return existing;

  const mySquad = state.players.filter((p) => p.teamId === state.userTeamId);
  if (mySquad.length <= SQUAD_MIN) return existing;

  const alreadyTargeted = new Set(existing.map((o) => o.playerId));
  const candidates = mySquad
    .filter((p) => !alreadyTargeted.has(p.id) && p.injured === 0)
    .sort((a, b) => b.rating - a.rating);
  if (!candidates.length) return existing;

  // Satılık listesinde oyuncu varsa teklif gelme ihtimali çok daha yüksek (%85)!
  const listed = candidates.filter((p) => p.forSale);
  const offerChance = listed.length > 0 ? 0.85 : 0.42;
  if (Math.random() > offerChance) return existing;

  const pool =
    listed.length > 0 && Math.random() < 0.82
      ? listed
      : candidates.slice(0, Math.min(12, candidates.length));
  const player = pool[Math.floor(Math.random() * pool.length)];

  // Alıcı kulüp seç (kadrosu dolu olmayan, gücü oyuncuya yakın veya daha büyük bir kulüp)
  const counts = new Map<string, number>();
  for (const p of state.players) if (p.teamId !== 'FREE') counts.set(p.teamId, (counts.get(p.teamId) ?? 0) + 1);
  const buyers = state.teams.filter(
    (t) =>
      t.id !== state.userTeamId &&
      (counts.get(t.id) ?? 0) < SQUAD_MAX &&
      t.baseStrength >= player.rating - 10,
  );
  if (!buyers.length) return existing;
  const buyer = buyers[Math.floor(Math.random() * buyers.length)];

  const val = playerValue(player);
  const initialOffer = round2(val * (0.88 + Math.random() * 0.24)); // %88 - %112
  const maxOffer = round2(Math.max(initialOffer, val * (1.22 + Math.random() * 0.33))); // %122 - %155

  const offer: IncomingOffer = {
    id: `inc_${Date.now().toString(36)}_${(offerSeq++).toString(36)}`,
    playerId: player.id,
    buyerTeamId: buyer.id,
    currentOffer: initialOffer,
    maxOffer,
    patience: 3,
    maxPatience: 3,
    week: state.currentWeek,
    status: 'active',
    logs: [
      {
        from: 'buyer',
        text: `${buyer.name}, ${player.name} için ${formatMoney(initialOffer)} resmi bonservis teklifi sundu.`,
      },
    ],
  };

  return [offer, ...existing];
}

/** Kullanıcının gelen teklife karşı fiyat (pazarlık) sunması */
export function counterIncomingOffer(offer: IncomingOffer, rawDemand: number): IncomingOffer {
  if (offer.status !== 'active') return offer;
  const demand = round2(rawDemand);
  const logs = [
    ...offer.logs,
    { from: 'user' as const, text: `${formatMoney(demand)} talep edildi.` },
  ];

  // Alıcı bütçesi karşılıyorsa kabul eder
  if (demand <= offer.maxOffer) {
    return {
      ...offer,
      currentOffer: demand,
      status: 'accepted',
      logs: [
        ...logs,
        {
          from: 'buyer' as const,
          text: `Talebinizi kabul ediyoruz! ${formatMoney(demand)} karşılığında anlaşma tamam.`,
        },
      ],
    };
  }

  // Çok uçuk talep (maxOffer'ın %135'inden fazla) -> sabır hızlı düşer
  if (demand > offer.maxOffer * 1.35) {
    const nextP = Math.max(0, offer.patience - 2);
    if (nextP <= 0) {
      return {
        ...offer,
        patience: 0,
        status: 'collapsed',
        logs: [
          ...logs,
          { from: 'buyer' as const, text: 'Bu rakamı ödememiz imkansız. Teklifimizi geri çekiyoruz!' },
        ],
      };
    }
    return {
      ...offer,
      patience: nextP,
      logs: [
        ...logs,
        {
          from: 'buyer' as const,
          text: `Bu çok yüksek. Mevcut teklifimiz hâlâ ${formatMoney(offer.currentOffer)}, makul bir rakam söyleyin.`,
        },
      ],
    };
  }

  // Makul pazarlık -> alıcı teklifini biraz yükseltir
  const nextP = offer.patience - 1;
  if (nextP <= 0) {
    return {
      ...offer,
      patience: 0,
      status: 'collapsed',
      logs: [
        ...logs,
        { from: 'buyer' as const, text: 'Bütçemizi aşıyor, görüşmeden çekiliyoruz.' },
      ],
    };
  }

  const raised = round2(
    Math.min(offer.maxOffer, offer.currentOffer + (offer.maxOffer - offer.currentOffer) * 0.55),
  );
  return {
    ...offer,
    currentOffer: raised,
    patience: nextP,
    logs: [
      ...logs,
      {
        from: 'buyer' as const,
        text: `O kadar çıkamayız ama teklifimizi ${formatMoney(raised)} seviyesine yükseltiyoruz.`,
      },
    ],
  };
}

/**
 * FM tarzı kiralama teklifi değerlendirmesi:
 * Maaş paylaşım yüzdesi (20..100), kiralama bedeli, satın alma opsiyonu (isteğe bağlı / zorunlu) ve kiralık listesi durumu.
 */
export function evaluateLoanOffer(
  player: Player,
  seller: Team,
  buyer: Team,
  opts: {
    wagePct: number;
    loanFee: number;
    buyOption?: number;
    mandatory?: boolean;
  },
): { accepted: boolean; reason: string } {
  const rival = isRival(seller, buyer);
  if (rival) {
    return { accepted: false, reason: `${seller.name}, ezeli rakibine oyuncu kiralamayı reddetti!` };
  }
  const val = playerValue(player);
  const sellerRep = seller.reputation ?? seller.baseStrength;
  const buyerRep = buyer.reputation ?? buyer.baseStrength;
  const isStarterStar = player.rating >= seller.baseStrength + 1 && !player.forLoan && !player.forSale;

  if (isStarterStar && !opts.mandatory) {
    return {
      accepted: false,
      reason: `${seller.name}, ilk 11 yıldızı ${player.name}'i zorunlu satın alma olmadan kiralamak istemiyor.`,
    };
  }
  if (player.age >= 30 && !player.forLoan && !player.forSale) {
    return {
      accepted: false,
      reason: `${seller.name}, ${player.age} yaşındaki oyuncuyu kiralamak yerine bonservisiyle satmak istiyor.`,
    };
  }

  // Kabul puanı hesabı (kiralık listesindeyse çok daha kolay kabul eder)
  let score = player.forLoan ? 52 : player.forSale ? 36 : 22;
  score += (opts.wagePct - 40) * 0.65; // %40 üstü her puan olumlu, altı olumsuz
  const expectedFee = Math.max(0.1, Math.round(val * 0.08 * 100) / 100);
  if (opts.loanFee >= expectedFee) score += 14;
  else if (opts.loanFee >= expectedFee * 0.5) score += 6;

  if (opts.buyOption && opts.buyOption > 0) {
    const ratio = opts.buyOption / Math.max(0.5, val);
    if (opts.mandatory) {
      if (ratio >= 1.05) score += 34;
      else if (ratio >= 0.9) score += 20;
      else return { accepted: false, reason: `${seller.name}, zorunlu satın alma bedelini (${formatMoney(opts.buyOption)}) piyasa değerinin altında buldu.` };
    } else {
      if (ratio >= 1.15) score += 12;
      else if (ratio < 0.85) score -= 18;
    }
  }

  // Büyük kulüp genç oyuncusunu oynayacağı kulübe kiralamaya sıcak bakar
  if (player.age <= 22 && sellerRep >= buyerRep + 4) score += 12;

  if (score >= 60) {
    const optTxt = opts.buyOption
      ? opts.mandatory
        ? ` + Zorunlu satın alma (${formatMoney(opts.buyOption)})`
        : ` + İsteğe bağlı opsiyon (${formatMoney(opts.buyOption)})`
      : '';
    return {
      accepted: true,
      reason: `${seller.name} kiralama teklifini kabul etti! (Maaşın %${opts.wagePct}'i${opts.loanFee > 0 ? ` · Kira: ${formatMoney(opts.loanFee)}` : ''}${optTxt})`,
    };
  }

  if (opts.wagePct < 60) {
    return {
      accepted: false,
      reason: `${seller.name}, maaşın sadece %${opts.wagePct}'ini karşılamanı yetersiz buldu. Maaş payını artır veya satın alma opsiyonu ekle.`,
    };
  }
  return {
    accepted: false,
    reason: `${seller.name} kiralama şartlarını yetersiz buldu. Kiralama bedelini, maaş payını veya zorunlu satın alma opsiyonunu artırmayı dene.`,
  };
}
