import React, { useMemo, useState } from 'react';
import { Check, Coins, Lock, Palette, Sparkles } from 'lucide-react';
import { getBackgroundPreviewUrl } from '../../game/backgroundRenderer';
import {
  BACKGROUND_CATALOG,
  BLADE_CATALOG,
  RARITY_COLORS,
  RARITY_LABELS,
  type BackgroundId,
  type BladeId,
  type CosmeticCategory,
  type CosmeticItem,
} from '../../game/cosmeticCatalog';
import {
  BladePreviewCanvas,
  CoinBadge,
  ConfirmDialog,
  GameButton,
  GamePanel,
  ScreenHeader,
  ScreenTransition,
} from '../ui';

interface ShopScreenProps {
  coins: number;
  ownedItemIds: string[];
  equippedBladeId: BladeId;
  equippedBackgroundId: BackgroundId;
  reducedMotion: boolean;
  woodImage: HTMLImageElement | null;
  woodLoaded: boolean;
  onBuy: (item: CosmeticItem) => { ok: boolean; error?: string };
  onEquip: (item: CosmeticItem) => { ok: boolean; error?: string };
  onBack: () => void;
  initialTab?: CosmeticCategory;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  coins,
  ownedItemIds,
  equippedBladeId,
  equippedBackgroundId,
  reducedMotion,
  woodImage,
  woodLoaded,
  onBuy,
  onEquip,
  onBack,
  initialTab = 'blade',
}) => {
  const [tab, setTab] = useState<CosmeticCategory>(initialTab);
  const [selectedId, setSelectedId] = useState<string>(
    initialTab === 'blade' ? equippedBladeId : equippedBackgroundId
  );
  const [confirmItem, setConfirmItem] = useState<CosmeticItem | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const items = tab === 'blade' ? BLADE_CATALOG : BACKGROUND_CATALOG;
  const ownedSet = useMemo(() => new Set(ownedItemIds), [ownedItemIds]);

  const selectedItem =
    items.find((item) => item.id === selectedId) ??
    items.find((item) =>
      tab === 'blade' ? item.id === equippedBladeId : item.id === equippedBackgroundId
    ) ??
    items[0];

  const isOwned = ownedSet.has(selectedItem.id);
  const isEquipped =
    tab === 'blade'
      ? selectedItem.id === equippedBladeId
      : selectedItem.id === equippedBackgroundId;
  const canAfford = coins >= selectedItem.price;

  const handleTabChange = (nextTab: CosmeticCategory) => {
    setTab(nextTab);
    setFeedback(null);
    setSelectedId(nextTab === 'blade' ? equippedBladeId : equippedBackgroundId);
  };

  const handleConfirmPurchase = () => {
    if (!confirmItem || busy) return;
    setBusy(true);
    const res = onBuy(confirmItem);
    setConfirmItem(null);
    setBusy(false);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: `Unlocked ${confirmItem.name}!` });
    } else {
      setFeedback({ kind: 'error', text: res.error ?? 'Purchase could not be completed.' });
    }
  };

  const handleEquipSelected = () => {
    if (busy || !isOwned || isEquipped) return;
    setBusy(true);
    const res = onEquip(selectedItem);
    setBusy(false);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: `Equipped ${selectedItem.name}.` });
    } else {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not equip item.' });
    }
  };

  const selectedBgPreview =
    tab === 'background'
      ? getBackgroundPreviewUrl(selectedItem.id as BackgroundId, woodImage, woodLoaded, 360, 148)
      : '';

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader
        title="Shop"
        onBack={onBack}
        backLabel="Back to main menu"
        rightSlot={<CoinBadge coins={coins} size="sm" />}
      />

      <div className="flex-1 fsr-scroll flex flex-col gap-3 pt-1 pb-4 max-w-[460px] w-full mx-auto">
        {/* Category tabs */}
        <div
          role="tablist"
          aria-label="Shop categories"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-[14px] bg-[#2c1c14] border border-[#fff0d6]/14"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'blade'}
            data-shop-tab="blade"
            onClick={() => handleTabChange('blade')}
            className={`fsr-btn min-h-[42px] px-3 rounded-[10px] inline-flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.06em] cursor-pointer ${
              tab === 'blade'
                ? 'bg-[#ffbd42] text-[#211207] shadow-[0_2px_0_#9b5a08]'
                : 'text-[#fff0d6]/74 hover:text-[#fff0d6]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Blades</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'background'}
            data-shop-tab="background"
            onClick={() => handleTabChange('background')}
            className={`fsr-btn min-h-[42px] px-3 rounded-[10px] inline-flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.06em] cursor-pointer ${
              tab === 'background'
                ? 'bg-[#ffbd42] text-[#211207] shadow-[0_2px_0_#9b5a08]'
                : 'text-[#fff0d6]/74 hover:text-[#fff0d6]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Backgrounds</span>
          </button>
        </div>

        {/* Selected item live preview panel */}
        <GamePanel className="flex flex-col gap-2.5 p-3.5">
          {tab === 'blade' ? (
            <BladePreviewCanvas
              bladeId={selectedItem.id as BladeId}
              reducedMotion={reducedMotion}
            />
          ) : (
            <div className="relative rounded-[14px] overflow-hidden border border-[#fff0d6]/16 h-[132px]">
              {selectedBgPreview ? (
                <img
                  src={selectedBgPreview}
                  alt={`${selectedItem.name} backdrop preview`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full"
                  style={{
                    background: `linear-gradient(180deg, ${selectedItem.previewColors[0]}, ${selectedItem.previewColors[1]}, ${selectedItem.previewColors[2]})`,
                  }}
                />
              )}
              <span className="pointer-events-none absolute bottom-1.5 right-2.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#fff0d6]/74 hud-text-shadow">
                Cosmetic Backdrop
              </span>
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  className="text-xl font-extrabold text-[#fff0d6] leading-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {selectedItem.name}
                </h2>
                <span
                  className="text-[10px] font-extrabold uppercase tracking-[0.1em]"
                  style={{ color: RARITY_COLORS[selectedItem.rarity] }}
                >
                  {RARITY_LABELS[selectedItem.rarity]}
                </span>
              </div>
              <p className="text-xs text-[#fff0d6]/72 mt-0.5 leading-snug">
                {selectedItem.description}
              </p>
            </div>
            <div className="shrink-0 text-right">
              {isOwned ? (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-[0.06em] text-[#a8d94a]">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isEquipped ? 'Equipped' : 'Owned'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sm font-extrabold tabular-nums text-[#ffbd42]">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{selectedItem.price.toLocaleString()}</span>
                </span>
              )}
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`text-xs font-bold px-2.5 py-1.5 rounded-[10px] ${
                feedback.kind === 'error'
                  ? 'bg-[#e84d45]/18 text-[#ffb4af] border border-[#e84d45]/35'
                  : 'bg-[#a8d94a]/16 text-[#c9f079] border border-[#a8d94a]/35'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {isEquipped ? (
            <GameButton variant="secondary" size="sm" fullWidth disabled>
              <Check className="w-4 h-4 text-[#a8d94a]" aria-hidden="true" />
              <span>Equipped</span>
            </GameButton>
          ) : isOwned ? (
            <GameButton variant="primary" size="sm" fullWidth onClick={handleEquipSelected}>
              <span>Equip {selectedItem.name}</span>
            </GameButton>
          ) : (
            <GameButton
              data-testid="shop-buy-btn"
              variant="primary"
              size="sm"
              fullWidth
              disabled={!canAfford || busy}
              onClick={() => {
                setFeedback(null);
                setConfirmItem(selectedItem);
              }}
            >
              {canAfford ? (
                <>
                  <Coins className="w-4 h-4" aria-hidden="true" />
                  <span>Buy for {selectedItem.price.toLocaleString()}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Need {(selectedItem.price - coins).toLocaleString()} More Coins
                  </span>
                </>
              )}
            </GameButton>
          )}
        </GamePanel>

        {/* Item grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {items.map((item) => {
            const owned = ownedSet.has(item.id);
            const equipped =
              tab === 'blade'
                ? item.id === equippedBladeId
                : item.id === equippedBackgroundId;
            const selected = item.id === selectedItem.id;
            const bgThumb =
              item.category === 'background'
                ? getBackgroundPreviewUrl(item.id as BackgroundId, woodImage, woodLoaded)
                : '';

            return (
              <button
                key={item.id}
                type="button"
                data-shop-item={item.id}
                aria-pressed={selected}
                onClick={() => {
                  setFeedback(null);
                  setSelectedId(item.id);
                }}
                className={`fsr-btn text-left rounded-[16px] p-2.5 flex flex-col gap-2 cursor-pointer border transition-colors ${
                  selected
                    ? 'bg-[#453024] border-[#ffbd42] shadow-[0_0_0_1px_rgba(255,189,66,0.45)]'
                    : 'bg-[#312016]/90 border-[#fff0d6]/14 hover:border-[#fff0d6]/30'
                }`}
              >
                <div className="relative w-full h-[58px] rounded-[10px] overflow-hidden border border-[#fff0d6]/12">
                  {item.category === 'blade' ? (
                    <div className="w-full h-full bg-[#1a100b] flex items-center justify-center">
                      <div
                        className="w-[78%] h-[10px] rounded-full -rotate-12"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${item.previewColors[0]}, ${item.previewColors[1]}, ${item.previewColors[2]})`,
                          boxShadow: `0 0 12px ${item.previewColors[1]}`,
                        }}
                      />
                    </div>
                  ) : bgThumb ? (
                    <img
                      src={bgThumb}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full"
                      style={{
                        background: `linear-gradient(180deg, ${item.previewColors[0]}, ${item.previewColors[1]}, ${item.previewColors[2]})`,
                      }}
                    />
                  )}
                  {equipped && (
                    <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#a8d94a] text-[#172107] flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                    </span>
                  )}
                  {!owned && (
                    <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#1a100b]/85 text-[#fff0d6]/78 flex items-center justify-center">
                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="text-sm font-extrabold text-[#fff0d6] leading-tight truncate">
                    {item.name}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[10px] font-bold uppercase tracking-[0.06em]"
                      style={{ color: RARITY_COLORS[item.rarity] }}
                    >
                      {RARITY_LABELS[item.rarity]}
                    </span>
                    {equipped ? (
                      <span className="text-[10px] font-extrabold uppercase text-[#a8d94a]">
                        Active
                      </span>
                    ) : owned ? (
                      <span className="text-[10px] font-bold uppercase text-[#fff0d6]/62">
                        Owned
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#ffbd42] tabular-nums">
                        <Coins className="w-3 h-3" aria-hidden="true" />
                        {item.price.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-[#fff0d6]/55 text-center px-2">
          All cosmetics are purely visual and never alter hitboxes, speed, scoring, or difficulty.
        </p>
      </div>

      {confirmItem && (
        <ConfirmDialog
          title={`Buy ${confirmItem.name}?`}
          message={`Spend ${confirmItem.price.toLocaleString()} coins to permanently unlock ${confirmItem.name}. Remaining balance: ${(coins - confirmItem.price).toLocaleString()} coins.`}
          confirmLabel="Buy Now"
          cancelLabel="Cancel"
          destructive={false}
          onConfirm={handleConfirmPurchase}
          onCancel={() => setConfirmItem(null)}
        />
      )}
    </ScreenTransition>
  );
};
