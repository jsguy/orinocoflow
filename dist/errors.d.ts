export declare class NodeNotFoundError extends Error {
    readonly nodeId: string;
    constructor(nodeId: string);
}
export declare class HandlerError extends Error {
    readonly nodeId: string;
    constructor(nodeId: string, cause: unknown);
}
/**
 * A node's handler ran longer than its `timeout_ms`. Extends {@link HandlerError}, so
 * `instanceof HandlerError` checks and `on_error` routing treat it like any handler failure.
 */
export declare class NodeTimeoutError extends HandlerError {
    readonly timeoutMs: number;
    constructor(nodeId: string, timeoutMs: number);
}
export declare class WorkflowCycleError extends Error {
    readonly maxSteps: number;
    constructor(maxSteps: number);
}
export declare class WorkflowAbortedError extends Error {
    constructor();
}
export declare class InvalidEdgeError extends Error {
    constructor(message: string);
}
export declare class SubWorkflowNotFoundError extends Error {
    readonly workflowId: string;
    constructor(workflowId: string);
}
export declare class WorkflowConfigurationError extends Error {
    constructor(message: string);
}
export declare class ParallelBranchDidNotConvergeError extends Error {
    readonly branchEntry: string;
    readonly expectedJoin: string;
    readonly actualTerminal: string | undefined;
    constructor(branchEntry: string, expectedJoin: string, actualTerminal: string | undefined);
}
