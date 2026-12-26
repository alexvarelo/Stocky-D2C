import { useRef } from "react";
import { Ban, Check, ImageIcon, ImagePlus, Loader2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import { useBackground, useBackgroundPhotos, useForeground, useObjectUrl } from "@/hooks/useBackground";
import type { StoredPhoto } from "@/lib/backgrounds/photoStore";
import { BACKGROUND_PRESETS, presetThumbUrl } from "@/lib/backgrounds/presets";
import { MAX_BLUR, MAX_DIM, type BackgroundScope } from "@/lib/backgrounds/settings";
import { cn } from "@/lib/utils";

const TILE =
  "relative aspect-video w-full overflow-hidden rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover";

interface TileProps {
  label: string;
  selected: boolean;
  onSelect: () => void;
  image?: string;
}

function Tile({ label, selected, onSelect, image }: TileProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onSelect}
      className={cn(TILE, "bg-muted", !image && "border border-border", selected && "ring-2 ring-primary ring-offset-2 ring-offset-popover")}
    >
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover transition-transform duration-300 motion-safe:hover:scale-105" />
      ) : (
        <Ban className="mx-auto h-4 w-4 text-muted-foreground" aria-hidden />
      )}
      {selected && image && (
        <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-3 w-3" aria-hidden />
        </span>
      )}
    </button>
  );
}

interface PhotoTileProps {
  photo: StoredPhoto;
  label: string;
  removeLabel: string;
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
}

function PhotoTile({ photo, label, removeLabel, selected, onSelect, onRemove }: PhotoTileProps) {
  const url = useObjectUrl(photo.thumb);
  return (
    <div className="relative">
      <Tile label={label} selected={selected} onSelect={onSelect} image={url} />
      <button
        type="button"
        aria-label={removeLabel}
        title={removeLabel}
        onClick={onRemove}
        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-popover text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-3 w-3" aria-hidden />
      </button>
    </div>
  );
}

interface AdjustProps {
  label: string;
  value: number;
  display: string;
  max: number;
  step: number;
  onChange: (_value: number) => void;
}

function Adjust({ label, value, display, max, step, onChange }: AdjustProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">{display}</span>
      </div>
      <Slider thumbLabel={label} value={[value]} max={max} step={step} onValueChange={([next]) => onChange(next)} />
    </div>
  );
}

interface BackgroundPickerProps {
  scope: BackgroundScope;
  className?: string;
}

/** Button and panel to put a photo behind the Dashboard or a portfolio. Changes apply straight away. */
export function BackgroundPicker({ scope, className }: BackgroundPickerProps) {
  const { t } = useTranslation("backgrounds");
  const { toast } = useToast();
  const { setting, setSetting } = useBackground(scope);
  const { photos, add, remove } = useBackgroundPhotos();
  const fileInput = useRef<HTMLInputElement>(null);
  const source = setting?.source;
  const { blur, depth } = setting ?? { blur: 0, depth: true };
  const { status } = useForeground(setting);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const photo = await add.mutateAsync(file);
      setSetting({ source: { type: "photo", id: photo.id }, dim: photo.dim, blur, depth });
    } catch (error) {
      const full = error instanceof DOMException && error.name === "QuotaExceededError";
      toast({ title: t("error.title"), description: t(full ? "error.full" : "error.unreadable"), variant: "destructive" });
    }
  };

  const removePhoto = (id: string) =>
    remove.mutate(id, {
      onError: () => toast({ title: t("error.title"), description: t("error.remove"), variant: "destructive" }),
    });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("gap-2", className)} aria-label={t("open")}>
          <ImageIcon className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t("button")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        aria-label={t("title")}
        className="max-h-[min(var(--radix-popover-content-available-height),620px)] w-[min(352px,calc(100vw-24px))] space-y-5 overflow-y-auto"
      >
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{t("title")}</h2>
          <p className="text-xs text-muted-foreground">{t("hint")}</p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <Tile label={t("none")} selected={!source} onSelect={() => setSetting(null)} />
          {BACKGROUND_PRESETS.map((preset) => (
            <Tile
              key={preset.id}
              label={t(`presets.${preset.id}`)}
              image={presetThumbUrl(preset.id)}
              selected={source?.type === "preset" && source.id === preset.id}
              onSelect={() => setSetting({ source: { type: "preset", id: preset.id }, dim: preset.dim, blur, depth })}
            />
          ))}
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold">{t("yours")}</h3>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={add.isPending}
              className={cn(
                TILE,
                "flex flex-col items-center justify-center gap-1 border border-dashed border-muted-foreground/50 text-xs text-muted-foreground transition-colors hover:border-foreground hover:text-foreground",
              )}
            >
              {add.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <ImagePlus className="h-4 w-4" aria-hidden />
              )}
              {t(add.isPending ? "adding" : "add")}
            </button>
            {photos.map((photo, i) => (
              <PhotoTile
                key={photo.id}
                photo={photo}
                label={t("photo", { number: photos.length - i })}
                removeLabel={t("removePhoto", { number: photos.length - i })}
                selected={source?.type === "photo" && source.id === photo.id}
                onSelect={() => setSetting({ source: { type: "photo", id: photo.id }, dim: photo.dim, blur, depth })}
                onRemove={() => removePhoto(photo.id)}
              />
            ))}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = ""; // So picking the same file again still fires.
            }}
          />
        </div>

        {setting && (
          <div className="space-y-4 border-t border-border pt-4">
            <div className="flex items-start justify-between gap-4">
              <label htmlFor={`${scope}-depth`} className="space-y-0.5">
                <span className="block text-sm">{t("depth.label")}</span>
                <span className="block text-xs text-muted-foreground" aria-live="polite">
                  {t(`depth.${depth ? status : "ready"}`)}
                </span>
              </label>
              <Switch id={`${scope}-depth`} checked={depth} onCheckedChange={(next) => setSetting({ ...setting, depth: next })} />
            </div>
            <Adjust
              label={t("dim")}
              value={setting.dim}
              display={`${setting.dim}%`}
              max={MAX_DIM}
              step={5}
              onChange={(dim) => setSetting({ ...setting, dim })}
            />
            <Adjust
              label={t("blur")}
              value={setting.blur}
              display={`${setting.blur}px`}
              max={MAX_BLUR}
              step={1}
              onChange={(value) => setSetting({ ...setting, blur: value })}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
