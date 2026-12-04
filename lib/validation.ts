import { z } from "zod";
import { validateGraph } from "./engine/graph";
import { NODE_TYPES, type WorkflowGraph } from "./types";

const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const nodeSchema = z.object({
  id: z.string().min(1).max(100),
  type: z.enum(NODE_TYPES),
  name: z.string().trim().min(1).max(80),
  position: positionSchema,
  config: z.record(z.string(), z.unknown()),
});

const edgeSchema = z.object({
  id: z.string().min(1).max(120),
  source: z.string().min(1).max(100),
  target: z.string().min(1).max(100),
  sourceHandle: z.enum(["true", "false"]).nullish(),
  label: z.string().max(40).nullish(),
});

export const workflowGraphSchema = z
  .object({
    nodes: z.array(nodeSchema).min(1).max(80),
    edges: z.array(edgeSchema).max(200),
  })
  .superRefine((graph, context) => {
    const errors = validateGraph(graph as WorkflowGraph);
    for (const message of errors) {
      context.addIssue({ code: "custom", message });
    }
  });

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(60),
  email: z
    .email("Enter a valid email address.")
    .max(200)
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
});

export const loginSchema = z.object({
  email: z.email("Enter a valid email address.").transform((value) => value.toLowerCase()),
  password: z.string().min(1, "Password is required.").max(128),
});

export const createWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  template: z.enum(["blank", "healthCheck", "supportTriage", "releaseDigest", "leadRouter"]),
});

export const updateWorkflowSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(300).optional(),
    status: z.enum(["draft", "active", "paused"]).optional(),
    graph: workflowGraphSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Nothing to update.",
  });

export const manualRunSchema = z.object({
  input: z.unknown().optional(),
});

const credentialBase = {
  name: z.string().trim().min(1).max(60),
};

export const credentialSchema = z.discriminatedUnion("type", [
  z.object({
    ...credentialBase,
    type: z.literal("bearer"),
    token: z.string().min(1).max(4000),
  }),
  z.object({
    ...credentialBase,
    type: z.literal("basic"),
    username: z.string().min(1).max(200),
    password: z.string().min(1).max(4000),
  }),
  z.object({
    ...credentialBase,
    type: z.literal("apiKey"),
    headerName: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[A-Za-z0-9-]+$/, "Header names can only contain letters, numbers, and dashes."),
    keyValue: z.string().min(1).max(4000),
  }),
]);

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CredentialInput = z.infer<typeof credentialSchema>;
