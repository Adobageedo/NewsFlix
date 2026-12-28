import { z } from "zod";
import { Dossier } from "../../../supabase/functions/_shared/domain";
export const feedPageSchema = z.array(
  z.object({
    id: z
      .union([z.number().int().safe().nonnegative(), z.string().regex(/^\d+$/)])
      .transform(String),
    payload: Dossier,
  }),
);
