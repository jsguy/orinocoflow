import { z } from "zod";
export declare const WorkflowNodeSchema: z.ZodObject<{
    id: z.ZodString;
    type: z.ZodString;
    timeout_ms: z.ZodOptional<z.ZodNumber>;
    retries: z.ZodOptional<z.ZodNumber>;
    on_error: z.ZodOptional<z.ZodString>;
}, z.core.$loose>;
export type WorkflowNode = z.infer<typeof WorkflowNodeSchema>;
export declare const StandardEdgeSchema: z.ZodObject<{
    from: z.ZodString;
    to: z.ZodString;
    type: z.ZodLiteral<"standard">;
}, z.core.$strip>;
export declare const ConditionalEdgeSchema: z.ZodObject<{
    from: z.ZodString;
    type: z.ZodLiteral<"conditional">;
    condition: z.ZodObject<{
        field: z.ZodString;
        operator: z.ZodString;
        value: z.ZodUnknown;
    }, z.core.$strip>;
    routes: z.ZodObject<{
        true: z.ZodString;
        false: z.ZodString;
    }, z.core.$strip>;
    maxRetries: z.ZodOptional<z.ZodNumber>;
    onExhausted: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const ParallelEdgeSchema: z.ZodObject<{
    from: z.ZodString;
    type: z.ZodLiteral<"parallel">;
    targets: z.ZodArray<z.ZodString>;
    join: z.ZodString;
}, z.core.$strip>;
export declare const EdgeSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    from: z.ZodString;
    to: z.ZodString;
    type: z.ZodLiteral<"standard">;
}, z.core.$strip>, z.ZodObject<{
    from: z.ZodString;
    type: z.ZodLiteral<"conditional">;
    condition: z.ZodObject<{
        field: z.ZodString;
        operator: z.ZodString;
        value: z.ZodUnknown;
    }, z.core.$strip>;
    routes: z.ZodObject<{
        true: z.ZodString;
        false: z.ZodString;
    }, z.core.$strip>;
    maxRetries: z.ZodOptional<z.ZodNumber>;
    onExhausted: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    from: z.ZodString;
    type: z.ZodLiteral<"parallel">;
    targets: z.ZodArray<z.ZodString>;
    join: z.ZodString;
}, z.core.$strip>], "type">;
export type StandardEdge = z.infer<typeof StandardEdgeSchema>;
export type ConditionalEdge = z.infer<typeof ConditionalEdgeSchema>;
export type ParallelEdge = z.infer<typeof ParallelEdgeSchema>;
export type Edge = z.infer<typeof EdgeSchema>;
export declare const WorkflowSchema: z.ZodObject<{
    orinocoflow_version: z.ZodOptional<z.ZodString>;
    graph_id: z.ZodString;
    entry_point: z.ZodString;
    nodes: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodString;
        timeout_ms: z.ZodOptional<z.ZodNumber>;
        retries: z.ZodOptional<z.ZodNumber>;
        on_error: z.ZodOptional<z.ZodString>;
    }, z.core.$loose>>;
    edges: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        from: z.ZodString;
        to: z.ZodString;
        type: z.ZodLiteral<"standard">;
    }, z.core.$strip>, z.ZodObject<{
        from: z.ZodString;
        type: z.ZodLiteral<"conditional">;
        condition: z.ZodObject<{
            field: z.ZodString;
            operator: z.ZodString;
            value: z.ZodUnknown;
        }, z.core.$strip>;
        routes: z.ZodObject<{
            true: z.ZodString;
            false: z.ZodString;
        }, z.core.$strip>;
        maxRetries: z.ZodOptional<z.ZodNumber>;
        onExhausted: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        from: z.ZodString;
        type: z.ZodLiteral<"parallel">;
        targets: z.ZodArray<z.ZodString>;
        join: z.ZodString;
    }, z.core.$strip>], "type">>;
}, z.core.$strip>;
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
export declare function parse(raw: unknown): Workflow;
export declare const NodeSpecSchema: z.ZodObject<{
    node_type: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    config: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodObject<{
        type: z.ZodOptional<z.ZodString>;
        required: z.ZodOptional<z.ZodBoolean>;
        description: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>>;
    inputs: z.ZodOptional<z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        type: z.ZodOptional<z.ZodString>;
        description: z.ZodOptional<z.ZodString>;
        required: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>>;
    outputs: z.ZodOptional<z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        type: z.ZodOptional<z.ZodString>;
        description: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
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
export declare function parseNodeSpec(raw: unknown): NodeSpec;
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
export type WorkflowEvent = {
    type: "workflow_start";
    workflowId: string;
    entryPoint: string;
    runId: string;
} | {
    type: "node_start";
    nodeId: string;
    nodeType: string;
    state: WorkflowState;
} | {
    type: "node_complete";
    nodeId: string;
    nodeType: string;
    state: WorkflowState;
    durationMs: number;
} | {
    type: "edge_taken";
    from: string;
    to: string;
    edgeType: "standard" | "conditional" | "error";
    conditionResult?: boolean;
    retriesExhausted?: boolean;
    onExhausted?: string;
}
/** Emitted by a handler through `ctx.emit(data)`. */
 | {
    type: "node_log";
    nodeId: string;
    nodeType: string;
    data: unknown;
}
/** A handler attempt failed and the node will run again (`attempt` is the attempt that failed, 1-based). */
 | {
    type: "node_retry";
    nodeId: string;
    nodeType: string;
    attempt: number;
    error: Error;
}
/** A handler failed after all attempts and execution follows the node's `on_error` route. */
 | {
    type: "node_failed";
    nodeId: string;
    nodeType: string;
    error: Error;
    attempts: number;
    durationMs: number;
} | {
    type: "parallel_fork";
    from: string;
    targets: string[];
    join: string;
} | {
    type: "parallel_join";
    from: string;
    join: string;
    targets: string[];
} | {
    type: "parallel_branch_error";
    branchEntry: string;
    join: string;
    error: Error;
} | {
    type: "workflow_complete";
    finalState: WorkflowState;
    durationMs: number;
} | {
    type: "workflow_suspended";
    nodeId: string;
} | {
    type: "workflow_resume";
} | {
    type: "error";
    nodeId?: string;
    error: Error;
};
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
export type WorkflowResult<S = WorkflowState> = {
    status: "completed";
    state: S;
    trace: WorkflowEvent[];
} | {
    status: "suspended";
    snapshot: SuspendedExecution<S>;
    trace: WorkflowEvent[];
};
