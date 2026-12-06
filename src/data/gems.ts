export type RarityTier = 'DUD' | 'C' | 'B' | 'A' | 'S' | 'SSS';

export interface GemSpecies {
  id: string;
  zoneId: number;
  nameEn: string;
  nameZh: string;
  toneCode: string; // e.g. N1 Jet Black, N4 Dark, N7 Crystal, Potch
  rarity: RarityTier;
  baseValue: number;
  palette: [string, string, string, string]; // Iridescent play-of-color stops
  bodyColor: string;
  patternType: 'potch' | 'pinfire' | 'ribbon' | 'broadflash' | 'harlequin' | 'galaxy' | 'geode_crystal';
  loreEn: string;
  loreZh: string;
}

export interface MineZone {
  id: number;
  nameEn: string;
  nameZh: string;
  regionEn: string;
  regionZh: string;
  entryCost: number;
  isPremium: boolean;
  unlockCashRequired: number;
  badge: string;
  crustPalette: [string, string];
  descEn: string;
  descZh: string;
}

export interface BidderPersona {
  id: string;
  nameEn: string;
  nameZh: string;
  titleEn: string;
  titleZh: string;
  avatar: string;
  greedBias: number; // >1 overpays on flashy windows, <1 shrewd shark
  bluffRate: number;
  quoteWinEn: string;
  quoteWinZh: string;
}

export interface RoughBoulder {
  uid: string;
  zoneId: number;
  askingPrice: number;
  haggledPrice: number | null;
  haggleLocked: boolean;
  sellerWalked: boolean;
  weightCarats: number;
  crustRoughness: number;
  seamHintStrength: number; // Visible surface color trace 0..1
  isSkinTrap: boolean; // True = flashy thin outer bar, hollow/potch inside ("皮薄肉空")!
  isHiddenMonster: boolean; // True = dull ugly crust, insane SSS core inside ("黑乌砂爆帝王火彩")!
  trueSpecies: GemSpecies;
  windowSpecies: GemSpecies; // What shows in rubbed windows (differs if skin trap!)
  coreRadiusRatio: number; // 0.22..0.78
  coreOffsetX: number; // -0.22..0.22
  coreOffsetY: number; // -0.22..0.22
  fractureAngle: number; // Radians of internal crack line
  hasFracture: boolean;
  seed: number;
}

export const MINE_ZONES: MineZone[] = [
  {
    id: 1,
    nameEn: 'Coober Pedy Creek',
    nameZh: '库伯佩迪荒原浅矿',
    regionEn: 'South Australia • Free Starter',
    regionZh: '南澳荒原 • 新手免费矿区',
    entryCost: 60,
    isPremium: false,
    unlockCashRequired: 0,
    badge: '⛏️',
    crustPalette: ['#6b5b4d', '#473c33'],
    descEn: 'Sun-baked sandstone nobbies. Watch out for barren gray potch, hunt Milky & Jelly Fire Opals!',
    descZh: '烈日炙烤的砂岩原石。小心白花花的死石皮，寻找牛奶欧泊与果冻火彩！'
  },
  {
    id: 2,
    nameEn: 'Lightning Ridge Seam',
    nameZh: '闪电岭黑欧泊矿脉',
    regionEn: 'NSW Outback • Free Pro Trial',
    regionZh: '新南威尔士 • 王牌黑欧泊矿区',
    entryCost: 260,
    isPremium: false,
    unlockCashRequired: 450,
    badge: '⚡',
    crustPalette: ['#334155', '#1e293b'],
    descEn: 'World capital of rare N1 Black Opal! Beware thin "sand-shot" color bars—one real Harlequin makes you rich.',
    descZh: '全球顶级 N1 黑欧泊圣地！小心“皮薄肉空”的假色带，切出真泼彩一刀暴富！'
  },
  {
    id: 3,
    nameEn: 'Querétaro Lava Pockets',
    nameZh: '克雷塔罗火山晶洞',
    regionEn: 'Mexico • Expert Mine',
    regionZh: '墨西哥火山带 • 专家矿区',
    entryCost: 950,
    isPremium: true,
    unlockCashRequired: 1800,
    badge: '🌋',
    crustPalette: ['#5c2b29', '#2b161b'],
    descEn: 'Volcanic rhyolite nodules hiding glowing Sunset Fire Opals, Dragon Breath & Royal Amethyst Geodes.',
    descZh: '火山流纹岩结核，内藏夕阳火欧泊、龙息变彩与紫晶洞皇冠原石。'
  },
  {
    id: 4,
    nameEn: 'Yowah & Welo Abyss',
    nameZh: '约瓦铁矿核与韦洛深渊',
    regionEn: 'QLD / Ethiopia • Expert Mine',
    regionZh: '昆士兰/埃塞俄比亚 • 专家矿区',
    entryCost: 3200,
    isPremium: true,
    unlockCashRequired: 6500,
    badge: '🌀',
    crustPalette: ['#452719', '#1c120c'],
    descEn: 'Ironstone "Yowah Nuts" with galaxy ribbons and ultra-rare Honeycomb Hydrophane Opals.',
    descZh: '神奇的铁矿石“约瓦果仁”，切开宛如璀璨星河，更有罕见蜂巢欧泊！'
  },
  {
    id: 5,
    nameEn: 'Starfall Crater Vault',
    nameZh: '星陨坑远古秘矿',
    regionEn: 'Classified Dig • Legendary Mine',
    regionZh: '绝密陨石坑 • 终极秘境',
    entryCost: 11000,
    isPremium: true,
    unlockCashRequired: 25000,
    badge: '☄️',
    crustPalette: ['#1f2438', '#090b14'],
    descEn: 'Extraterrestrial pallasite & mythic Aurora Black Opals auctioned at Geneva & Bond Street.',
    descZh: '天外橄榄陨铁与神话级极光黑欧泊，苏富比顶级藏家重金求购！'
  }
];

export const GEM_SPECIES: GemSpecies[] = [
  // Zone 1
  {
    id: 'gray_potch',
    zoneId: 1,
    nameEn: 'Barren Gray Potch',
    nameZh: '死灰无色普奇石（切垮）',
    toneCode: 'Potch • No Play',
    rarity: 'DUD',
    baseValue: 18,
    palette: ['#64748b', '#475569', '#94a3b8', '#334155'],
    bodyColor: '#334155',
    patternType: 'potch',
    loreEn: 'Common hydrated silica lacking aligned spheres—zero diffraction, only good as garden gravel.',
    loreZh: '内部二氧化硅球体排列杂乱，毫无变彩效应，俗称“切垮成砖头料”。'
  },
  {
    id: 'milky_pinfire',
    zoneId: 1,
    nameEn: 'Milky Pinfire Opal',
    nameZh: '牛奶星点白欧泊',
    toneCode: 'N8 Light • Pinfire',
    rarity: 'C',
    baseValue: 95,
    palette: ['#a5f3fc', '#f9a8d4', '#bbf7d0', '#e0e7ff'],
    bodyColor: '#cbd5e1',
    patternType: 'pinfire',
    loreEn: 'Soft pastel pinpricks of green and pink dancing inside a creamy Australian cabochon.',
    loreZh: '温润乳白底色中闪烁细腻的粉绿针尖火彩，入门级人气宝石。'
  },
  {
    id: 'desert_amethyst',
    zoneId: 1,
    nameEn: 'Royal Amethyst Crystal Geode',
    nameZh: '皇家紫水晶晶牙洞',
    toneCode: 'Hollow Druzy • Deep Violet',
    rarity: 'B',
    baseValue: 185,
    palette: ['#e879f9', '#a855f7', '#d8b4fe', '#6b21a8'],
    bodyColor: '#1e1038',
    patternType: 'geode_crystal',
    loreEn: 'Hollow volcanic cavity lined with razor-sharp violet quartz crystal teeth sparkling in every direction!',
    loreZh: '中空晶腔内密布锋利闪耀的紫罗兰水晶晶牙，一刀切开满堂紫气！'
  },
  {
    id: 'honey_jelly',
    zoneId: 1,
    nameEn: 'Sunburst Jelly Opal',
    nameZh: '金珀果冻晶质欧泊',
    toneCode: 'N6 Crystal • Ribbon',
    rarity: 'A',
    baseValue: 320,
    palette: ['#fde047', '#34d399', '#38bdf8', '#fb923c'],
    bodyColor: '#451a03',
    patternType: 'ribbon',
    loreEn: 'Translucent amber body rolling with electric emerald and cyan ribbons.',
    loreZh: '晶莹通透如琥珀果冻，转动间涌现翠绿与湖蓝丝带变彩。'
  },

  // Zone 2 (Lightning Ridge!)
  {
    id: 'sand_shot_potch',
    zoneId: 2,
    nameEn: 'Sand-Shot Black Potch',
    nameZh: '夹砂黑普奇废料（切垮）',
    toneCode: 'Potch • Cracked Sand',
    rarity: 'DUD',
    baseValue: 55,
    palette: ['#475569', '#1e293b', '#64748b', '#0f172a'],
    bodyColor: '#0f172a',
    patternType: 'potch',
    loreEn: 'Heartbreaker of Lightning Ridge: jet-black potch riddled with dead mud pockets.',
    loreZh: '闪电岭最让人心碎的陷阱：底子虽黑却夹满死砂，毫无火彩。'
  },
  {
    id: 'peacock_boulder',
    zoneId: 2,
    nameEn: 'Peacock Boulder Opal',
    nameZh: '孔雀蓝铁矿欧泊',
    toneCode: 'N3 Dark • Ribbon',
    rarity: 'B',
    baseValue: 460,
    palette: ['#06b6d4', '#3b82f6', '#10b981', '#8b5cf6'],
    bodyColor: '#172554',
    patternType: 'ribbon',
    loreEn: 'Vivid electric-blue and emerald veins locked naturally onto dark ironstone backing.',
    loreZh: '浓郁孔雀蓝与祖母绿光带紧贴深色铁矿母岩，色彩饱和度极高。'
  },
  {
    id: 'opalized_shell',
    zoneId: 2,
    nameEn: 'Cretaceous Opalized Shell',
    nameZh: '白垩纪欧泊化古贝化石',
    toneCode: 'N2 Fossil • Broadflash',
    rarity: 'A',
    baseValue: 880,
    palette: ['#2dd4bf', '#a855f7', '#f43f5e', '#38bdf8'],
    bodyColor: '#1e1b4b',
    patternType: 'broadflash',
    loreEn: '100-million-year-old sea creature replaced molecule-by-molecule with living rainbow opal!',
    loreZh: '一亿年前远古海贝被彩虹欧泊完美置换，博物馆争相竞拍的奇珍！'
  },
  {
    id: 'lightning_harlequin',
    zoneId: 2,
    nameEn: 'Royal Red-on-Black Harlequin',
    nameZh: '闪电岭帝王红泼彩黑欧泊',
    toneCode: 'N1 Jet Black • Harlequin',
    rarity: 'SSS',
    baseValue: 2400,
    palette: ['#ff1e56', '#ffac41', '#00f5d4', '#7b2cbf'],
    bodyColor: '#070913',
    patternType: 'harlequin',
    loreEn: 'The Holy Grail of gemology: angular mosaic patches of crimson fire blazing on N1 jet-black tone!',
    loreZh: '欧泊界的无上皇冠！纯正 N1 墨黑底色上绽放菱格状鲜红哈勒昆泼彩，价值连城！'
  },

  // Zone 3 (Mexico)
  {
    id: 'rhyolite_dud',
    zoneId: 3,
    nameEn: 'Hollow Ash Nodule',
    nameZh: '空心火山灰结核（切垮）',
    toneCode: 'Ash • Crumbled',
    rarity: 'DUD',
    baseValue: 140,
    palette: ['#78716c', '#57534e', '#a8a29e', '#44403c'],
    bodyColor: '#292524',
    patternType: 'potch',
    loreEn: 'Porous volcanic crust that evaporated before silica gel could solidify.',
    loreZh: '火山气泡在硅胶凝结前已干涸，切开只剩一团灰渣。'
  },
  {
    id: 'mexican_fire',
    zoneId: 3,
    nameEn: 'Querétaro Sunset Fire Opal',
    nameZh: '墨西哥落日火欧泊',
    toneCode: 'Translucent • Neon Orange',
    rarity: 'A',
    baseValue: 1850,
    palette: ['#ff4d00', '#ffb700', '#ff0055', '#fef08a'],
    bodyColor: '#7c2d12',
    patternType: 'broadflash',
    loreEn: 'Glowing magma-orange gem with internal emerald contra-luz flashes.',
    loreZh: '宛如凝固的火山熔岩，逆光透视下翻涌着奇幻翠绿霓虹。'
  },
  {
    id: 'dragons_breath',
    zoneId: 3,
    nameEn: 'Cathedral Citrine & Rose Geode',
    nameZh: '圣堂帝王黄晶簇双色洞',
    toneCode: 'Twin Crystal • Imperial Gold',
    rarity: 'S',
    baseValue: 4100,
    palette: ['#fde047', '#f59e0b', '#fb7185', '#fef08a'],
    bodyColor: '#2a1205',
    patternType: 'geode_crystal',
    loreEn: 'Towering golden citrine cathedral points ringed by blush rose-quartz agate banding!',
    loreZh: '玛瑙外圈包裹着耸立的帝王黄金水晶柱群，切开如同地下黄金宫殿！'
  },

  // Zone 4 (Yowah & Welo)
  {
    id: 'cracked_hydrophane',
    zoneId: 4,
    nameEn: 'Crazed Hydrophane Core',
    nameZh: '失水龟裂水欧泊（微瑕）',
    toneCode: 'Crazed • Cloudy',
    rarity: 'C',
    baseValue: 620,
    palette: ['#cbd5e1', '#94a3b8', '#fbbf24', '#6ee7b7'],
    bodyColor: '#475569',
    patternType: 'pinfire',
    loreEn: 'Dried too fast in desert air, leaving cobweb fractures across faint color.',
    loreZh: '脱水过快产生蛛网暗裂，虽有微弱彩光但身价大跌。'
  },
  {
    id: 'yowah_galaxy',
    zoneId: 4,
    nameEn: 'Yowah Nut Spiral Galaxy',
    nameZh: '约瓦星云漩涡铁欧泊',
    toneCode: 'Ironstone • Galaxy Vortex',
    rarity: 'S',
    baseValue: 8200,
    palette: ['#00f5d4', '#3a86ff', '#ff006e', '#ffbe0b'],
    bodyColor: '#1b0f0a',
    patternType: 'galaxy',
    loreEn: 'Sliced ironstone sphere revealing a natural swirling nebula of turquoise and gold opal!',
    loreZh: '圆球铁矿核一刀居中剖开，天然形成宇宙星云般的蓝金漩涡！'
  },
  {
    id: 'welo_honeycomb',
    zoneId: 4,
    nameEn: 'Imperial Honeycomb Welo Opal',
    nameZh: '皇家蜂巢立体变彩欧泊',
    toneCode: '3D Cellular • SSS',
    rarity: 'SSS',
    baseValue: 14800,
    palette: ['#10b981', '#facc15', '#ef4444', '#6366f1'],
    bodyColor: '#064e3b',
    patternType: 'harlequin',
    loreEn: 'Ultra-rare hexagonal cellular structure casting 3D holographic scales of neon fire!',
    loreZh: '万里挑一的六边形蜂巢全息结构，如神龙鳞片般立体闪烁！'
  },

  // Zone 5 (Starfall Crater)
  {
    id: 'slag_meteor',
    zoneId: 5,
    nameEn: 'Fused Iron Slag Clod',
    nameZh: '烧结铁渣陨石皮（切垮）',
    toneCode: 'Slag • Non-Gem',
    rarity: 'C',
    baseValue: 2100,
    palette: ['#52525b', '#71717a', '#a1a1aa', '#27272a'],
    bodyColor: '#18181b',
    patternType: 'potch',
    loreEn: 'Heavy nickel-iron lump lacking translucent olivine or opal inclusions.',
    loreZh: '沉甸甸的铁镍烧结块，内部并未孕育晶莹宝石。'
  },
  {
    id: 'pallasite_halo',
    zoneId: 5,
    nameEn: 'Fukang Starlight Pallasite',
    nameZh: '天外星光橄榄陨铁宝石',
    toneCode: 'Extraterrestrial • Golden Matrix',
    rarity: 'S',
    baseValue: 28000,
    palette: ['#bef264', '#facc15', '#22d3ee', '#f97316'],
    bodyColor: '#1e293b',
    patternType: 'galaxy',
    loreEn: '4.5-billion-year-old stained-glass peridot crystals suspended in Widmanstätten meteoric iron!',
    loreZh: '45亿年前太阳系诞生的遗物，金属维氏花纹中镶嵌着璀璨星辰橄榄石！'
  },
  {
    id: 'aurora_phoenix',
    zoneId: 5,
    nameEn: 'Phoenix Eternal N1 Black Opal',
    nameZh: '涅槃极光神话黑欧泊',
    toneCode: 'N1 Mythic • Full-Spectrum',
    rarity: 'SSS',
    baseValue: 68000,
    palette: ['#ff0055', '#00f5d4', '#ffbe0b', '#8338ec'],
    bodyColor: '#030712',
    patternType: 'harlequin',
    loreEn: 'Once-in-a-century full-spectrum Harlequin masterpiece destined for world crown collections.',
    loreZh: '百年一遇的全光谱极光泼彩黑欧泊，足以载入世界珠宝拍卖史册！'
  }
];

export const BIDDERS: BidderPersona[] = [
  {
    id: 'mac',
    nameEn: 'Outback Mac',
    nameZh: '老矿工麦克',
    titleEn: 'Veteran Bush Miner',
    titleZh: '荒原老矿头',
    avatar: '🤠',
    greedBias: 0.92,
    bluffRate: 0.2,
    quoteWinEn: 'Fair dinkum! That color bar smells like a winner, mate!',
    quoteWinZh: '地道！这道火彩看着就有戏，伙计卖给我吧！'
  },
  {
    id: 'vinny',
    nameEn: 'Vegas Vinny',
    nameZh: '赌城维尼',
    titleEn: 'High-Roller Speculator',
    titleZh: '冲动豪客买家',
    avatar: '🕶️',
    greedBias: 1.38, // Easily hyped by shiny window traps!
    bluffRate: 0.45,
    quoteWinEn: 'WHOA look at that flash!! Name your price, I want the gamble!',
    quoteWinZh: '哇塞看那道亮光！！别切了，溢价我也直接收走赌一把！'
  },
  {
    id: 'evelyn',
    nameEn: 'Lady Evelyn',
    nameZh: '伊芙琳爵士',
    titleEn: 'Bond St. Gem Curator',
    titleZh: '伦敦邦德街珠宝商',
    avatar: '👑',
    greedBias: 1.15,
    bluffRate: 0.1,
    quoteWinEn: 'Intriguing body tone. My Mayfair clientele would adore this piece.',
    quoteWinZh: '底色相当深邃，我伦敦名流沙龙的客人们会为它着迷。'
  }
];

export interface JewelrySetting {
  id: string;
  nameEn: string;
  nameZh: string;
  icon: string;
  craftCostRatio: number; // % of base value
  valueMultiplier: number;
  minRarity: RarityTier;
}

export const JEWELRY_SETTINGS: JewelrySetting[] = [
  {
    id: 'loose',
    nameEn: 'Certified Loose Cabochon',
    nameZh: '裸石权威封装直接拍',
    icon: '💎',
    craftCostRatio: 0,
    valueMultiplier: 1.0,
    minRarity: 'DUD'
  },
  {
    id: 'silver_ring',
    nameEn: 'Artisan Sterling Ring',
    nameZh: '925匠心纯银戒托',
    icon: '💍',
    craftCostRatio: 0.12,
    valueMultiplier: 1.38,
    minRarity: 'C'
  },
  {
    id: 'gold_pendant',
    nameEn: '18K Diamond Halo Pendant',
    nameZh: '18K金满钻星环吊坠',
    icon: '📿',
    craftCostRatio: 0.25,
    valueMultiplier: 1.88,
    minRarity: 'B'
  },
  {
    id: 'royal_tiara',
    nameEn: 'Sotheby’s Heritage Crown',
    nameZh: '传世博物馆高定皇冠',
    icon: '👑',
    craftCostRatio: 0.4,
    valueMultiplier: 2.65,
    minRarity: 'A'
  }
];

export function generateMarketBoulders(zoneId: number, torchLevel: number): RoughBoulder[] {
  const zone = MINE_ZONES.find((z) => z.id === zoneId) || MINE_ZONES[0];
  const pool = GEM_SPECIES.filter((g) => g.zoneId === zoneId);
  const dudSpec = pool.find((g) => g.rarity === 'DUD' || g.rarity === 'C') || pool[0];
  const topSpec = pool[pool.length - 1];

  const boulders: RoughBoulder[] = [];
  for (let i = 0; i < 3; i++) {
    const roll = Math.random();
    let trueSpec: GemSpecies;
    if (roll < 0.24) {
      trueSpec = pool[0]; // Dud / low
    } else if (roll < 0.58) {
      trueSpec = pool[Math.min(1, pool.length - 1)];
    } else if (roll < 0.85) {
      trueSpec = pool[Math.min(2, pool.length - 1)];
    } else {
      trueSpec = topSpec; // Jackpot!
    }

    const isSkinTrap = trueSpec.rarity === 'DUD' && Math.random() < 0.48;
    const isHiddenMonster = (trueSpec.rarity === 'S' || trueSpec.rarity === 'SSS') && Math.random() < 0.42;

    const windowSpec = isSkinTrap
      ? pool[Math.min(pool.length - 1, 2)] // Looks amazing in window, dead inside!
      : trueSpec;

    const weightCarats = Math.round((18 + Math.random() * 82) * 10) / 10;
    const seamHintStrength = isSkinTrap
      ? 0.68 + Math.random() * 0.28
      : isHiddenMonster
      ? 0.08 + Math.random() * 0.18
      : trueSpec.rarity === 'DUD'
      ? 0.05 + Math.random() * 0.22
      : 0.32 + Math.random() * 0.52;

    const priceJitter = 0.78 + Math.random() * 0.55 + (seamHintStrength * 0.35);
    const askingPrice = Math.max(25, Math.round(zone.entryCost * priceJitter));

    boulders.push({
      uid: `b_${Date.now()}_${i}_${Math.floor(Math.random() * 9999)}`,
      zoneId,
      askingPrice,
      haggledPrice: null,
      haggleLocked: false,
      sellerWalked: false,
      weightCarats,
      crustRoughness: 0.4 + Math.random() * 0.5,
      seamHintStrength: Math.min(1, seamHintStrength + (torchLevel - 1) * 0.04),
      isSkinTrap,
      isHiddenMonster,
      trueSpecies: trueSpec,
      windowSpecies: windowSpec,
      coreRadiusRatio: trueSpec.rarity === 'DUD' ? 0.26 : 0.44 + Math.random() * 0.28,
      coreOffsetX: (Math.random() - 0.5) * 0.28,
      coreOffsetY: (Math.random() - 0.5) * 0.28,
      fractureAngle: (Math.random() - 0.5) * 2.4,
      hasFracture: Math.random() < 0.65,
      seed: Math.floor(Math.random() * 100000)
    });
  }
  return boulders;
}
