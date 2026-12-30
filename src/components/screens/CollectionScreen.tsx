import React, { useMemo, useState } from 'react';
import { Check, Palette, Sparkles } from 'lucide-react';
import { getBackgroundPreviewUrl } from '../../game/backgroundRenderer';
import {
  BACKGROUND_CATALOG,
  BLADE_CATALOG,
  RARITY_COLORS,
  RARITY_LABELS,
  type BackgroundId,
  type BladeId,
  type CosmeticItem,
} from '../../game/cosmeticCatalog';
import { getCollectionProgress, type InventoryState } from '../../game/inventory';
import { CoinBadge, GameButton, GamePanel, ScreenHeader, ScreenTransition } from '../ui';

interface CollectionScreenProps {
  inventory: InventoryState;
  woodImage: HTMLImageElement | null;
  woodLoaded: boolean;
  onEquip: (item: CosmeticItem) => { ok: boolean; error?: string };
  onOpenShop: () => void;
  onBack: () => void;
}

export const CollectionScreen: React.FC<CollectionScreenProps> = ({
  inventory,
  woodImage,
  woodLoaded,
  onEquip,
  onOpenShop,
  onBack,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const ownedSet = useMemo(() => new Set(inventory.ownedItemIds), [inventory.ownedItemIds]);

  const totalProgress = getCollectionProgress(inventory);
  const ownedBlades = BLADE_CATALOG.filter((item) => ownedSet.has(item.id));
  const ownedBackgrounds = BACKGROUND_CATALOG.filter((item) => ownedSet.has(item.id));

  const handleEquip = (item: CosmeticItem) => {
    const res = onEquip(item);
    if (res.ok) setFeedback(`Equipped ${item.name}.`);
    else setFeedback(res.error ?? 'Unable to equip item.');
  };

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader
        title="Collection"
        onBack={onBack}
        backLabel="Back to main menu"
        rightSlot={<CoinBadge coins={inventory.coins} size="sm" />}
      />

      <div className="flex-1 fsr-scroll flex flex-col gap-3.5 pt-1 pb-4 max-w-[460px] w-full mx-auto">
        {/* Completion summary */}
        <GamePanel className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#ffbd42]">
              Collection Progress
            </span>
            <span className="text-sm font-extrabold tabular-nums text-[#fff0d6]">
              {totalProgress.owned} / {totalProgress.total}{' '}
              <span className="text-[#a8d94a]">({totalProgress.percent}%)</span>
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#1a100a] overflow-hidden border border-[#fff0d6]/12">
            <div
              className="h-full rounded-full bg-[#a8d94a] transition-[width] duration-300"
              style={{ width: `${totalProgress.percent}%` }}
            />
          </div>
          {feedback && (
            <p className="text-xs font-bold text-[#a8d94a]" role="status">
              {feedback}
            </p>
          )}
        </GamePanel>

        {/* Owned Blades */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.1em] text-[#fff0d6]/78 px-1">
            <Sparkles className="w-3.5 h-3.5 text-[#ffbd42]" aria-hidden="true" />
            <span>Owned Blades ({ownedBlades.length}/{BLADE_CATALOG.length})</span>
          </div>
          <div className="flex flex-col gap-2">
            {ownedBlades.map((item) => {
              const active = item.id === (inventory.equippedBladeId as BladeId);
              return (
                <div
                  key={item.id}
                  className="tropical-card rounded-[14px] p-3 flex items-center gap-3"
                >
                  <div className="w-16 h-11 rounded-[10px] bg-[#1a100b] border border-[#fff0d6]/14 flex items-center justify-center shrink-0 overflow-hidden">
                    <div
                      className="w-[82%] h-[8px] rounded-full -rotate-12"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${item.previewColors[0]}, ${item.previewColors[1]}, ${item.previewColors[2]})`,
                        boxShadow: `0 0 10px ${item.previewColors[1]}`,
                      }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-[#fff0d6] truncate">
                      {item.name}
                    </div>
                    <div
                      className="text-[10px] font-bold uppercase tracking-[0.08em]"
                      style={{ color: RARITY_COLORS[item.rarity] }}
                    >
                      {RARITY_LABELS[item.rarity]}
                    </div>
                  </div>
                  {active ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#a8d94a] px-2.5">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <GameButton
                      variant="secondary"
                      size="sm"
                      onClick={() => handleEquip(item)}
                    >
                      Equip
                    </GameButton>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Owned Backgrounds */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.1em] text-[#fff0d6]/78 px-1">
            <Palette className="w-3.5 h-3.5 text-[#a8d94a]" aria-hidden="true" />
            <span>
              Owned Backgrounds ({ownedBackgrounds.length}/{BACKGROUND_CATALOG.length})
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {ownedBackgrounds.map((item) => {
              const active = item.id === (inventory.equippedBackgroundId as BackgroundId);
              const thumb = getBackgroundPreviewUrl(
                item.id as BackgroundId,
                woodImage,
                woodLoaded
              );
              return (
                <div
                  key={item.id}
                  className="tropical-card rounded-[14px] p-3 flex items-center gap-3"
                >
                  <div className="w-16 h-11 rounded-[10px] border border-[#fff0d6]/14 overflow-hidden shrink-0">
                    {thumb ? (
                      <img src={thumb} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <div
                        className="w-full h-full"
                        style={{
                          background: `linear-gradient(180deg, ${item.previewColors[0]}, ${item.previewColors[1]})`,
                        }}
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-[#fff0d6] truncate">
                      {item.name}
                    </div>
                    <div
                      className="text-[10px] font-bold uppercase tracking-[0.08em]"
                      style={{ color: RARITY_COLORS[item.rarity] }}
                    >
                      {RARITY_LABELS[item.rarity]}
                    </div>
                  </div>
                  {active ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#a8d94a] px-2.5">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <GameButton
                      variant="secondary"
                      size="sm"
                      onClick={() => handleEquip(item)}
                    >
                      Equip
                    </GameButton>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <GameButton variant="primary" size="md" fullWidth onClick={onOpenShop}>
          Visit Shop
        </GameButton>
      </div>
    </ScreenTransition>
  );
};
