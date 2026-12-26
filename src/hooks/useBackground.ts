import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { findForeground } from "@/lib/backgrounds/foreground";
import { preparePhoto } from "@/lib/backgrounds/photo";
import { listPhotos, readPhoto, removePhoto, saveForeground, savePhoto } from "@/lib/backgrounds/photoStore";
import { getPreset, presetMaskUrl, presetThumbUrl, presetUrl } from "@/lib/backgrounds/presets";
import {
  forgetPhoto,
  readSettings,
  saveSetting,
  subscribe,
  type BackgroundScope,
  type BackgroundSetting,
  type BackgroundSource,
} from "@/lib/backgrounds/settings";

/** The background chosen for the Dashboard or a portfolio, and a setter that keeps it in this browser. */
export function useBackground(scope: BackgroundScope | null) {
  const { user } = useAuth();
  const userId = user?.id;
  const setting = useSyncExternalStore(subscribe, () => (scope ? readSettings(userId)[scope] : undefined));

  const setSetting = useCallback(
    (next: BackgroundSetting | null) => {
      if (userId && scope) saveSetting(userId, scope, next);
    },
    [userId, scope],
  );

  return { setting, setSetting };
}

/** Object URL for a blob, released when the blob changes or the component goes away. */
export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

/**
 * Resolves a background to an image URL. `missing` means the photo is no longer in this browser
 * (site data was cleared), so callers can fall back to no background.
 */
export function useBackgroundImage(source: BackgroundSource | undefined, size: "full" | "thumb" = "full") {
  const photoId = source?.type === "photo" ? source.id : undefined;
  const { data: photo, isFetched } = useQuery({
    queryKey: ["background-photo", photoId],
    enabled: !!photoId,
    retry: false,
    staleTime: Infinity,
    networkMode: "always", // Reads this device, so it works offline too.
    queryFn: async () => (await readPhoto(photoId!)) ?? null,
  });
  const photoUrl = useObjectUrl(photo?.[size]);

  if (source?.type === "preset") {
    return {
      url: size === "full" ? presetUrl(source.id) : presetThumbUrl(source.id),
      base: getPreset(source.id)?.base,
      missing: false,
    };
  }
  return { url: photoUrl, base: undefined, missing: !!photoId && isFetched && !photo };
}

/**
 * Mask of what stands in front in the photo. Built-in photos bring theirs; for uploaded ones it is
 * worked out the first time they are used and then kept with the photo.
 */
export function useForeground(setting: BackgroundSetting | undefined) {
  const source = setting?.source;
  const photoId = source?.type === "photo" ? source.id : undefined;
  const { data, isFetching, isError } = useQuery({
    queryKey: ["background-foreground", photoId],
    enabled: !!photoId && !!setting?.depth,
    retry: false,
    staleTime: Infinity,
    networkMode: "always", // Only the first photo needs the network, to download the model.
    queryFn: async () => {
      const photo = await readPhoto(photoId!);
      if (!photo || photo.foreground !== undefined) return photo?.foreground ?? null;
      const foreground = await findForeground(photo.full);
      await saveForeground(photo.id, foreground);
      return foreground;
    },
  });
  const maskUrl = useObjectUrl(data ?? undefined);

  if (source?.type === "preset") return { maskUrl: presetMaskUrl(source.id), status: "ready" as const };
  const status = isFetching ? "searching" : isError ? "failed" : data === null ? "none" : "ready";
  return { maskUrl, status } as const;
}

const photosKey = (userId?: string) => ["background-photos", userId];

/** Photos the user has added in this browser, newest first. */
export function useBackgroundPhotos() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const { data: photos = [] } = useQuery({
    queryKey: photosKey(userId),
    enabled: !!userId,
    retry: false,
    networkMode: "always",
    queryFn: () => listPhotos(userId!),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: photosKey(userId) });

  const add = useMutation({
    networkMode: "always",
    mutationFn: async (file: File) => {
      if (!userId) throw new Error("Not signed in");
      return savePhoto(userId, await preparePhoto(file));
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    networkMode: "always",
    mutationFn: (id: string) => removePhoto(id),
    onSuccess: (_data, id) => {
      if (userId) forgetPhoto(userId, id);
      queryClient.removeQueries({ queryKey: ["background-photo", id] });
      queryClient.removeQueries({ queryKey: ["background-foreground", id] });
      return refresh();
    },
  });

  return { photos, add, remove };
}
