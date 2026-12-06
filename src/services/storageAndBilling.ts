import { Preferences } from '@capacitor/preferences';
import { Lang } from '../i18n/locales';
import { RarityTier } from '../data/gems';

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
  bestSingleSale: 0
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

/**
 * Store-compliant Non-Consumable IAP Service ("Master Lapidary Pass" - $2.99)
 * Ready to bind RevenueCat (`Purchases.purchasePackage`) or `cordova-plugin-purchase`
 * when Google Play / App Store merchant keys are configured.
 */
export const BillingService = {
  productId: 'com.luckstone.opalrush.master_pass',
  priceDisplay: '$2.99',

  async purchaseMasterPass(): Promise<{ ok: boolean; message: string }> {
    // Check if native StoreKit / Google Play Billing bridge is injected on window
    const win = window as unknown as {
      OpalNativeBilling?: { purchase: (sku: string) => Promise<boolean> };
    };
    if (win.OpalNativeBilling) {
      const success = await win.OpalNativeBilling.purchase(this.productId);
      return {
        ok: success,
        message: success ? 'Master Lapidary Pass Unlocked!' : 'Purchase cancelled.'
      };
    }

    // Local / Web Preview Sandbox confirmation
    await new Promise((r) => setTimeout(r, 450));
    return {
      ok: true,
      message: 'Master Lapidary Pass Unlocked (Sandbox Preview Mode)!'
    };
  },

  async restorePurchases(currentOwned: boolean): Promise<{ restored: boolean }> {
    const win = window as unknown as {
      OpalNativeBilling?: { restore: () => Promise<boolean> };
    };
    if (win.OpalNativeBilling) {
      const ok = await win.OpalNativeBilling.restore();
      return { restored: ok };
    }
    await new Promise((r) => setTimeout(r, 350));
    return { restored: currentOwned };
  }
};
