import { z } from "zod";

// ─── Node schemas ────────────────────────────────────────────────────────────

export const WorkflowNodeSchema = z.object({
  id: z.string(),
  type: z.string(),
  /** Abort `ctx.signal` and fail the node with `NodeTimeoutError` after this many ms (per attempt). */
  timeout_ms: z.number().int().positive().optional(),
  /** Re-run a failed handler up to this many extra times before failing or routing to `on_error`. */
  retries: z.number().int().nonnegative().optional(),
  /** Node to route to when the handler fails (after retries). The error is recorded in `state.__error__`. */
  on_error: z.string().optional(),
}).passthrough();

export type WorkflowNode = z.infer<typeof WorkflowNodeSchema>;

// ─── Edge schemas ─────────────────────────────────────────────────────────────

export const StandardEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  type: z.literal("standard"),
});

export const ConditionalEdgeSchema = z.object({
  from: z.string(),
  type: z.literal("conditional"),
  condition: z.object({
    field: z.string(),
    operator: z.string(),
    value: z.unknown(),
  }),
  routes: z.object({
    true: z.string(),
    false: z.string(),
  }),
  maxRetries: z.number().int().nonnegative().optional(),
  onExhausted: z.string().optional(),
});

export const ParallelEdgeSchema = z.object({
  from: z.string(),
  type: z.literal("parallel"),
  targets: z.array(z.string()).min(2),
  join: z.string(),
});

export const EdgeSchema = z.discriminatedUnion("type", [
  StandardEdgeSchema,
  ConditionalEdgeSchema,
  ParallelEdgeSchema,
]);

export type StandardEdge = z.infer<typeof StandardEdgeSchema>;
export type ConditionalEdge = z.infer<typeof ConditionalEdgeSchema>;
export type ParallelEdge = z.infer<typeof ParallelEdgeSchema>;
export type Edge = z.infer<typeof EdgeSchema>;

// ─── Workflow schema ──────────────────────────────────────────────────────────

export const WorkflowSchema = z.object({
  orinocoflow_version: z.string().optional(),
  graph_id: z.string(),
  entry_point: z.string(),
  nodes: z.array(WorkflowNodeSchema),
  edges: z.array(EdgeSchema),
});

export type Workflow = z.infer<typeof WorkflowSchema>;

/**
 * Parse and validate a workflow object (throws if invalid). Always call this (or `compileFile` from `"orinocoflow/compile"`)
 * before executing.
 *
 * @param raw - Plain object matching the workflow schema (from JSON, YAML, or literals).
 * @returns A typed {@link Workflow}.
 * @example
 * ```ts
 * import { parse, runWorkflow } from "orinocoflow";
 *
 * const workflow = parse({
 *   graph_id: "demo",
 *   entry_point: "start",
 *   nodes: [{ id: "start", type: "noop" }],
 *   edges: [],
 * });
 * await runWorkflow(workflow, {}, { handlers: { noop: async (_n, s) => s } } });
 * ```
 */
export function parse(raw: unknown): Workflow {
  return WorkflowSchema.parse(raw);
}

// ─── NodeSpec schema ──────────────────────────────────────────────────────────

const NodeSpecFieldSchema = z.object({
  type: z.string().optional(),
  required: z.boolean().optional(),
  description: z.string().optional(),
});

const NodeSpecIOSchema = z.object({
  name: z.string(),
  type: z.string().optional(),
  description: z.string().optional(),
});

const NodeSpecInputSchema = NodeSpecIOSchema.extend({
  required: z.boolean().optional(),
});

export const NodeSpecSchema = z.object({
  node_type: z.string(),
  description: z.string().optional(),
  config: z.record(z.string(), NodeSpecFieldSchema).optional(),
  inputs: z.array(NodeSpecInputSchema).optional(),
  outputs: z.array(NodeSpecIOSchema).optional(),
});

export type NodeSpec = z.infer<typeof NodeSpecSchema>;

/**
 * Parse a node-spec document (YAML/JSON) describing inputs/outputs for a `node_type`.
 * For documentation and tooling — not required at runtime for execution.
 *
 * @param raw - Object matching {@link NodeSpecSchema}.
 * @returns A typed {@link NodeSpec}.
 * @example
 * ```ts
 * import { parseNodeSpec } from "orinocoflow";
 *
 * const spec = parseNodeSpec({
 *   node_type: "llm",
 *   inputs: [{ name: "prompt", required: true }],
 * });
 * ```
 */
export function parseNodeSpec(raw: unknown): NodeSpec {
  return NodeSpecSchema.parse(raw);
}

// ─── WorkflowState ───────────────────────────────────────────────────────────

export type WorkflowState = Record<string, unknown>;

/**
 * Written to `state.__error__` when a failed node routes through `on_error`.
 * Stays in state until a handler removes or overwrites it.
 */
export interface NodeErrorInfo {
  /** Workflow-local (unprefixed) id of the node that failed. */
  nodeId: string;
  nodeType: string;
  /** Error class name, e.g. "HandlerError" or "NodeTimeoutError". */
  name: string;
  /** Message of the error the handler threw (or the timeout message). */
  message: string;
  /** Handler attempts made, including retries. */
  attempts: number;
}

// ─── WorkflowEvent ───────────────────────────────────────────────────────────

export type WorkflowEvent =
  | { type: "workflow_start"; workflowId: string; entryPoint: string; runId: string }
  | { type: "node_start"; nodeId: string; nodeType: string; state: WorkflowState }
  | { type: "node_complete"; nodeId: string; nodeType: string; state: WorkflowState; durationMs: number }
  | { type: "edge_taken"; from: string; to: string; edgeType: "standard" | "conditional" | "error"; conditionResult?: boolean; retriesExhausted?: boolean; onExhausted?: string }
  /** Emitted by a handler through `ctx.emit(data)`. */
  | { type: "node_log"; nodeId: string; nodeType: string; data: unknown }
  /** A handler attempt failed and the node will run again (`attempt` is the attempt that failed, 1-based). */
  | { type: "node_retry"; nodeId: string; nodeType: string; attempt: number; error: Error }
  /** A handler failed after all attempts and execution follows the node's `on_error` route. */
  | { type: "node_failed"; nodeId: string; nodeType: string; error: Error; attempts: number; durationMs: number }
  | {
      type: "parallel_fork";
      from: string;
      targets: string[];
      join: string;
    }
  | { type: "parallel_join"; from: string; join: string; targets: string[] }
  | { type: "parallel_branch_error"; branchEntry: string; join: string; error: Error }
  | { type: "workflow_complete"; finalState: WorkflowState; durationMs: number }
  | { type: "workflow_suspended"; nodeId: string }
  | { type: "workflow_resume" }
  | { type: "error"; nodeId?: string; error: Error };

// ─── Suspend / Resume types ───────────────────────────────────────────────────

/**
 * The last single-edge transition that led into the node where execution suspended.
 * Uses unprefixed workflow-local node ids (same namespace as `suspendedAtNodeId`).
 */
export interface EnteredViaEdge {
  from: string;
  to: string;
  edgeType: "standard" | "conditional" | "error";
  conditionResult?: boolean;
  retriesExhausted?: boolean;
  onExhausted?: string;
}

export interface SuspendedExecution<S = WorkflowState> {
  workflowId: string;
  suspendedAtNodeId: string;
  state: S;
  workflowSnapshot: Workflow;
  /**
   * How execution reached this interrupt — mirrors the `edge_taken` event into `suspendedAtNodeId`.
   * Omitted when the interrupt is the workflow entry point (no prior edge in this run).
   */
  enteredViaEdge?: EnteredViaEdge;
}

export type WorkflowResult<S = WorkflowState> =
  | { status: "completed"; state: S; trace: WorkflowEvent[] }
  | { status: "suspended"; snapshot: SuspendedExecution<S>; trace: WorkflowEvent[] };
