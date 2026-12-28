import type { z } from "zod";
import type { projectSchema } from "./schemas.ts";
export type CommandResult = { status: number; stdout: string };
export type RunCommand = (input: {
  args: string[];
  input?: string;
  isInteractive?: boolean;
}) => Promise<CommandResult>;
export type DeploymentProject = z.infer<typeof projectSchema>;
export type LocalEnvironment = Record<string, string>;
