import type pg from "pg";
import assert from "node:assert/strict";
import { z } from "zod";
import type { Store } from "../supabase/functions/_shared/contracts/types.ts";
/** Calls the disposable test database through the same named RPCs as the worker. */
export function createPostgresStore(database: pg.Client): Store {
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
