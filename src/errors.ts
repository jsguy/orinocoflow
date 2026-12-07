export class NodeNotFoundError extends Error {
  constructor(public readonly nodeId: string) {
    super(`Node not found: "${nodeId}"`);
    this.name = "NodeNotFoundError";
  }
}

export class HandlerError extends Error {
  constructor(
    public readonly nodeId: string,
    cause: unknown,
  ) {
    super(
      `Handler failed for node "${nodeId}": ${cause instanceof Error ? cause.message : String(cause)}`,
    );
    this.name = "HandlerError";
    this.cause = cause;
  }
}

/**
 * A node's handler ran longer than its `timeout_ms`. Extends {@link HandlerError}, so
 * `instanceof HandlerError` checks and `on_error` routing treat it like any handler failure.
 */
export class NodeTimeoutError extends HandlerError {
  constructor(
    nodeId: string,
    public readonly timeoutMs: number,
  ) {
    super(nodeId, new Error(`timed out after ${timeoutMs} ms`));
    this.name = "NodeTimeoutError";
  }
}

export class WorkflowCycleError extends Error {
  constructor(public readonly maxSteps: number) {
    super(`Workflow exceeded maxSteps limit of ${maxSteps}. Possible cycle detected.`);
    this.name = "WorkflowCycleError";
  }
}

export class WorkflowAbortedError extends Error {
  constructor() {
    super("Workflow execution was aborted.");
    this.name = "WorkflowAbortedError";
  }
}

export class InvalidEdgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidEdgeError";
  }
}

export class SubWorkflowNotFoundError extends Error {
  constructor(public readonly workflowId: string) {
    super(`Sub-workflow not found in registry: "${workflowId}"`);
    this.name = "SubWorkflowNotFoundError";
  }
}

export class WorkflowConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkflowConfigurationError";
  }
}

export class ParallelBranchDidNotConvergeError extends Error {
  constructor(
    public readonly branchEntry: string,
    public readonly expectedJoin: string,
    public readonly actualTerminal: string | undefined,
  ) {
    super(
      `Parallel branch from "${branchEntry}" did not converge to join "${expectedJoin}"` +
        (actualTerminal !== undefined ? ` (ended at "${actualTerminal}")` : " (no successor to join)"),
    );
    this.name = "ParallelBranchDidNotConvergeError";
  }
}
