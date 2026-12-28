import { z } from "zod";
export const projectSchema = z.object({
  projectId: z.string().min(1),
  orgId: z.string().min(1),
});
const targetSchema = z.union([
  z.array(z.string()),
  z.string().transform((value) => [value]),
]);
export const remoteEnvironmentSchema = z.object({
  envs: z.array(z.object({ key: z.string(), target: targetSchema })),
});
