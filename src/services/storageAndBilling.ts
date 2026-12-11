import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Lang } from '../i18n/locales';
import { RarityTier, RoughBoulder } from '../data/gems';
import type { BenchStage } from '../render/opalCanvas';

export interface ActiveBenchSession {
  boulder: RoughBoulder;
  paidCost: number;
  benchStage: BenchStage;
}

export interface MuseumExhibit {
  uid: string;
  speciesId: string;
  grade: RarityTier;
  appraisedValue: number;
  dailyTicketYield: number;
  mountingId: string;
  acquiredDay: number;
}

export interface PlayerSaveState {
  cash: number;
  day: number;
  profitStreak: number;
  unlockedZones: number[];
  masterPassOwned: boolean;
  lang: Lang;
  torchLevel: number;
  sawLevel: number;
  charmLevel: number;
  discoveredSpeciesIds: string[];
  museumExhibits: MuseumExhibit[];
  unclaimedTickets: number;
  totalStonesCut: number;
  bestSingleSale: number;
  lastBonusDay?: number;
  activeSession?: ActiveBenchSession | null;
}

const SAVE_KEY = 'opal_rush_save_v1';

export const DEFAULT_SAVE: PlayerSaveState = {
  cash: 320,
  day: 1,
  profitStreak: 0,
  unlockedZones: [1],
  masterPassOwned: false,
  lang: 'en', // Overseas store default! One-tap EN/中文 toggle in top bar
  torchLevel: 1,
  sawLevel: 1,
  charmLevel: 1,
  discoveredSpeciesIds: [],
  museumExhibits: [],
  unclaimedTickets: 0,
  totalStonesCut: 0,
  bestSingleSale: 0,
  lastBonusDay: 0,
  activeSession: null
};

export async function loadGameState(): Promise<PlayerSaveState> {
  try {
    const { value } = await Preferences.get({ key: SAVE_KEY });
    if (value) {
      return { ...DEFAULT_SAVE, ...JSON.parse(value) };
    }
  } catch {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      try {
        return { ...DEFAULT_SAVE, ...JSON.parse(raw) };
      } catch {
        // ignore corrupt local data
      }
    }
  }
  return { ...DEFAULT_SAVE };
}

export async function saveGameState(state: PlayerSaveState): Promise<void> {
  const serialized = JSON.stringify(state);
  try {
    await Preferences.set({ key: SAVE_KEY, value: serialized });
  } catch {
    // Web fallback
  }
  try {
    localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

interface StoreKitNativePlugin {
  getProduct(options: { productId: string }): Promise<{
    available: boolean;
    id: string;
    displayName?: string;
    description?: string;
    displayPrice?: string;
  }>;
  purchase(options: {
    productId: string;
  }): Promise<{ status: 'purchased' | 'cancelled' | 'pending'; productId?: string; transactionId?: string }>;
  restorePurchases(): Promise<{ entitledProductIds: string[] }>;
  getEntitlements(): Promise<{ entitledProductIds: string[] }>;
  addListener(
    eventName: 'entitlementUpdated',
    listenerFunc: (data: { entitledProductIds: string[] }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const StoreKit = registerPlugin<StoreKitNativePlugin>('StoreKit');

function isNativeIos(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  } catch {
    return false;
  }
}

function isQaMock(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('qa') === '1';
}

/**
 * StoreKit 2 Non-Consumable IAP Service ("Master Lapidary Pass" - $2.99)
 */
export const BillingService = {
  productId: 'com.luckstone.opalrush.master_pass',
  priceDisplay: '$2.99',

  async fetchProduct(): Promise<{ available: boolean; id: string; displayPrice: string }> {
    if (isNativeIos()) {
      try {
        const info = await StoreKit.getProduct({ productId: this.productId });
        return {
          available: Boolean(info.available),
          id: info.id || this.productId,
          displayPrice: info.displayPrice || this.priceDisplay
        };
      } catch {
        return { available: false, id: this.productId, displayPrice: this.priceDisplay };
      }
    }
    return {
      available: isQaMock(),
      id: this.productId,
      displayPrice: this.priceDisplay
    };
  },

  async checkEntitlement(): Promise<boolean> {
    if (isNativeIos()) {
      try {
        const res = await StoreKit.getEntitlements();
        return Array.isArray(res.entitledProductIds) && res.entitledProductIds.includes(this.productId);
      } catch {
        return false;
      }
    }
    return false;
  },

  listenEntitlementUpdates(cb: (owned: boolean) => void): void {
    if (!isNativeIos()) return;
    void StoreKit.addListener('entitlementUpdated', (data) => {
      if (Array.isArray(data.entitledProductIds) && data.entitledProductIds.includes(this.productId)) {
        cb(true);
      }
    }).catch(() => undefined);
  },

  async purchaseMasterPass(): Promise<{ ok: boolean; message: string }> {
    if (isNativeIos()) {
      try {
        const res = await StoreKit.purchase({ productId: this.productId });
        if (res.status === 'purchased') {
          return { ok: true, message: 'Master Lapidary Pass Unlocked!' };
        }
        if (res.status === 'pending') {
          return { ok: false, message: 'Purchase pending approval.' };
        }
        return { ok: false, message: '' };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : String(e) };
      }
    }

    if (isQaMock()) {
      return {
        ok: true,
        message: 'Master Lapidary Pass Unlocked (QA Mock)!'
      };
    }

    return {
      ok: false,
      message: 'Purchases are available in the iOS App Store app.'
    };
  },

  async restorePurchases(currentOwned: boolean): Promise<{ restored: boolean; message?: string }> {
    if (isNativeIos()) {
      try {
        const res = await StoreKit.restorePurchases();
        const ok = Array.isArray(res.entitledProductIds) && res.entitledProductIds.includes(this.productId);
        return { restored: ok };
      } catch (e) {
        return { restored: false, message: e instanceof Error ? e.message : String(e) };
      }
    }
    if (isQaMock()) {
      return { restored: true };
    }
    return { restored: currentOwned };
  }
};
