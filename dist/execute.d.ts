import type { Workflow, WorkflowState, WorkflowEvent, WorkflowNode, WorkflowResult, SuspendedExecution } from "./schemas.js";
/**
 * Third argument passed to every handler. Two-argument handlers `(node, state)` keep working.
 */
export interface HandlerContext {
    /**
     * Aborts when the run is cancelled (`options.signal`), when a sibling parallel branch fails,
     * or when the node's `timeout_ms` elapses. Pass it to fetch, sockets or child processes.
     */
    signal: AbortSignal;
    /** Id of this run: `options.runId`, or generated per `runWorkflow` / `resumeWorkflow` call. */
    runId: string;
    /** Node id as it appears in events (prefixed inside sub-workflows and parallel branches). */
    nodeId: string;
    /** 1-based attempt number; above 1 only when the node has `retries`. */
    attempt: number;
    /** Emit a `node_log` event carrying `data` for this node. */
    emit: (data: unknown) => void;
}
/** A node handler. Keyed by node `type` in {@link RunOptions.handlers}. */
export type NodeHandler = (node: WorkflowNode, state: WorkflowState, ctx: HandlerContext) => Promise<WorkflowState>;
/**
 * Options for {@link runWorkflow} and {@link runWorkflowStream}. Handlers are keyed by **node `type`**, not node id.
 *
 * @example
 * ```ts
 * import { parse, runWorkflow } from "orinocoflow";
 *
 * const wf = parse({
 *   graph_id: "g",
 *   entry_point: "n",
 *   nodes: [{ id: "n", type: "alpha" }],
 *   edges: [],
 * });
 * await runWorkflow(wf, {}, {
 *   handlers: { alpha: async (_node, state) => ({ ...state, ok: true }) },
 *   onEvent: (e) => console.log(e.type),
 * });
 * ```
 */
export interface RunOptions {
    handlers: Record<string, NodeHandler>;
    /** workflow_id → raw JSON for sub_workflow nodes */
    registry?: Record<string, unknown>;
    /** Cycle guard. Default: 1000 */
    maxSteps?: number;
    /** Cancellation signal. Also reaches handlers through `ctx.signal`. */
    signal?: AbortSignal;
    /** Run id passed to handlers as `ctx.runId` and reported on `workflow_start`. Default: generated. */
    runId?: string;
    /** Called with each event as execution proceeds (callback-based streaming) */
    onEvent?: (event: WorkflowEvent) => void;
    /** Internal: prefix for sub-workflow event nodeIds */
    _nodeIdPrefix?: string;
    /** How to merge branch end states after a parallel fork. Default "strict".
     *  Pass a function for full control: receives (branchStates, preForkState) and returns merged state. */
    parallelMerge?: "strict" | "overwrite" | ((branchStates: WorkflowState[], preForkState: WorkflowState) => WorkflowState);
    /** @internal abort when another parallel branch fails (fail-fast) */
    _parallelSiblingAbort?: AbortSignal;
}
/**
 * Options for {@link resumeWorkflow}. Same handler/registry/event shape as {@link RunOptions}.
 */
export interface ResumeOptions {
    /** Additional state to merge onto the snapshot state (takes precedence) */
    state?: WorkflowState;
    handlers: RunOptions["handlers"];
    registry?: RunOptions["registry"];
    maxSteps?: RunOptions["maxSteps"];
    signal?: RunOptions["signal"];
    runId?: RunOptions["runId"];
    onEvent?: RunOptions["onEvent"];
    parallelMerge?: RunOptions["parallelMerge"];
}
/**
 * Execute a workflow from `entry_point` to completion, suspension, or error.
 * Events are collected in the returned `trace`; also pass `onEvent` for live callbacks.
 *
 * @param workflow - Parsed workflow (use `parse()` or `compileFile()` from `"orinocoflow/compile"`).
 * @param initialState - Arbitrary JSON-serializable state passed to the first node.
 * @param options - Handlers and optional streaming / limits / parallel merge.
 * @returns Completed or suspended result with full event trace.
 * @example
 * ```ts
 * import { parse, runWorkflow } from "orinocoflow";
 *
 * const workflow = parse({
 *   graph_id: "g",
 *   entry_point: "a",
 *   nodes: [
 *     { id: "a", type: "t" },
 *     { id: "b", type: "t" },
 *   ],
 *   edges: [{ from: "a", to: "b", type: "standard" }],
 * });
 * const { status, state } = await runWorkflow(workflow, { n: 1 }, {
 *   handlers: { t: async (_node, s) => ({ ...s, n: (s.n as number) + 1 }) },
 * });
 * ```
 */
export declare function runWorkflow(workflow: Workflow, initialState: WorkflowState, options: RunOptions): Promise<WorkflowResult>;
/**
 * Resume a previously suspended workflow from its snapshot.
 * Optionally merge additional state (`options.state` takes precedence over `snapshot.state`).
 *
 * @param snapshot - Persisted {@link SuspendedExecution} from a prior run.
 * @param options - Handlers and optional streaming (same as run).
 * @returns Completed or suspended result with trace.
 * @example
 * ```ts
 * import { resumeWorkflow } from "orinocoflow";
 * import type { SuspendedExecution } from "orinocoflow";
 *
 * async function resume(snap: SuspendedExecution) {
 *   return resumeWorkflow(snap, {
 *     handlers: { myType: async (_n, s) => s },
 *   });
 * }
 * ```
 */
export declare function resumeWorkflow(snapshot: SuspendedExecution, options: ResumeOptions): Promise<WorkflowResult>;
/**
 * Same execution as {@link runWorkflow}, but events are consumed with `for await` instead of `onEvent`.
 *
 * @param workflow - Parsed workflow.
 * @param initialState - Initial state.
 * @param options - Handlers and options (onEvent is optional; stream is primary).
 * @returns Async iterable of {@link WorkflowEvent}.
 * @example
 * ```ts
 * import { parse, runWorkflowStream } from "orinocoflow";
 *
 * const workflow = parse({
 *   graph_id: "g",
 *   entry_point: "a",
 *   nodes: [{ id: "a", type: "t" }],
 *   edges: [],
 * });
 * for await (const event of runWorkflowStream(workflow, {}, { handlers: { t: async (_n, s) => s } } })) {
 *   if (event.type === "workflow_complete") console.log(event.finalState);
 * }
 * ```
 */
export declare function runWorkflowStream(workflow: Workflow, initialState: WorkflowState, options: RunOptions): AsyncIterable<WorkflowEvent>;
