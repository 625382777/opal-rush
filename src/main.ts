import './styles.css';
import {
  BIDDERS,
  GEM_SPECIES,
  JEWELRY_SETTINGS,
  MINE_ZONES,
  RarityTier,
  RoughBoulder,
  generateMarketBoulders
} from './data/gems';
import { STRINGS } from './i18n/locales';
import { sfx } from './audio/soundEngine';
import { BenchStage, OpalWorkbenchCanvas } from './render/opalCanvas';
import {
  BillingService,
  PlayerSaveState,
  loadGameState,
  saveGameState
} from './services/storageAndBilling';

type ActiveTab = 'market' | 'bench' | 'museum' | 'shop';

/**
 * v1.0 store launch ships 100% free (no ads, no in-app purchases).
 * Google Play only lets you create in-app products AFTER an app bundle with the
 * BILLING permission has been uploaded, so real Play Billing ships in v1.1.
 * Flip to false once Play Billing is wired into BillingService.
 */
const FREE_LAUNCH = false;

const RARITY_ORDER: RarityTier[] = ['DUD', 'C', 'B', 'A', 'S', 'SSS'];

function getCollectorRank(cuts: number, discovered: number, L: (typeof STRINGS)['en']): string {
  const score = cuts + discovered * 2;
  if (score >= 45) return L.rankLegend;
  if (score >= 22) return L.rankMaster;
  if (score >= 8) return L.rankProspector;
  return L.rankRookie;
}

class OpalRushApp {
  private root: HTMLElement;
  private save!: PlayerSaveState;
  private tab: ActiveTab = 'market';
  private currentZoneId = 1;
  private marketLot: RoughBoulder[] = [];
  private selectedMarketIdx = 0;

  // Active Lapidary Boulder
  private activeBoulder: RoughBoulder | null = null;
  private paidCost = 0;
  private benchStage: BenchStage = 'grind';
  private windowsOpenedCount = 0;
  private liveOffers: Array<{ bidderId: string; amount: number }> = [];
  private cutPrecision = 1.0;
  private hitFracture = false;
  private selectedMountingId = 'loose';

  private workbenchCanvas: OpalWorkbenchCanvas | null = null;
  private proPriceDisplay = BillingService.priceDisplay;
  private paywallOpen = false;
  private toastMsg = '';
  private toastTimer = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.init();
  }

  private async init() {
    this.save = await loadGameState();
    if (FREE_LAUNCH) {
      // v1.0 Google Play launch: completely free, no ads, no IAP.
      // Premium mines still unlock progressively with in-game cash.
      this.save.masterPassOwned = true;
    }
    const shot = new URLSearchParams(window.location.search).get('shot');
    if (!shot && this.save.activeSession?.boulder) {
      this.activeBoulder = this.save.activeSession.boulder;
      this.paidCost = this.save.activeSession.paidCost;
      this.benchStage = this.save.activeSession.benchStage;
      this.tab = 'bench';
    }
    this.marketLot = generateMarketBoulders(this.currentZoneId, this.save.torchLevel);
    this.render();

    if (shot) {
      this.applyStoreScreenshotScenario(shot);
    } else {
      void BillingService.checkEntitlement().then((entitled) => {
        if (entitled && !this.save.masterPassOwned) {
          this.save.masterPassOwned = true;
          for (const z of [3, 4, 5]) {
            if (!this.save.unlockedZones.includes(z)) this.save.unlockedZones.push(z);
          }
          void this.persist();
          this.render();
        }
      });
      void BillingService.fetchProduct().then((info) => {
        if (info.displayPrice) {
          this.proPriceDisplay = info.displayPrice;
          if (this.paywallOpen) this.render();
        }
      });
      BillingService.listenEntitlementUpdates((owned) => {
        if (owned && !this.save.masterPassOwned) {
          this.save.masterPassOwned = true;
          for (const z of [3, 4, 5]) {
            if (!this.save.unlockedZones.includes(z)) this.save.unlockedZones.push(z);
          }
          this.paywallOpen = false;
          void this.persist();
          this.render();
        }
      });
    }
  }

  /**
   * Deterministic showcase states used only to render Google Play store screenshots
   * (e.g. index.html?shot=grind&lang=en). Never triggered during normal play.
   */
  private applyStoreScreenshotScenario(shot: string) {
    const params = new URLSearchParams(window.location.search);
    this.save.lang = params.get('lang') === 'zh' ? 'zh' : 'en';
    this.save.cash = 4860;
    this.save.day = 23;
    this.save.profitStreak = 6;
    this.save.totalStonesCut = 41;
    this.save.bestSingleSale = 18450;
    this.save.unlockedZones = [1, 2, 3];
    this.persist = async () => {}; // never touch real saves

    const pick = (id: string) => GEM_SPECIES.find((g) => g.id === id)!;
    const zone2 = generateMarketBoulders(2, 3);

    if (shot === 'pro') {
      this.save.masterPassOwned = false;
      this.currentZoneId = 2;
      this.marketLot = zone2;
      this.selectedMarketIdx = 0;
      this.tab = 'market';
      this.paywallOpen = true;
      this.render();
      return;
    }

    const hero = zone2[0];
    hero.trueSpecies = pick('lightning_harlequin');
    hero.windowSpecies = pick('lightning_harlequin');
    hero.seamHintStrength = 0.82;
    hero.coreRadiusRatio = 0.72;
    hero.coreOffsetX = 0;
    hero.coreOffsetY = 0;
    hero.weightCarats = 64.5;
    hero.hasFracture = true;
    hero.fractureAngle = 1.1;

    if (shot === 'market') {
      this.currentZoneId = 2;
      this.marketLot = zone2;
      this.selectedMarketIdx = 0;
      this.tab = 'market';
      this.render();
      window.setTimeout(() => this.workbenchCanvas?.sprayWater(), 120);
      return;
    }

    this.activeBoulder = hero;
    this.paidCost = 410;
    this.tab = 'bench';

    if (shot === 'grind') {
      this.benchStage = 'grind';
      this.windowsOpenedCount = 2;
      this.render();
      if (this.workbenchCanvas) {
        this.workbenchCanvas.hintText = '';
        this.workbenchCanvas.windows = [
          { nx: -0.28, ny: -0.12, radius: 0.27, rubProgress: 1 },
          { nx: 0.3, ny: 0.2, radius: 0.24, rubProgress: 1 }
        ];
      }
      this.windowsOpenedCount = 2;
      this.generateLiveBids();
      this.syncGrindControls();
      return;
    }

    if (shot === 'saw') {
      this.benchStage = 'saw';
      this.render();
      if (this.workbenchCanvas) {
        this.workbenchCanvas.hintText = '';
        this.workbenchCanvas.sawAngle = -0.35;
        this.workbenchCanvas.sawOffset = 0.02;
      }
      return;
    }

    if (shot === 'appraised') {
      this.benchStage = 'appraised';
      this.cutPrecision = 1.08;
      this.hitFracture = false;
      this.selectedMountingId = 'gold_pendant';
      this.render();
      return;
    }

    if (shot === 'museum') {
      this.activeBoulder = null;
      this.tab = 'museum';
      this.save.discoveredSpeciesIds = GEM_SPECIES.filter((_, i) => i % 3 !== 2).map((g) => g.id);
      this.save.museumExhibits = [
        { uid: 'm1', speciesId: 'lightning_harlequin', grade: 'SSS', appraisedValue: 18450, dailyTicketYield: 1568, mountingId: 'gold_pendant', acquiredDay: 19 },
        { uid: 'm2', speciesId: 'dragons_breath', grade: 'S', appraisedValue: 7720, dailyTicketYield: 656, mountingId: 'silver_ring', acquiredDay: 15 },
        { uid: 'm3', speciesId: 'opalized_shell', grade: 'A', appraisedValue: 2140, dailyTicketYield: 182, mountingId: 'loose', acquiredDay: 11 }
      ];
      this.save.unclaimedTickets = 2406;
      this.render();
    }
  }

  private t() {
    return STRINGS[this.save.lang];
  }

  private showToast(msg: string, ms = 3600) {
    this.toastMsg = msg;
    window.clearTimeout(this.toastTimer);
    this.renderToastOnly();
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = '';
      this.renderToastOnly();
    }, ms);
  }

  private renderToastOnly() {
    const existing = this.root.querySelector('.toast-banner');
    if (existing) existing.remove();
    if (this.toastMsg) {
      const div = document.createElement('div');
      div.className = 'toast-banner';
      div.textContent = this.toastMsg;
      this.root.appendChild(div);
    }
  }

  private async persist() {
    this.save.activeSession = this.activeBoulder
      ? {
          boulder: this.activeBoulder,
          paidCost: this.paidCost,
          benchStage: this.benchStage
        }
      : null;
    await saveGameState(this.save);
  }

  private advanceDayAndTickets() {
    this.save.day += 1;
    const dailyTicketSum = this.save.museumExhibits.reduce((acc, ex) => acc + ex.dailyTicketYield, 0);
    if (dailyTicketSum > 0) {
      this.save.unclaimedTickets += dailyTicketSum;
    }
  }

  private computeRawGemValue(boulder: RoughBoulder): number {
    const weightFactor = 0.65 + (boulder.weightCarats / 62) * 0.75;
    const sizeFactor = 0.7 + boulder.coreRadiusRatio * 0.85;
    return Math.max(12, Math.round(boulder.trueSpecies.baseValue * weightFactor * sizeFactor));
  }

  private computeFinalAppraisedValue(): number {
    if (!this.activeBoulder) return 0;
    const raw = this.computeRawGemValue(this.activeBoulder);
    const mount = JEWELRY_SETTINGS.find((m) => m.id === this.selectedMountingId) || JEWELRY_SETTINGS[0];
    const charmBonus = 1 + (this.save.charmLevel - 1) * 0.08;
    return Math.round(raw * this.cutPrecision * mount.valueMultiplier * charmBonus);
  }

  private generateLiveBids() {
    if (!this.activeBoulder) return;
    const wSpec = this.activeBoulder.windowSpecies;
    const apparentBase = wSpec.baseValue * (0.65 + (this.activeBoulder.weightCarats / 70) * 0.6);
    const charmBoost = 1 + (this.save.charmLevel - 1) * 0.12;

    this.liveOffers = BIDDERS.map((b) => {
      const noise = 0.82 + Math.random() * 0.42;
      const offer = Math.max(
        Math.round(this.paidCost * 0.45),
        Math.round(apparentBase * 0.68 * b.greedBias * noise * charmBoost)
      );
      return { bidderId: b.id, amount: offer };
    }).sort((a, b) => b.amount - a.amount);
  }

  private destroyCanvas() {
    if (this.workbenchCanvas) {
      this.workbenchCanvas.destroy();
      this.workbenchCanvas = null;
    }
  }

  private mountCanvas(stage: BenchStage, boulder: RoughBoulder | null) {
    this.destroyCanvas();
    const el = this.root.querySelector<HTMLCanvasElement>('#opal-canvas');
    if (!el || !boulder) return;
    this.workbenchCanvas = new OpalWorkbenchCanvas(el);
    this.workbenchCanvas.setBoulder(boulder, stage);
    this.workbenchCanvas.mountingId = this.selectedMountingId;
    const zhHint = this.save.lang === 'zh';
    const hintMap: Partial<Record<BenchStage, string>> = zhHint
      ? { grind: '按住鼠标在石头上来回拖动，磨开天窗', saw: '在石头上拖动，调整红色切割线', polish: '在切面上来回拖动抛光' }
      : { grind: 'Hold & drag on the rock to grind a window', saw: 'Drag on the rock to aim the red laser', polish: 'Rub across the face to polish' };
    this.workbenchCanvas.hintText = hintMap[stage] || '';

    this.workbenchCanvas.onWindowOpened = (count) => {
      this.windowsOpenedCount = count;
      this.generateLiveBids();
      this.syncGrindControls();
    };

    this.workbenchCanvas.onPolishChanged = (pct) => {
      const bar = this.root.querySelector<HTMLElement>('#polish-fill');
      const txt = this.root.querySelector<HTMLElement>('#polish-pct');
      const btn = this.root.querySelector<HTMLButtonElement>('#btn-finish-polish');
      if (bar) bar.style.width = `${pct}%`;
      if (txt) txt.textContent = `${pct}%`;
      if (btn && pct >= 96) btn.disabled = false;
    };
  }

  private syncGrindControls() {
    const host = this.root.querySelector('#grind-dynamic-panel');
    if (!host || !this.activeBoulder) return;
    const L = this.t();
    const zh = this.save.lang === 'zh';

    if (this.windowsOpenedCount === 0) {
      host.innerHTML = `<div style="font-size:12px;color:#94a3b8;text-align:center;padding:6px 0;">
        👆 ${zh ? '直接在上方灰原石上按住来回摩擦，磨开第一扇天窗！' : 'Rub directly on the rough boulder above to grind your first peek window!'}
      </div>`;
      return;
    }

    const topOffer = this.liveOffers[0] ?? (this.generateLiveBids(), this.liveOffers[0]);
    if (!topOffer) return;
    const rowsHtml = this.liveOffers
      .map((o) => {
        const p = BIDDERS.find((b) => b.id === o.bidderId)!;
        return `<div class="bidder-row">
          <div class="bidder-left">
            <span class="bidder-avatar">${p.avatar}</span>
            <div>
              <div style="font-size:12.5px;font-weight:800;">${zh ? p.nameZh : p.nameEn} <span style="font-weight:500;color:#94a3b8;font-size:10.5px;">• ${zh ? p.titleZh : p.titleEn}</span></div>
              <div class="bidder-quote">"${zh ? p.quoteWinZh : p.quoteWinEn}"</div>
            </div>
          </div>
          <div style="font-weight:900;color:#fde047;font-size:14px;">$${o.amount.toLocaleString()}</div>
        </div>`;
      })
      .join('');

    host.innerHTML = `
      <div class="bidders-box">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:900;color:#fbbf24;">${L.liveBidsTitle}</span>
          <span style="font-size:11px;color:#94a3b8;">${L.costPaid}: $${this.paidCost}</span>
        </div>
        ${rowsHtml}
        <div class="btn-row">
          <button class="btn btn-gold" id="btn-sell-uncut">${L.sellUncutBtn} $${topOffer.amount.toLocaleString()}</button>
        </div>
        <button class="btn btn-opal" id="btn-go-saw">${L.proceedSawBtn}</button>
      </div>
    `;

    host.querySelector('#btn-sell-uncut')?.addEventListener('click', () => {
      if (!this.activeBoulder) return;
      sfx.playGavel();
      const realVal = this.computeRawGemValue(this.activeBoulder);
      const profit = topOffer.amount - this.paidCost;
      this.save.cash += topOffer.amount;
      this.save.profitStreak = profit >= 0 ? this.save.profitStreak + 1 : 0;
      if (topOffer.amount > this.save.bestSingleSale) this.save.bestSingleSale = topOffer.amount;
      this.advanceDayAndTickets();

      const msg =
        topOffer.amount >= realVal
          ? `${L.flipRevealWin} $${realVal.toLocaleString()}! (+$${profit})`
          : `${L.flipRevealLoss} $${realVal.toLocaleString()}!`;

      this.activeBoulder = null;
      this.tab = 'market';
      this.marketLot = generateMarketBoulders(this.currentZoneId, this.save.torchLevel);
      this.selectedMarketIdx = 0;
      this.persist();
      this.render();
      this.showToast(msg, 4600);
    });

    host.querySelector('#btn-go-saw')?.addEventListener('click', () => {
      this.benchStage = 'saw';
      this.persist();
      this.render();
    });
  }

  public render() {
    this.destroyCanvas();
    const L = this.t();
    const zh = this.save.lang === 'zh';

    this.root.innerHTML = `
      <header class="hud-bar">
        <div class="brand-block">
          <div class="brand-title">💎 ${L.appTitle}</div>
          <div class="brand-sub">${L.appSub}</div>
        </div>
        <div class="hud-right">
          <div class="cash-pill">$${this.save.cash.toLocaleString()}</div>
          <button class="icon-chip" id="btn-lang">${zh ? 'EN' : '中文'}</button>
          <button class="icon-chip" id="btn-mute">${sfx.muted ? '🔇' : '🔊'}</button>
          ${
            FREE_LAUNCH
              ? ''
              : `<button class="pro-chip ${this.save.masterPassOwned ? 'owned' : ''}" id="btn-pro">
            ${this.save.masterPassOwned ? `👑 ${L.proUnlocked}` : `✨ ${L.proBadge}`}
          </button>`
          }
        </div>
      </header>

      <div class="sub-hud">
        <span>📅 ${zh ? `第 ${this.save.day} 天` : `${L.dayLabel} ${this.save.day}`} • ⛏️ ${this.save.totalStonesCut} ${zh ? '刀' : 'Cuts'}</span>
        <span>🔥 ${L.streakLabel}: ${this.save.profitStreak} | 🏆 Best: $${this.save.bestSingleSale.toLocaleString()}</span>
      </div>

      <main class="screen-body" id="screen-body">
        ${this.renderActiveTab()}
      </main>

      <nav class="bottom-nav">
        <button class="nav-btn ${this.tab === 'market' ? 'active' : ''}" data-tab="market">
          <span style="font-size:18px;">🪨</span><span>${L.tabMarket}</span>
        </button>
        <button class="nav-btn ${this.tab === 'bench' ? 'active' : ''}" data-tab="bench">
          <span style="font-size:18px;">🪚</span><span>${L.tabBench}${this.activeBoulder ? ' •' : ''}</span>
        </button>
        <button class="nav-btn ${this.tab === 'museum' ? 'active' : ''}" data-tab="museum">
          <span style="font-size:18px;">🏛️</span><span>${L.tabMuseum}${this.save.unclaimedTickets > 0 ? ' 💰' : ''}</span>
        </button>
        <button class="nav-btn ${this.tab === 'shop' ? 'active' : ''}" data-tab="shop">
          <span style="font-size:18px;">🔦</span><span>${L.tabShop}</span>
        </button>
      </nav>

      ${this.paywallOpen ? this.renderPaywallModal() : ''}
    `;

    this.renderToastOnly();
    this.bindGlobalHandlers();
    this.bindTabSpecificHandlers();
  }

  private renderActiveTab(): string {
    if (this.tab === 'market') return this.renderStepper(1) + this.renderMarketTab();
    if (this.tab === 'bench') {
      const stepMap: Record<BenchStage, number> = { inspect: 1, grind: 2, saw: 3, polish: 4, appraised: 5 };
      return (this.activeBoulder ? this.renderStepper(stepMap[this.benchStage]) : '') + this.renderBenchTab();
    }
    if (this.tab === 'museum') return this.renderMuseumTab();
    return this.renderShopTab();
  }

  private renderStepper(current: number): string {
    const zh = this.save.lang === 'zh';
    const labels = zh
      ? ['选石', '擦窗', '切割', '抛光', '鉴定']
      : ['Pick', 'Peek', 'Saw', 'Polish', 'Appraise'];
    return `<div class="stepper">${labels
      .map((lb, i) => {
        const n = i + 1;
        const cls = n < current ? 'done' : n === current ? 'current' : '';
        const dot = `<div class="step-dot ${cls}"><div class="num">${n < current ? '✓' : n}</div><span>${lb}</span></div>`;
        return i < labels.length - 1 ? dot + '<div class="step-line"></div>' : dot;
      })
      .join('')}</div>`;
  }

  private renderMarketTab(): string {
    const L = this.t();
    const zh = this.save.lang === 'zh';
    const zone = MINE_ZONES.find((z) => z.id === this.currentZoneId) || MINE_ZONES[0];
    const selected = this.marketLot[this.selectedMarketIdx] || this.marketLot[0];
    const effectivePrice = selected ? selected.haggledPrice ?? selected.askingPrice : 0;

    const zonesHtml = MINE_ZONES.map((z) => {
      const unlocked = this.save.unlockedZones.includes(z.id) && (!z.isPremium || this.save.masterPassOwned);
      return `<button class="zone-pill ${z.id === this.currentZoneId ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-zone="${z.id}">
        <span>${z.badge}</span>
        <span>${zh ? z.nameZh : z.nameEn}</span>
        ${!unlocked ? '<span>🔒</span>' : ''}
      </button>`;
    }).join('');

    const needMasterPass = zone.isPremium && !this.save.masterPassOwned;
    const needCashUnlock = !this.save.unlockedZones.includes(zone.id);

    if (needMasterPass || needCashUnlock) {
      return `
        <div class="zone-strip">${zonesHtml}</div>
        <div class="canvas-card" style="text-align:center;padding:26px 16px;">
          <div style="font-size:44px;">${zone.badge}</div>
          <div style="font-size:17px;font-weight:900;margin-top:4px;">${zh ? zone.nameZh : zone.nameEn}</div>
          <div style="font-size:12px;color:#2dd4bf;font-weight:700;">${zh ? zone.regionZh : zone.regionEn}</div>
          <p style="font-size:12.5px;color:#94a3b8;line-height:1.5;">${zh ? zone.descZh : zone.descEn}</p>
          ${
            needMasterPass
              ? `<button class="btn btn-opal" id="btn-unlock-pro-zone">👑 ${L.proZoneBtn}</button>`
              : `<button class="btn btn-gold" id="btn-unlock-cash-zone" ${this.save.cash < zone.unlockCashRequired ? 'disabled' : ''}>
                  🔓 ${L.lockedZoneBtn} ($${zone.unlockCashRequired.toLocaleString()})
                </button>`
          }
        </div>
      `;
    }

    const cardsHtml = this.marketLot
      .map((b, idx) => {
        const pr = b.haggledPrice ?? b.askingPrice;
        return `<div class="boulder-card ${idx === this.selectedMarketIdx ? 'selected' : ''} ${b.sellerWalked ? 'walked' : ''}" data-bidx="${idx}">
          <div class="rock-emoji">🪨</div>
          <div style="font-size:11px;font-weight:700;">#${idx + 1} Rough</div>
          <div class="rock-weight">${b.weightCarats} ct</div>
          <div class="rock-price">$${pr}</div>
        </div>`;
      })
      .join('');

    const canAffordAny = this.marketLot.some(
      (b) => !b.sellerWalked && this.save.cash >= (b.haggledPrice ?? b.askingPrice)
    );
    const bonusHtml =
      (this.save.lastBonusDay || 0) < this.save.day
        ? `<button class="btn btn-emerald" id="btn-daily-bonus">🎁 ${L.dailyBonusBtn}</button>`
        : '';
    const bailoutHtml =
      !canAffordAny || this.save.cash < 35
        ? `<button class="btn btn-emerald" id="btn-bailout">⛏️ ${zh ? '去溪边免费淘碎矿回血 (+$90)' : 'Pan Creek Tailings for Emergency Cash (+$90)'}</button>`
        : '';

    return `
      <div class="zone-strip">${zonesHtml}</div>
      ${bonusHtml}
      <div class="canvas-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:800;color:#cbd5e1;">🔦 ${L.torchHint}</span>
        </div>
        <div class="canvas-wrap">
          <canvas id="opal-canvas"></canvas>
          <div class="canvas-overlay-top">
            <span class="overlay-tag">${zh ? zone.nameZh : zone.nameEn}</span>
            <span class="overlay-tag">${selected.weightCarats} ct</span>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-secondary" id="btn-spray">${L.sprayWater}</button>
          <button class="btn btn-secondary" id="btn-refresh-lot">🔄 ${L.refreshLot} ($15)</button>
        </div>
      </div>

      <div class="boulder-grid">${cardsHtml}</div>

      <div class="btn-row">
        <button class="btn btn-secondary" id="btn-haggle" ${selected.haggleLocked || selected.sellerWalked ? 'disabled' : ''}>
          ${L.haggleBtn}
        </button>
        <button class="btn btn-gold btn-pulse" id="btn-buy-stone" ${selected.sellerWalked || this.save.cash < effectivePrice ? 'disabled' : ''}>
          💎 ${L.buyStone} ($${effectivePrice})
        </button>
      </div>
      ${bailoutHtml}
    `;
  }

  private renderBenchTab(): string {
    const L = this.t();
    const zh = this.save.lang === 'zh';

    if (!this.activeBoulder) {
      return `<div class="canvas-card" style="text-align:center;padding:36px 16px;">
        <div style="font-size:40px;">🪚</div>
        <div style="font-size:15px;font-weight:800;margin-top:8px;">${zh ? '切石台暂无原石' : 'Workbench Empty'}</div>
        <p style="font-size:12.5px;color:#94a3b8;">${zh ? '先去【淘原石】打灯挑一块心仪的欧泊或紫晶洞毛料吧！' : 'Head to Rough Dig, inspect a boulder with your UV torch, and bring it here to cut!'}</p>
        <button class="btn btn-gold" id="btn-jump-market">${L.tabMarket} →</button>
      </div>`;
    }

    if (this.benchStage === 'grind') {
      return `
        <div class="canvas-card">
          <div>
            <div style="font-size:14px;font-weight:900;color:#2dd4bf;">${L.step1GrindTitle}</div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">${L.step1GrindSub}</div>
          </div>
          <div class="canvas-wrap">
            <canvas id="opal-canvas"></canvas>
            <div class="canvas-overlay-top">
              <span class="overlay-tag">${L.windowsOpened}: ${this.windowsOpenedCount} / 3</span>
              <span class="overlay-tag">${this.activeBoulder.weightCarats} ct</span>
            </div>
          </div>
          <button class="btn btn-secondary" id="btn-skip-to-saw">🪚 ${zh ? '不开窗，直接盲切赌一把！' : 'Skip Windows — Blind Cut Now!'}</button>
        </div>
        <div id="grind-dynamic-panel"></div>
      `;
    }

    if (this.benchStage === 'saw') {
      return `
        <div class="canvas-card">
          <div>
            <div style="font-size:14px;font-weight:900;color:#f43f5e;">${L.step2SawTitle}</div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">${L.step2SawSub}</div>
          </div>
          <div class="canvas-wrap">
            <canvas id="opal-canvas"></canvas>
            <div class="canvas-overlay-top">
              <span class="overlay-tag">🔴 ${zh ? '拖动红线避开虚线暗裂' : 'Drag laser to skirt crack'}</span>
            </div>
          </div>
          <button class="btn btn-opal btn-pulse" id="btn-slice-now">${L.holdToSaw}</button>
        </div>
      `;
    }

    if (this.benchStage === 'polish') {
      return `
        <div class="canvas-card">
          <div>
            <div style="font-size:14px;font-weight:900;color:#fde047;">${L.step3PolishTitle}</div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">${L.step3PolishSub}</div>
          </div>
          <div class="canvas-wrap">
            <canvas id="opal-canvas"></canvas>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;">
            <span>✨ ${L.polishProgress}</span>
            <span id="polish-pct">0%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" id="polish-fill" style="width:0%"></div></div>
          <div class="btn-row">
            <button class="btn btn-secondary" id="btn-quick-buff">⚡ ${zh ? '一键快速抛光' : 'Quick Auto-Buff'}</button>
            <button class="btn btn-gold" id="btn-finish-polish" disabled>${L.finishAppraiseBtn}</button>
          </div>
        </div>
      `;
    }

    // Stage: APPRAISED!
    const spec = this.activeBoulder.trueSpecies;
    const mount = JEWELRY_SETTINGS.find((m) => m.id === this.selectedMountingId) || JEWELRY_SETTINGS[0];
    const rawVal = this.computeRawGemValue(this.activeBoulder);
    const craftFee = Math.round(rawVal * mount.craftCostRatio);
    const finalVal = this.computeFinalAppraisedValue();
    const net = finalVal - this.paidCost - craftFee;

    const mountOptionsHtml = JEWELRY_SETTINGS.map((m) => {
      const rankOk = RARITY_ORDER.indexOf(spec.rarity) >= RARITY_ORDER.indexOf(m.minRarity);
      const proLocked = (m.id === 'gold_pendant' || m.id === 'royal_tiara') && !this.save.masterPassOwned;
      const fee = Math.round(rawVal * m.craftCostRatio);
      return `<div class="mount-option ${m.id === this.selectedMountingId ? 'active' : ''}" data-mount="${m.id}" data-prolock="${proLocked}" data-rankok="${rankOk}" style="${!rankOk ? 'opacity:0.4;' : ''}">
        <div style="font-weight:800;">${m.icon} ${zh ? m.nameZh : m.nameEn} ${proLocked ? '🔒' : ''}</div>
        <div style="color:#fbbf24;margin-top:2px;">×${m.valueMultiplier} ${fee > 0 ? `(Fee $${fee})` : '(Free)'}</div>
      </div>`;
    }).join('');

    return `
      <div class="canvas-card">
        <div class="canvas-wrap" style="height:195px;">
          <canvas id="opal-canvas"></canvas>
          <div class="canvas-overlay-top">
            <span class="overlay-tag">${zh ? spec.nameZh : spec.nameEn}</span>
            <span class="overlay-tag">${this.activeBoulder.weightCarats} ct</span>
          </div>
        </div>
      </div>

      <div class="cert-card">
        <div class="cert-top">
          <div>
            <div class="cert-label">${L.certHeader}</div>
            <div style="font-size:15px;font-weight:900;margin-top:2px;">${zh ? spec.nameZh : spec.nameEn}</div>
          </div>
          <span class="grade-stamp grade-${spec.rarity}">${spec.rarity}</span>
        </div>
        <div style="font-size:11.5px;color:#94a3b8;">${zh ? spec.loreZh : spec.loreEn}</div>
        <div class="cert-metrics">
          <div class="metric-item"><span style="color:#94a3b8;">${L.bodyTone}:</span> <b>${spec.toneCode}</b></div>
          <div class="metric-item"><span style="color:#94a3b8;">${L.cutPrecision}:</span> <b>${Math.round(this.cutPrecision * 100)}% ${this.hitFracture ? '⚠️' : '✨'}</b></div>
          <div class="metric-item"><span style="color:#94a3b8;">${L.costPaid}:</span> <b>$${(this.paidCost + craftFee).toLocaleString()}</b></div>
          <div class="metric-item"><span style="color:#94a3b8;">${L.netProfit}:</span> <b style="color:${net >= 0 ? '#34d399' : '#f43f5e'};">${net >= 0 ? '+' : ''}$${net.toLocaleString()}</b></div>
        </div>

        <div style="font-size:11px;font-weight:800;color:#cbd5e1;margin-top:2px;">${L.mountTitle}</div>
        <div class="mount-grid">${mountOptionsHtml}</div>

        <div class="btn-row" style="margin-top:4px;">
          <button class="btn btn-gold" id="btn-gavel-sell">${L.auctionBtn} ($${finalVal.toLocaleString()})</button>
          ${
            spec.rarity !== 'DUD'
              ? `<button class="btn btn-emerald" id="btn-exhibit-museum">${L.museumStoreBtn}</button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  private renderMuseumTab(): string {
    const L = this.t();
    const zh = this.save.lang === 'zh';
    const maxSlots = this.save.masterPassOwned ? 12 : 4;
    const dailyTotal = this.save.museumExhibits.reduce((s, e) => s + e.dailyTicketYield, 0);

    const exhibitsHtml =
      this.save.museumExhibits.length === 0
        ? `<div style="font-size:12px;color:#94a3b8;padding:14px;text-align:center;">${L.emptyMuseum}</div>`
        : this.save.museumExhibits
            .map((ex, i) => {
              const sp = GEM_SPECIES.find((g) => g.id === ex.speciesId)!;
              return `<div class="bidder-row">
                <div>
                  <div style="font-size:13px;font-weight:800;">💎 ${zh ? sp.nameZh : sp.nameEn} <span class="grade-stamp grade-${ex.grade}" style="font-size:10px;padding:1px 6px;">${ex.grade}</span></div>
                  <div style="font-size:11px;color:#34d399;">+$${ex.dailyTicketYield}/${zh ? '天' : 'day'} • Val: $${ex.appraisedValue.toLocaleString()}</div>
                </div>
                <button class="icon-chip" data-sell-exhibit="${i}">${L.sellFromMuseum}</button>
              </div>`;
            })
            .join('');

    const codexHtml = GEM_SPECIES.map((g) => {
      const found = this.save.discoveredSpeciesIds.includes(g.id);
      return `<div class="codex-item ${found ? '' : 'undiscovered'}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:800;">${found ? (zh ? g.nameZh : g.nameEn) : '??? Unknown Specimen'}</span>
          <span class="grade-stamp grade-${g.rarity}" style="font-size:10px;padding:1px 5px;">${g.rarity}</span>
        </div>
        <div style="font-size:10.5px;color:#94a3b8;margin-top:4px;">
          ${found ? (zh ? g.loreZh : g.loreEn) : zh ? `产自第 ${g.zoneId} 矿区` : `Found in Mine Zone ${g.zoneId}`}
        </div>
      </div>`;
    }).join('');

    const rankLabel = getCollectorRank(this.save.totalStonesCut, this.save.discoveredSpeciesIds.length, L);
    return `
      <div class="canvas-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div style="font-size:13px;font-weight:900;">🏛️ ${zh ? '私人欧泊与晶洞博物馆' : 'Private Opal & Geode Hall'} (${this.save.museumExhibits.length}/${maxSlots})</div>
            <div style="font-size:11.5px;color:#34d399;">${L.museumIncomeBanner} +$${dailyTotal}/${zh ? '天' : 'day'}</div>
            <div style="margin-top:4px;"><span id="collector-rank-pill" class="overlay-tag" style="display:inline-block;">🎖️ ${rankLabel}</span></div>
          </div>
          <button class="btn btn-gold" style="flex:0 0 auto;padding:8px 12px;" id="btn-claim-tickets" ${this.save.unclaimedTickets <= 0 ? 'disabled' : ''}>
            +$${this.save.unclaimedTickets}
          </button>
        </div>
        ${exhibitsHtml}
      </div>

      <div style="font-size:13px;font-weight:900;padding:4px 2px;">📖 ${zh ? '全球欧泊与晶洞全图鉴' : 'Gemological Codex'} (${this.save.discoveredSpeciesIds.length}/${GEM_SPECIES.length})</div>
      <div class="codex-grid">${codexHtml}</div>
    `;
  }

  private renderShopTab(): string {
    const L = this.t();
    const zh = this.save.lang === 'zh';
    const items = [
      {
        key: 'torchLevel' as const,
        icon: '🔦',
        title: L.shopTorch,
        desc: L.shopTorchDesc,
        lvl: this.save.torchLevel,
        cost: this.save.torchLevel * 220
      },
      {
        key: 'sawLevel' as const,
        icon: '🪚',
        title: L.shopSaw,
        desc: L.shopSawDesc,
        lvl: this.save.sawLevel,
        cost: this.save.sawLevel * 280
      },
      {
        key: 'charmLevel' as const,
        icon: '🤠',
        title: L.shopCharm,
        desc: L.shopCharmDesc,
        lvl: this.save.charmLevel,
        cost: this.save.charmLevel * 250
      }
    ];

    return `
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${items
          .map(
            (it) => `<div class="canvas-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="font-size:14px;font-weight:900;">${it.icon} ${it.title} <span style="color:#2dd4bf;">Lv.${it.lvl}</span></div>
              <button class="btn btn-gold" style="flex:0 0 auto;padding:8px 14px;" data-upg="${it.key}" data-cost="${it.cost}" ${
              it.lvl >= 6 || this.save.cash < it.cost ? 'disabled' : ''
            }>
                ${it.lvl >= 6 ? 'MAX' : `$${it.cost}`}
              </button>
            </div>
            <div style="font-size:12px;color:#94a3b8;">${it.desc}</div>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  private renderPaywallModal(): string {
    const L = this.t();
    return `
      <div class="modal-backdrop" id="paywall-backdrop">
        <div class="modal-sheet">
          <div style="text-align:center;">
            <div style="font-size:36px;">👑💎</div>
            <div style="font-size:18px;font-weight:900;margin-top:4px;">${L.paywallTitle}</div>
            <div style="font-size:11.5px;color:#2dd4bf;font-weight:700;margin-top:3px;">${L.paywallSub}</div>
          </div>
          <div class="perk-item">🌋 ${L.paywallPerk1}</div>
          <div class="perk-item">💍 ${L.paywallPerk2}</div>
          <div class="perk-item">🏛️ ${L.paywallPerk3}</div>
          <button class="btn btn-opal" id="btn-confirm-iap" style="padding:13px;font-size:14px;">${L.unlockPriceBtn.replace('$2.99', this.proPriceDisplay)}</button>
          <div class="btn-row">
            <button class="btn btn-secondary" id="btn-restore-iap" style="font-size:11.5px;">${L.restoreBtn}</button>
            <button class="btn btn-secondary" id="btn-close-iap" style="font-size:11.5px;">${L.laterBtn}</button>
          </div>
        </div>
      </div>
    `;
  }

  private bindGlobalHandlers() {
    this.root.querySelector('#btn-lang')?.addEventListener('click', () => {
      this.save.lang = this.save.lang === 'en' ? 'zh' : 'en';
      this.persist();
      this.render();
    });

    this.root.querySelector('#btn-mute')?.addEventListener('click', () => {
      sfx.muted = !sfx.muted;
      this.render();
    });

    this.root.querySelector('#btn-pro')?.addEventListener('click', () => {
      if (!this.save.masterPassOwned) {
        this.paywallOpen = true;
        this.render();
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.tab as ActiveTab;
        if (next) {
          this.tab = next;
          this.render();
        }
      });
    });

    // Paywall buttons
    this.root.querySelector('#btn-close-iap')?.addEventListener('click', () => {
      this.paywallOpen = false;
      this.render();
    });

    this.root.querySelector('#btn-confirm-iap')?.addEventListener('click', async () => {
      const res = await BillingService.purchaseMasterPass();
      if (res.ok) {
        this.save.masterPassOwned = true;
        for (const z of [3, 4, 5]) {
          if (!this.save.unlockedZones.includes(z)) this.save.unlockedZones.push(z);
        }
        this.paywallOpen = false;
        sfx.playSparkleChime('jackpot');
        await this.persist();
        this.render();
        this.showToast(res.message);
      } else if (res.message) {
        this.showToast(res.message);
      }
    });

    this.root.querySelector('#btn-restore-iap')?.addEventListener('click', async () => {
      const L = this.t();
      const res = await BillingService.restorePurchases(this.save.masterPassOwned);
      if (res.restored) {
        this.save.masterPassOwned = true;
        for (const z of [3, 4, 5]) {
          if (!this.save.unlockedZones.includes(z)) this.save.unlockedZones.push(z);
        }
        this.paywallOpen = false;
        await this.persist();
        this.render();
        this.showToast(L.restoreToast);
      } else {
        this.showToast(res.message || L.noRestoreToast);
      }
    });
  }

  private bindTabSpecificHandlers() {
    const L = this.t();
    const zh = this.save.lang === 'zh';

    if (this.tab === 'market') {
      this.root.querySelectorAll<HTMLButtonElement>('.zone-pill').forEach((zp) => {
        zp.addEventListener('click', () => {
          const zid = Number(zp.dataset.zone);
          this.currentZoneId = zid;
          this.marketLot = generateMarketBoulders(zid, this.save.torchLevel);
          this.selectedMarketIdx = 0;
          this.render();
        });
      });

      this.root.querySelector('#btn-daily-bonus')?.addEventListener('click', () => {
        if ((this.save.lastBonusDay || 0) >= this.save.day) return;
        this.save.lastBonusDay = this.save.day;
        this.save.cash += 60;
        sfx.playSparkleChime('high');
        this.persist();
        this.render();
        this.showToast(L.dailyBonusToast);
      });

      this.root.querySelector('#btn-unlock-pro-zone')?.addEventListener('click', () => {
        this.paywallOpen = true;
        this.render();
      });

      this.root.querySelector('#btn-unlock-cash-zone')?.addEventListener('click', () => {
        const zone = MINE_ZONES.find((z) => z.id === this.currentZoneId)!;
        if (this.save.cash >= zone.unlockCashRequired) {
          this.save.cash -= zone.unlockCashRequired;
          this.save.unlockedZones.push(zone.id);
          sfx.playSparkleChime('high');
          this.persist();
          this.render();
        }
      });

      const selected = this.marketLot[this.selectedMarketIdx];
      if (selected && this.root.querySelector('#opal-canvas')) {
        this.mountCanvas('inspect', selected);
        if (this.workbenchCanvas) {
          this.workbenchCanvas.onWetSprayed = (hint) => {
            const sprayBtn = this.root.querySelector<HTMLButtonElement>('#btn-spray');
            if (sprayBtn) {
              sprayBtn.innerHTML = zh ? '💦 已冲刷显色（再喷一次）' : '💦 Washed & Wet (Spray Again)';
              sprayBtn.style.borderColor = '#38bdf8';
              sprayBtn.style.color = '#7dd3fc';
            }
            if (hint === 'strong') {
              this.showToast(
                zh
                  ? '💦 浮土冲净！表皮浮现强烈彩虹矿脉（可能大涨，也小心皮薄假象）！'
                  : '💦 Clay washed off! Vivid color bar exposed on the seam!'
              );
            } else if (hint === 'faint') {
              this.showToast(
                zh
                  ? '💦 浮土冲净！隐约可见微弱矿线，快拖动紫光手电找发光核心！'
                  : '💦 Clay washed off! Faint mineral trace — sweep UV Torch to locate the core!'
              );
            } else {
              this.showToast(
                zh
                  ? '💦 浮土冲净！表皮乌黑无色带——要么是废石，要么是深藏不露的黑马！'
                  : '💦 Washed clean! Zero surface seam — barren potch or a deep hidden monster!'
              );
            }
          };
        }
      }

      this.root.querySelectorAll<HTMLElement>('.boulder-card').forEach((card) => {
        card.addEventListener('click', () => {
          this.selectedMarketIdx = Number(card.dataset.bidx);
          this.render();
        });
      });

      this.root.querySelector('#btn-spray')?.addEventListener('click', () => {
        this.workbenchCanvas?.sprayWater();
      });

      this.root.querySelector('#btn-refresh-lot')?.addEventListener('click', () => {
        if (this.save.cash < 15) return;
        this.save.cash -= 15;
        this.marketLot = generateMarketBoulders(this.currentZoneId, this.save.torchLevel);
        this.selectedMarketIdx = 0;
        this.persist();
        this.render();
      });

      this.root.querySelector('#btn-haggle')?.addEventListener('click', () => {
        if (!selected || selected.haggleLocked) return;
        selected.haggleLocked = true;
        const winChance = Math.min(0.86, 0.55 + (this.save.charmLevel - 1) * 0.08);
        if (Math.random() < winChance) {
          selected.haggledPrice = Math.max(15, Math.round(selected.askingPrice * 0.78));
          sfx.playSparkleChime('high');
          this.render();
          this.showToast(`🤝 ${L.haggleSuccess} ($${selected.haggledPrice})`);
        } else {
          selected.sellerWalked = true;
          sfx.playSparkleChime('low');
          this.render();
          this.showToast(`😤 ${L.haggleWalked}`);
        }
      });

      this.root.querySelector('#btn-buy-stone')?.addEventListener('click', () => {
        if (!selected) return;
        const cost = selected.haggledPrice ?? selected.askingPrice;
        if (this.save.cash < cost) return;
        this.save.cash -= cost;
        this.paidCost = cost;
        this.activeBoulder = selected;
        this.benchStage = 'grind';
        this.windowsOpenedCount = 0;
        this.liveOffers = [];
        this.selectedMountingId = 'loose';
        sfx.playGavel();
        this.tab = 'bench';
        this.persist();
        this.render();
        this.showToast(
          zh
            ? '🪨 原石已送上切石台！按住鼠标在石头上来回拖动，磨开天窗看颜色'
            : '🪨 Rough is on the bench! Hold & drag on the rock to grind a peek window'
        );
      });

      this.root.querySelector('#btn-bailout')?.addEventListener('click', () => {
        this.save.cash += 90;
        this.advanceDayAndTickets();
        if (!this.marketLot.some((b) => !b.sellerWalked)) {
          this.marketLot = generateMarketBoulders(this.currentZoneId, this.save.torchLevel);
          this.selectedMarketIdx = 0;
        }
        sfx.playSparkleChime('high');
        this.persist();
        this.render();
      });
    } else if (this.tab === 'bench') {
      this.root.querySelector('#btn-jump-market')?.addEventListener('click', () => {
        this.tab = 'market';
        this.render();
      });

      if (!this.activeBoulder) return;
      this.mountCanvas(this.benchStage, this.activeBoulder);

      if (this.benchStage === 'grind') {
        this.syncGrindControls();
        this.root.querySelector('#btn-skip-to-saw')?.addEventListener('click', () => {
          this.benchStage = 'saw';
          this.persist();
          this.render();
        });
      } else if (this.benchStage === 'saw') {
        this.root.querySelector('#btn-slice-now')?.addEventListener('click', (e) => {
          (e.currentTarget as HTMLButtonElement).disabled = true;
          if (!this.workbenchCanvas) return;
          const score = this.workbenchCanvas.computeCutScore(this.save.sawLevel);
          this.cutPrecision = score.precision;
          this.hitFracture = score.hitFracture;
          this.workbenchCanvas.triggerSawSlice(() => {
            this.benchStage = 'polish';
            this.save.totalStonesCut += 1;
            const sid = this.activeBoulder!.trueSpecies.id;
            if (!this.save.discoveredSpeciesIds.includes(sid)) {
              this.save.discoveredSpeciesIds.push(sid);
            }
            this.persist();
            this.render();
          });
        });
      } else if (this.benchStage === 'polish') {
        this.root.querySelector('#btn-quick-buff')?.addEventListener('click', () => {
          if (!this.workbenchCanvas) return;
          this.workbenchCanvas.polishAmount = 100;
          sfx.playSparkleChime('high');
          this.benchStage = 'appraised';
          this.persist();
          this.render();
        });

        this.root.querySelector('#btn-finish-polish')?.addEventListener('click', () => {
          this.benchStage = 'appraised';
          sfx.playSparkleChime('high');
          this.persist();
          this.render();
        });
      } else if (this.benchStage === 'appraised') {
        this.root.querySelectorAll<HTMLElement>('.mount-option').forEach((opt) => {
          opt.addEventListener('click', () => {
            if (opt.dataset.rankok !== 'true') return;
            if (opt.dataset.prolock === 'true') {
              this.paywallOpen = true;
              this.render();
              return;
            }
            this.selectedMountingId = opt.dataset.mount || 'loose';
            this.render();
          });
        });

        this.root.querySelector('#btn-gavel-sell')?.addEventListener('click', () => {
          if (!this.activeBoulder) return;
          const mount = JEWELRY_SETTINGS.find((m) => m.id === this.selectedMountingId)!;
          const fee = Math.round(this.computeRawGemValue(this.activeBoulder) * mount.craftCostRatio);
          const hammerPrice = this.computeFinalAppraisedValue();
          const net = hammerPrice - this.paidCost - fee;

          this.save.cash = Math.max(0, this.save.cash - fee + hammerPrice);
          this.save.profitStreak = net >= 0 ? this.save.profitStreak + 1 : 0;
          if (hammerPrice > this.save.bestSingleSale) this.save.bestSingleSale = hammerPrice;
          this.advanceDayAndTickets();
          sfx.playGavel();

          this.activeBoulder = null;
          this.tab = 'market';
          this.marketLot = generateMarketBoulders(this.currentZoneId, this.save.torchLevel);
          this.selectedMarketIdx = 0;
          this.persist();
          this.render();
          this.showToast(
            zh
              ? `🔨 落槌成交 $${hammerPrice.toLocaleString()}！（本单净利 ${net >= 0 ? '+' : ''}$${net.toLocaleString()}）`
              : `🔨 SOLD at Gavel for $${hammerPrice.toLocaleString()}! (Net ${net >= 0 ? '+' : ''}$${net.toLocaleString()})`
          );
        });

        this.root.querySelector('#btn-exhibit-museum')?.addEventListener('click', () => {
          if (!this.activeBoulder) return;
          const mount =
            JEWELRY_SETTINGS.find((m) => m.id === this.selectedMountingId) || JEWELRY_SETTINGS[0];
          const fee = Math.round(this.computeRawGemValue(this.activeBoulder) * mount.craftCostRatio);
          if (fee > 0 && this.save.cash < fee) {
            this.showToast(
              zh
                ? '现金不足以支付镶嵌工费，请改选免费裸石戒面或直接拍卖变现！'
                : 'Not enough cash for mounting fee — select Loose Cabochon (Free) or auction directly!'
            );
            return;
          }
          const maxSlots = this.save.masterPassOwned ? 12 : 4;
          if (this.save.museumExhibits.length >= maxSlots) {
            if (!this.save.masterPassOwned) {
              this.paywallOpen = true;
              this.render();
            } else {
              this.showToast(zh ? '展柜已满，请先撤展旧藏品！' : 'Museum hall full — auction an older piece first!');
            }
            return;
          }
          if (fee > 0) {
            this.save.cash -= fee;
          }
          const val = this.computeFinalAppraisedValue();
          const yieldPerDay = Math.max(12, Math.round(val * 0.085));
          this.save.museumExhibits.push({
            uid: this.activeBoulder.uid,
            speciesId: this.activeBoulder.trueSpecies.id,
            grade: this.activeBoulder.trueSpecies.rarity,
            appraisedValue: val,
            dailyTicketYield: yieldPerDay,
            mountingId: this.selectedMountingId,
            acquiredDay: this.save.day
          });
          this.advanceDayAndTickets();
          sfx.playSparkleChime('jackpot');
          this.activeBoulder = null;
          this.tab = 'museum';
          this.marketLot = generateMarketBoulders(this.currentZoneId, this.save.torchLevel);
          this.persist();
          this.render();
        });
      }
    } else if (this.tab === 'museum') {
      this.root.querySelector('#btn-claim-tickets')?.addEventListener('click', () => {
        const amt = this.save.unclaimedTickets;
        if (amt <= 0) return;
        this.save.cash += amt;
        this.save.unclaimedTickets = 0;
        sfx.playSparkleChime('high');
        this.persist();
        this.render();
      });

      this.root.querySelectorAll<HTMLButtonElement>('[data-sell-exhibit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.sellExhibit);
          const item = this.save.museumExhibits[idx];
          if (!item) return;
          this.save.cash += item.appraisedValue;
          this.save.museumExhibits.splice(idx, 1);
          sfx.playGavel();
          this.persist();
          this.render();
        });
      });
    } else if (this.tab === 'shop') {
      this.root.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.upg as 'torchLevel' | 'sawLevel' | 'charmLevel';
          const cost = Number(btn.dataset.cost);
          if (this.save.cash < cost) return;
          this.save.cash -= cost;
          this.save[key] += 1;
          sfx.playSparkleChime('high');
          this.persist();
          this.render();
        });
      });
    }
  }
}

new OpalRushApp(document.getElementById('app')!);
