"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import { isSpin } from "@/lib/photo-labels";
import {
  adminKeys,
  adminTools,
  carPhotosQuery,
  fairquoteKeys,
  type AdminCar,
  type PhotoPart,
  type PhotoView,
} from "@/services/fairquote";
import { makeSpin } from "../lib/make-spin";
import { photoSchema, type PhotoValues } from "../lib/photo-schema";
import { guessParts } from "../lib/shots";
import { shrinkPhoto } from "../lib/shrink-photo";

/** Prepared, and not saved yet. */
export type NewPhoto = {
  key: string;
  image: string;
  /** Its address in this browser. */
  preview: string;
  part: PhotoPart | null;
  frames: number | null;
};

/** The photos of a car's model: what there is, choosing new ones, and why we may show them. */
export function useCarPhotos({ id, brand, model }: AdminCar) {
  const name = `${brand} ${model}`;
  const { data: photos = [], isError } = useQuery(carPhotosQuery(id));
  const [view, setView] = useState<PhotoView>("exterior");
  const [added, setAdded] = useState<NewPhoto[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<PhotoValues>({
    resolver: zodResolver(photoSchema),
    defaultValues: { licence: "own", author: "", sourceUrl: "", permission: "", rightCar: false },
  });
  const licence = useWatch({ control: form.control, name: "licence" });

  // The browser keeps a picture until its address is given back.
  const addresses = useRef(new Set<string>());
  useEffect(() => {
    const made = addresses.current;
    return () => made.forEach((address) => URL.revokeObjectURL(address));
  }, []);
  const show = (blob: Blob) => {
    const address = URL.createObjectURL(blob);
    addresses.current.add(address);
    return address;
  };

  const changes = [adminKeys.cars, fairquoteKeys.carsOnSale(), fairquoteKeys.carPhotos()];
  const save = useAdminMutation(
    async ({ author, sourceUrl, permission, ...why }: PhotoValues) => {
      for (const { key, image, part, frames } of added) {
        await adminTools().addCarPhoto({
          ...{ carId: id, image, view, part, frames, author, licence: why.licence },
          sourceUrl: sourceUrl || null,
          permission: why.licence === "permission" ? permission : null,
        });
        // One by one: after a failure only what isn't saved is left to try again.
        setAdded((rest) => rest.filter((one) => one.key !== key));
      }
      return added.length;
    },
    {
      success: (count) =>
        isSpin(view)
          ? `The ${name} can be turned now.`
          : `${String(count)} ${count === 1 ? "photo" : "photos"} added to every ${name}.`,
      changes,
      onSuccess: () => form.setValue("rightCar", false),
    },
  );
  const putFirst = useAdminMutation((photoId: string) => adminTools().putCarPhotoFirst(photoId), {
    success: () => `This photo comes first for every ${name} now.`,
    changes,
  });
  const remove = useAdminMutation((photoId: string) => adminTools().removeCarPhoto(photoId), {
    success: () => "Taken down. Buyers don’t see it any more.",
    changes,
  });

  const choose = async (files: File[]) => {
    if (files.length === 0) return;
    setProblem(null);
    setPreparing(true);
    form.setValue("rightCar", false); // whatever was ticked was about others
    try {
      if (view === "spin-exterior" || view === "spin-interior") {
        const { image, preview, frames } = await makeSpin(files);
        setAdded([{ key: crypto.randomUUID(), image, preview: show(preview), part: null, frames }]);
        return;
      }
      const parts = guessParts(
        view,
        [...photos, ...added.map((one) => ({ ...one, view }))],
        files.length,
      );
      for (const [at, file] of files.entries()) {
        const { image, preview } = await shrinkPhoto(file).catch((error: unknown) => {
          throw new Error(`${file.name}: ${error instanceof Error ? error.message : "not usable"}`);
        });
        const photo: NewPhoto = {
          ...{ key: crypto.randomUUID(), image, preview: show(preview) },
          ...{ part: parts[at] ?? "other", frames: null },
        };
        setAdded((before) => [...before, photo]);
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "This can’t be used.");
    } finally {
      setPreparing(false);
    }
  };

  return {
    name,
    photos,
    failed: isError,
    view,
    setView: (next: PhotoView) => {
      setView(next);
      setAdded([]);
      setProblem(null);
    },
    added,
    setPart: (key: string, part: PhotoPart) =>
      setAdded((all) => all.map((one) => (one.key === key ? { ...one, part } : one))),
    drop: (key: string) => setAdded((all) => all.filter((one) => one.key !== key)),
    form,
    licence,
    problem,
    preparing,
    choose: (files: File[]) => void choose(files),
    saving: save.isPending,
    changing: putFirst.isPending || remove.isPending,
    putFirst: putFirst.mutate,
    remove: remove.mutate,
    onSubmit: form.handleSubmit((values) => {
      if (added.length === 0) setProblem("Choose something first.");
      else save.mutate(values);
    }),
  };
}
export type CarPhotosState = ReturnType<typeof useCarPhotos>;
