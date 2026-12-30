/**
 * Pure inventory, purchase transaction, and cosmetic equip manager (Phase 06).
 * Prevents duplicate purchases, negative balances, rapid double-deductions,
 * and equipping locked/invalid items.
 */

import {
  COSMETIC_CATALOG,
  DEFAULT_BACKGROUND_ID,
  DEFAULT_BLADE_ID,
  getCosmeticById,
  getDefaultOwnedItemIds,
  isValidBackgroundId,
  isValidBladeId,
  type BackgroundId,
  type BladeId,
  type CosmeticCategory,
  type CosmeticItemId,
} from './cosmeticCatalog';
import { debitCoins, normalizeCoinBalance } from './economy';

export interface InventoryState {
  coins: number;
  ownedItemIds: CosmeticItemId[];
  equippedBladeId: BladeId;
  equippedBackgroundId: BackgroundId;
}

export function normalizeInventory(raw: {
  coins?: unknown;
  ownedItemIds?: unknown;
  equippedBladeId?: unknown;
  equippedBackgroundId?: unknown;
}): InventoryState {
  const defaults = getDefaultOwnedItemIds();
  const ownedSet = new Set<CosmeticItemId>(defaults);

  if (Array.isArray(raw.ownedItemIds)) {
    for (const candidate of raw.ownedItemIds) {
      if (typeof candidate === 'string') {
        const item = getCosmeticById(candidate);
        if (item) ownedSet.add(item.id);
      }
    }
  }

  const equippedBladeId: BladeId =
    isValidBladeId(raw.equippedBladeId) && ownedSet.has(raw.equippedBladeId)
      ? raw.equippedBladeId
      : DEFAULT_BLADE_ID;

  const equippedBackgroundId: BackgroundId =
    isValidBackgroundId(raw.equippedBackgroundId) && ownedSet.has(raw.equippedBackgroundId)
      ? raw.equippedBackgroundId
      : DEFAULT_BACKGROUND_ID;

  return {
    coins: normalizeCoinBalance(raw.coins),
    ownedItemIds: Array.from(ownedSet),
    equippedBladeId,
    equippedBackgroundId,
  };
}

export function ownsItem(inventory: InventoryState, itemId: string): boolean {
  return inventory.ownedItemIds.includes(itemId as CosmeticItemId);
}

export interface PurchaseResult {
  ok: boolean;
  state: InventoryState;
  itemId: string;
  pricePaid: number;
  error?: 'invalid-item' | 'already-owned' | 'insufficient-coins';
}

export function purchaseCosmetic(
  inventory: InventoryState,
  itemId: string
): PurchaseResult {
  const safe = normalizeInventory(inventory);
  const item = getCosmeticById(itemId);
  if (!item) {
    return { ok: false, state: safe, itemId, pricePaid: 0, error: 'invalid-item' };
  }
  if (ownsItem(safe, item.id)) {
    return { ok: false, state: safe, itemId: item.id, pricePaid: 0, error: 'already-owned' };
  }
  const debit = debitCoins(safe.coins, item.price);
  if (!debit.ok) {
    return {
      ok: false,
      state: safe,
      itemId: item.id,
      pricePaid: 0,
      error: 'insufficient-coins',
    };
  }

  return {
    ok: true,
    state: {
      ...safe,
      coins: debit.balance,
      ownedItemIds: [...safe.ownedItemIds, item.id],
    },
    itemId: item.id,
    pricePaid: debit.debited,
  };
}

export interface EquipResult {
  ok: boolean;
  state: InventoryState;
  itemId: string;
  error?: 'invalid-item' | 'not-owned';
}

export function equipCosmetic(
  inventory: InventoryState,
  itemId: string
): EquipResult {
  const safe = normalizeInventory(inventory);
  const item = getCosmeticById(itemId);
  if (!item) {
    return { ok: false, state: safe, itemId, error: 'invalid-item' };
  }
  if (!ownsItem(safe, item.id)) {
    return { ok: false, state: safe, itemId: item.id, error: 'not-owned' };
  }

  if (item.category === 'blade') {
    return {
      ok: true,
      state: { ...safe, equippedBladeId: item.id as BladeId },
      itemId: item.id,
    };
  }
  return {
    ok: true,
    state: { ...safe, equippedBackgroundId: item.id as BackgroundId },
    itemId: item.id,
  };
}

export function getCollectionProgress(
  inventory: InventoryState,
  category?: CosmeticCategory
): { owned: number; total: number; percent: number } {
  const items = category
    ? COSMETIC_CATALOG.filter((item) => item.category === category)
    : COSMETIC_CATALOG;
  const ownedSet = new Set(inventory.ownedItemIds);
  const owned = items.filter((item) => ownedSet.has(item.id)).length;
  const total = items.length;
  return {
    owned,
    total,
    percent: total > 0 ? Math.round((owned / total) * 100) : 100,
  };
}
