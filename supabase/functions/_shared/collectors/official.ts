import { RawScrutinSchema, RawActorSchema } from "./schemas.ts";
import type { z } from "zod";
const positions = [
  { source: "pours", target: "for" },
  { source: "contres", target: "against" },
  { source: "abstentions", target: "abstain" },
  { source: "nonVotants", target: "nonVoting" },
] as const;
const rectificationPositions = [
  ...positions,
  { source: "nonVotantsVolontaires", target: "nonVoting" },
] as const;
type RawGroup = z.infer<typeof RawScrutinSchema>["ventilationVotes"];
function normalizeGroups(ventilation: RawGroup) {
  return (ventilation?.organe.groupes.groupe ?? []).map((group) => {
    const { vote } = group;
    const members = positions.flatMap((position) =>
      (vote.decompteNominatif[position.source]?.votant ?? []).map((member) => ({
        actorId: member.acteurRef,
        mandateId: member.mandatRef,
        groupId: group.organeRef,
        position: position.target,
      })),
    );
    return {
      id: group.organeRef,
      size: group.nombreMembresGroupe,
      counts: {
        for: vote.decompteVoix.pour,
        against: vote.decompteVoix.contre,
        abstain: vote.decompteVoix.abstention,
        nonVoting: vote.decompteVoix.nonVotant,
      },
      members,
    };
  });
}
/** Normalizes an official scrutiny and refuses missing or malformed totals. */
export function normalizeScrutin(raw: unknown) {
  const source = RawScrutinSchema.parse(raw);
  const hasSuppression = /suppression|supprimer/i.test(source.titre);
  const meaning = hasSuppression
    ? "Ce scrutin porte sur une suppression : son adoption supprime la disposition visée à cette étape, sans adopter à elle seule tout le texte."
    : "Ce scrutin décide de l’adoption de l’objet indiqué, à cette étape du parcours parlementaire.";
  return {
    meaning,
    legalEffect:
      "Ce vote ne suffit pas à établir une entrée en application : les autres étapes et la publication du texte doivent être vérifiées.",
    id: source.uid,
    number: source.numero,
    legislature: source.legislature,
    date: source.dateScrutin,
    title: source.titre,
    text: source.objet?.referenceLegislative ?? null,
    dossierRef: source.objet?.dossierLegislatif?.dossierRef ?? null,
    stage:
      source.titre
        .match(/\(([^()]*(?:lecture|commission mixte)[^()]*)\)/i)?.[1]
        ?.trim() ?? null,
    rectifications: rectificationPositions.flatMap((position) =>
      (source.miseAuPoint?.[position.source] ?? []).map((voter) => ({
        actorId: voter.acteurRef,
        position: position.target,
      })),
    ),
    totals: {
      for: source.syntheseVote.decompte.pour,
      against: source.syntheseVote.decompte.contre,
      abstain: source.syntheseVote.decompte.abstention,
    },
    groups: normalizeGroups(source.ventilationVotes),
    raw,
  };
}
/** Normalizes an actor and the dated mandates present in its official record. */
export function normalizeActor(raw: unknown) {
  const result = RawActorSchema.safeParse(raw);
  if (!result.success) return null;
  const { uid, etatCivil, mandats } = result.data;
  return {
    id: uid,
    name: `${etatCivil.ident.prenom} ${etatCivil.ident.nom}`,
    mandates: (mandats?.mandat ?? []).map((mandate) => ({
      id: mandate.uid,
      legislature: mandate.legislature,
      start: mandate.dateDebut,
      end: mandate.dateFin,
      organs: mandate.organes?.organeRef ?? [],
    })),
    raw,
  };
}
