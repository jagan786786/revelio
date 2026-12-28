"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import {
  adminKeys,
  adminTools,
  fairquoteKeys,
  type AdminCar,
  type NewCarPhoto,
} from "@/services/fairquote";
import { photoSchema, type PhotoValues } from "../lib/photo-schema";
import { shrinkPhoto } from "../lib/shrink-photo";

type Chosen = { image: string; preview: string };

/** The photo of a car's model: choosing a file, saying why we may show it, and taking it down. */
export function useCarPhoto({ id, brand, model }: AdminCar) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<PhotoValues>({
    resolver: zodResolver(photoSchema),
    defaultValues: {
      ...{ licence: "cc-by-sa-4.0", author: "", sourceUrl: "", permission: "" },
      rightCar: false,
    },
  });
  const licence = useWatch({ control: form.control, name: "licence" });
  const preview = chosen?.preview;
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const changes = [adminKeys.cars, fairquoteKeys.carsOnSale()];
  const save = useAdminMutation((photo: NewCarPhoto) => adminTools().replaceCarPhoto(photo), {
    success: () => `Every ${brand} ${model} shows this photo now.`,
    changes,
    onSuccess: () => {
      setChosen(null);
      form.reset();
    },
  });
  const remove = useAdminMutation(() => adminTools().removeCarPhoto(id), {
    success: () => `The photo of the ${brand} ${model} is no longer shown.`,
    changes,
  });

  const choose = async (file: File | undefined) => {
    setProblem(null);
    if (!file) return;
    try {
      const { image, preview: made } = await shrinkPhoto(file);
      setChosen({ image, preview: URL.createObjectURL(made) });
      // Whatever was ticked was about the photo before.
      form.setValue("rightCar", false);
    } catch (error) {
      setChosen(null);
      setProblem(error instanceof Error ? error.message : "This photo can’t be used.");
    }
  };
  return {
    form,
    licence,
    preview,
    problem,
    choose: (file: File | undefined) => void choose(file),
    busy: save.isPending || remove.isPending,
    remove: () => remove.mutate(undefined),
    onSubmit: form.handleSubmit((values) => {
      if (!chosen) {
        setProblem("Choose a photo first.");
        return;
      }
      const { author, sourceUrl, permission } = values;
      save.mutate({
        carId: id,
        image: chosen.image,
        ...{ author, licence: values.licence },
        sourceUrl: sourceUrl || null,
        permission: values.licence === "permission" ? permission : null,
      });
    }),
  };
}
