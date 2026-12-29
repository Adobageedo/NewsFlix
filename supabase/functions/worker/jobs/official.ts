import { z } from "zod";
import { OfficialRecordSchema } from "../../_shared/collectors/schemas.ts";
import {
  extractMeasureRefs,
  normalizeActor,
  normalizeScrutin,
} from "../../_shared/collectors.ts";
import { ingestDocument } from "../../_shared/pipeline.ts";
import type { Store } from "../../_shared/contracts/types.ts";
/** Imports one official scrutiny and its nominal votes from the same immutable version. */
export async function importScrutin({
  raw,
  origin,
  store,
}: {
  raw: unknown;
  origin: string;
  store: Store;
}) {
  const vote = normalizeScrutin(raw);
  const version = await ingestDocument({
    store,
    document: {
      url: `https://www.assemblee-nationale.fr/dyn/${vote.legislature}/scrutins/${vote.number}`,
      origin,
      content: JSON.stringify(raw),
      author: "Assemblée nationale",
      access: "full",
      metadata: {
        measureRefs: vote.text ? [vote.id, vote.text] : [vote.id],
        kind: "scrutin",
      },
    },
  });
  await store.rpc({
    name: "store_vote",
    args: { p_vote: vote, p_version: version },
  });
}
/** Imports one actor or organ while retaining its archive URL as provenance. */
export async function importOfficialRecord({
  raw,
  url,
  origin,
  store,
}: {
  raw: unknown;
  url: string;
  origin: string;
  store: Store;
}) {
  const actor = normalizeActor(raw);
  const record = OfficialRecordSchema.parse(raw);
  const uid = actor?.id ?? z.string().parse(record.uid);
  const content = JSON.stringify(raw);
  const version = await ingestDocument({
    store,
    document: {
      url: `${url}?record=${encodeURIComponent(uid)}`,
      origin,
      content,
      author: "Assemblée nationale",
      access: "full",
      metadata: {
        measureRefs: extractMeasureRefs(content),
        kind: actor ? "actor" : "official",
        archive: url,
      },
    },
  });
  if (actor) {
    await store.rpc({
      name: "store_actor",
      args: { p_actor: actor, p_version: version },
    });
    return;
  }
  await store.rpc({ name: "store_group", args: { p_raw: raw } });
}
