import pg from "pg";
import assert from "node:assert/strict";
import { z } from "zod";
import { createFixture } from "./fixture.ts";
import {
  ingestDocument,
  prepareDossier,
} from "../supabase/functions/_shared/pipeline.ts";
import {
  JobSchema,
  VersionsSchema,
} from "../supabase/functions/_shared/contracts/schemas.ts";
import type { Store } from "../supabase/functions/_shared/contracts/types.ts";
import type { Dossier } from "../supabase/functions/_shared/domain.ts";
function createPostgresStore(database: pg.Client): Store {
  return {
    async rpc({ name, args }): Promise<unknown> {
      assert.match(name, /^[a-z_]+$/);
      const keys = Object.keys(args);
      for (const key of keys) assert.match(key, /^p_[a-z_]+$/);
      const query = `select public.${name}(${keys.map((key, index) => `${key} => $${index + 1}`).join(",")}) as value`;
      const values = Object.entries(args).map(([key, value]) => {
        const isJson =
          typeof value === "object" &&
          value !== null &&
          !["p_versions", "p_refs", "p_actors"].includes(key);
        return isJson ? JSON.stringify(value) : value;
      });
      const result = await database.query(query, values);
      const rows = z.array(z.object({ value: z.unknown() })).parse(result.rows);
      const row = rows[0];
      if (!row) throw Error("Missing RPC result");
      return row.value;
    },
  };
}
function createTestModel({
  store,
  dossier,
  versionIds,
}: {
  store: Store;
  dossier: Dossier;
  versionIds: string[];
}) {
  return {
    async prepare() {
      const versions = VersionsSchema.parse(
        await store.rpc({
          name: "editorial_read",
          args: { p_table: "versions" },
        }),
      );
      dossier.sources = versions.map((version) => ({
        id: version.id,
        hash: version.hash,
        url: version.url,
      }));
      for (const [index, article] of dossier.articles.entries()) {
        const versionId = versionIds[index];
        if (!versionId) throw Error("Missing source version");
        article.evidence.versionId = versionId;
      }
      const anchor = versionIds[0];
      if (!anchor) throw Error("Missing anchor");
      dossier.relation.evidence.versionId = anchor;
      return { value: dossier, tokens: 10 };
    },
  };
}
const database = new pg.Client({
  connectionString:
    "postgres://postgres:prisme-local-only@127.0.0.1:54322/prisme_test",
});
await database.connect();
const store = createPostgresStore(database);
try {
  await database.query("begin");
  const { d: dossier } = createFixture();
  await database.query(
    "insert into editorial.origins(id,name,kind) values($1,'Synthetic A','media'),($2,'Synthetic B','media')",
    dossier.sources.map((source) => source.id),
  );
  const content =
    "Titre de test. Contexte de test. Un argument synthétique vérifiable.";
  const versionIds: string[] = [];
  for (const [index, source] of dossier.sources.entries())
    versionIds.push(
      await ingestDocument({
        store,
        document: {
          url: `https://example.org/${index}`,
          origin: source.id,
          content,
          author: `Auteur ${index}`,
          access: "full",
          metadata: { measureRefs: ["m"] },
        },
      }),
    );
  let job = JobSchema.parse(
    (await database.query("select * from public.claim_job()")).rows[0],
  );
  const model = createTestModel({ store, dossier, versionIds });
  const limits = { calls: 20, tokens: 500000, model: "synthetic-test" };
  assert.equal(
    await prepareDossier({ store, model, job, limits }),
    "published",
  );
  assert.equal(
    (await database.query("select * from public.feed_page()")).rowCount,
    1,
  );
  await store.rpc({
    name: "finish_job",
    args: { p_id: job.id, p_token: job.lease_token },
  });
  const corrected = await ingestDocument({
    store,
    document: {
      url: "https://example.org/0",
      origin: "11111111-1111-4111-8111-111111111111",
      content: content + " Correction documentée.",
      author: "Auteur 0",
      access: "full",
      metadata: { measureRefs: ["m"] },
    },
  });
  versionIds[0] = corrected;
  assert.equal(
    (await database.query("select * from public.feed_page()")).rowCount,
    0,
  );
  job = JobSchema.parse(
    (await database.query("select * from public.claim_job()")).rows[0],
  );
  assert.equal(
    await prepareDossier({
      store,
      model,
      job: { ...job, payload: { versionId: corrected } },
      limits,
    }),
    "published",
  );
  const publication = z
    .object({ payload: z.object({ revision: z.number() }) })
    .parse(
      (await database.query("select payload from public.feed_page()")).rows[0],
    );
  assert.equal(publication.payload.revision, 2);
  await store.rpc({
    name: "finish_job",
    args: { p_id: job.id, p_token: job.lease_token },
  });
  job = JobSchema.parse(
    (await database.query("select * from public.claim_job()")).rows[0],
  );
  dossier.intro = "Assertion non présente dans les sources.";
  assert.equal(
    await prepareDossier({
      store,
      model,
      job: { ...job, payload: { versionId: corrected } },
      limits: { ...limits, model: "synthetic-invalid-test" },
    }),
    "pending",
  );
  const count = z
    .object({ n: z.number() })
    .parse(
      (
        await database.query(
          "select count(*)::int as n from editorial.revisions where status='pending' and reason like '%grounded_narrative%'",
        )
      ).rows[0],
    );
  assert.equal(count.n, 1);
  console.log(
    "E2E PostgreSQL passed: collect → version → prepare → publish; correction → withdraw → republish; unsupported → pending. Synthetic model only.",
  );
  await database.query("rollback");
} finally {
  await database.end();
}
