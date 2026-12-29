import { z } from "zod";
import type {
  Dossier as DossierSchema,
  DossierDraft as DossierDraftSchema,
  Evidence,
  Argument,
  Article,
  Group,
} from "./schemas.ts";
export type Dossier = z.infer<typeof DossierSchema>;
export type DossierDraft = z.infer<typeof DossierDraftSchema>;
export type Evidence = z.infer<typeof Evidence>;
export type Argument = z.infer<typeof Argument>;
export type Article = z.infer<typeof Article>;
export type Group = z.infer<typeof Group>;
export type Vote = NonNullable<Dossier["vote"]>;
export type Version = {
  id: string;
  hash: string;
  content: string;
  author: string | null;
  current: boolean;
  access: "full" | "preview" | "unavailable";
  origin: string;
};
export type Check = { code: string; pass: boolean; detail: string };
export type PublicationInput = { raw: unknown; versions: Version[] };
export type PublicationResult = { dossier: Dossier | null; checks: Check[] };
export type EvidenceContext = { versions: Version[]; referenced: Set<string> };
