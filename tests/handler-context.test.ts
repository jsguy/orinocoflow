import { describe, it, expect } from "vitest";
import { runWorkflow, resumeWorkflow } from "../src/execute.js";
import { parse } from "../src/schemas.js";
import { validateParallelWorkflow } from "../src/validate.js";
import {
  HandlerError,
  NodeTimeoutError,
  WorkflowAbortedError,
  WorkflowConfigurationError,
} from "../src/errors.js";
import type { HandlerContext } from "../src/execute.js";
import type { WorkflowNode, WorkflowState } from "../src/schemas.js";

const single = (node: Record<string, unknown>) =>
  parse({ graph_id: "g", entry_point: "a", nodes: [{ id: "a", type: "t", ...node }], edges: [] });

/** A handler that waits until `ctx.signal` aborts (honours cancellation). */
const waitForAbort = (_n: WorkflowNode, _s: WorkflowState, ctx: HandlerContext) =>
  new Promise<WorkflowState>((_, reject) => {
    ctx.signal.addEventListener("abort", () => reject(new Error("AbortError")), { once: true });
  });

/** A handler that ignores cancellation and never settles. */
const hang = () => new Promise<WorkflowState>(() => {});

describe("handler context", () => {
  it("keeps two-argument handlers working", async () => {
    const res = await runWorkflow(single({}), { n: 1 }, {
      handlers: { t: async (_n, s) => ({ ...s, n: (s.n as number) + 1 }) },
    });
    expect(res.status === "completed" && res.state.n).toBe(2);
  });

  it("passes signal, runId, prefixed nodeId and attempt", async () => {
    const seen: HandlerContext[] = [];
    const res = await runWorkflow(single({}), {}, {
      runId: "run-42",
      handlers: { t: async (_n, s, ctx) => (seen.push(ctx), s) },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0].runId).toBe("run-42");
    expect(seen[0].nodeId).toBe("a");
    expect(seen[0].attempt).toBe(1);
    expect(seen[0].signal).toBeInstanceOf(AbortSignal);
    const start = res.trace.find((e) => e.type === "workflow_start");
    expect(start && start.type === "workflow_start" && start.runId).toBe("run-42");
  });

  it("generates a runId when none is given", async () => {
    let runId = "";
    await runWorkflow(single({}), {}, { handlers: { t: async (_n, s, ctx) => ((runId = ctx.runId), s) } });
    expect(runId).toMatch(/.{8,}/);
  });

  it("prefixes ctx.nodeId inside sub-workflows and shares the runId", async () => {
    const parent = parse({
      graph_id: "p",
      entry_point: "sub",
      nodes: [{ id: "sub", type: "sub_workflow", workflow_id: "child" }],
      edges: [],
    });
    const child = { graph_id: "child", entry_point: "inner", nodes: [{ id: "inner", type: "t" }], edges: [] };
    const seen: HandlerContext[] = [];
    await runWorkflow(parent, {}, {
      runId: "r1",
      registry: { child },
      handlers: { t: async (_n, s, ctx) => (seen.push(ctx), s) },
    });
    expect(seen[0].nodeId).toBe("sub/inner");
    expect(seen[0].runId).toBe("r1");
  });

  it("ctx.emit produces node_log events", async () => {
    const res = await runWorkflow(single({}), {}, {
      handlers: { t: async (_n, s, ctx) => (ctx.emit({ msg: "hello" }), s) },
    });
    const log = res.trace.find((e) => e.type === "node_log");
    expect(log).toEqual({ type: "node_log", nodeId: "a", nodeType: "t", data: { msg: "hello" } });
  });

  it("aborting the run aborts ctx.signal mid-handler and throws WorkflowAbortedError", async () => {
    const controller = new AbortController();
    let handlerSignal: AbortSignal | undefined;
    const run = runWorkflow(single({}), {}, {
      signal: controller.signal,
      handlers: {
        t: (n, s, ctx) => {
          handlerSignal = ctx.signal;
          return waitForAbort(n, s, ctx);
        },
      },
    });
    setTimeout(() => controller.abort(), 10);
    await expect(run).rejects.toBeInstanceOf(WorkflowAbortedError);
    expect(handlerSignal?.aborted).toBe(true);
  });

  it("aborting stops waiting even for a handler that ignores the signal", async () => {
    const controller = new AbortController();
    const run = runWorkflow(single({}), {}, { signal: controller.signal, handlers: { t: hang } });
    setTimeout(() => controller.abort(), 10);
    await expect(run).rejects.toBeInstanceOf(WorkflowAbortedError);
  });
});

describe("timeout_ms", () => {
  it("fails the node with NodeTimeoutError and aborts ctx.signal", async () => {
    let handlerSignal: AbortSignal | undefined;
    const run = runWorkflow(single({ timeout_ms: 20 }), {}, {
      handlers: {
        t: (n, s, ctx) => {
          handlerSignal = ctx.signal;
          return waitForAbort(n, s, ctx);
        },
      },
    });
    const err = await run.catch((e) => e);
    expect(err).toBeInstanceOf(NodeTimeoutError);
    expect(err).toBeInstanceOf(HandlerError);
    expect(err.nodeId).toBe("a");
    expect(err.timeoutMs).toBe(20);
    expect(handlerSignal?.aborted).toBe(true);
    expect(handlerSignal?.reason).toBeInstanceOf(NodeTimeoutError);
  });

  it("fails a handler that ignores the signal", async () => {
    await expect(runWorkflow(single({ timeout_ms: 20 }), {}, { handlers: { t: hang } })).rejects.toBeInstanceOf(
      NodeTimeoutError,
    );
  });

  it("does not affect handlers that finish in time", async () => {
    const res = await runWorkflow(single({ timeout_ms: 1000 }), {}, {
      handlers: { t: async (_n, s) => ({ ...s, ok: true }) },
    });
    expect(res.status === "completed" && res.state.ok).toBe(true);
  });

  it("applies inside parallel branches", async () => {
    const wf = parse({
      graph_id: "p",
      entry_point: "fork",
      nodes: [
        { id: "fork", type: "ok" },
        { id: "slow", type: "hang", timeout_ms: 20 },
        { id: "fast", type: "ok" },
        { id: "join", type: "ok" },
      ],
      edges: [
        { from: "fork", type: "parallel", targets: ["slow", "fast"], join: "join" },
        { from: "slow", to: "join", type: "standard" },
        { from: "fast", to: "join", type: "standard" },
      ],
    });
    await expect(
      runWorkflow(wf, {}, { handlers: { ok: async (_n, s) => s, hang } }),
    ).rejects.toBeInstanceOf(NodeTimeoutError);
  });
});

describe("retries", () => {
  it("re-runs a failing handler and emits node_retry", async () => {
    let calls = 0;
    const res = await runWorkflow(single({ retries: 2 }), {}, {
      handlers: {
        t: async (_n, s, ctx) => {
          calls++;
          if (ctx.attempt < 3) throw new Error("flaky");
          return { ...s, attempt: ctx.attempt };
        },
      },
    });
    expect(calls).toBe(3);
    expect(res.status === "completed" && res.state.attempt).toBe(3);
    expect(res.trace.filter((e) => e.type === "node_retry")).toHaveLength(2);
  });

  it("throws HandlerError when retries run out and there is no on_error", async () => {
    let calls = 0;
    const run = runWorkflow(single({ retries: 1 }), {}, {
      handlers: { t: async () => (calls++, Promise.reject(new Error("boom"))) },
    });
    await expect(run).rejects.toBeInstanceOf(HandlerError);
    expect(calls).toBe(2);
  });

  it("retries a timed-out attempt with a fresh signal", async () => {
    const signals: AbortSignal[] = [];
    const res = await runWorkflow(single({ retries: 1, timeout_ms: 20 }), {}, {
      handlers: {
        t: (n, s, ctx) => {
          signals.push(ctx.signal);
          return ctx.attempt === 1 ? waitForAbort(n, s, ctx) : Promise.resolve(s);
        },
      },
    });
    expect(res.status).toBe("completed");
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it("does not retry after the run is aborted", async () => {
    const controller = new AbortController();
    let calls = 0;
    const run = runWorkflow(single({ retries: 5 }), {}, {
      signal: controller.signal,
      handlers: { t: (n, s, ctx) => (calls++, waitForAbort(n, s, ctx)) },
    });
    setTimeout(() => controller.abort(), 10);
    await expect(run).rejects.toBeInstanceOf(WorkflowAbortedError);
    expect(calls).toBe(1);
  });
});

describe("on_error", () => {
  const routed = (extra: Record<string, unknown> = {}) =>
    parse({
      graph_id: "g",
      entry_point: "lookup",
      nodes: [
        { id: "lookup", type: "lookup", on_error: "fallback", ...extra },
        { id: "answer", type: "answer" },
        { id: "fallback", type: "fallback" },
      ],
      edges: [{ from: "lookup", to: "answer", type: "standard" }],
    });

  const handlers = {
    lookup: async () => {
      throw new Error("option not found");
    },
    answer: async (_n: WorkflowNode, s: WorkflowState) => ({ ...s, said: "found" }),
    fallback: async (_n: WorkflowNode, s: WorkflowState) => ({ ...s, said: `sorry: ${(s.__error__ as { message: string }).message}` }),
  };

  it("routes a failed node to on_error and records __error__", async () => {
    const res = await runWorkflow(routed(), { q: "x" }, { handlers });
    expect(res.status).toBe("completed");
    if (res.status !== "completed") return;
    expect(res.state.said).toBe("sorry: option not found");
    expect(res.state.q).toBe("x");
    expect(res.state.__error__).toEqual({
      nodeId: "lookup",
      nodeType: "lookup",
      name: "HandlerError",
      message: "option not found",
      attempts: 1,
    });
    const types = res.trace.map((e) => e.type);
    expect(types).toContain("node_failed");
    expect(types).not.toContain("error");
    const edge = res.trace.find((e) => e.type === "edge_taken");
    expect(edge).toMatchObject({ from: "lookup", to: "fallback", edgeType: "error" });
  });

  it("routes timeouts too", async () => {
    const res = await runWorkflow(routed({ timeout_ms: 20 }), {}, { handlers: { ...handlers, lookup: hang } });
    expect(res.status === "completed" && res.state.__error__).toMatchObject({
      name: "NodeTimeoutError",
      message: "timed out after 20 ms",
    });
  });

  it("routes only after retries are used up", async () => {
    const res = await runWorkflow(routed({ retries: 2 }), {}, { handlers });
    expect(res.status === "completed" && res.state.__error__).toMatchObject({ attempts: 3 });
  });

  it("does not route a successful node", async () => {
    const res = await runWorkflow(routed(), {}, { handlers: { ...handlers, lookup: async (_n, s) => s } });
    expect(res.status === "completed" && res.state.said).toBe("found");
  });

  it("does not route a missing handler (configuration bug)", async () => {
    const { lookup: _omit, ...rest } = handlers;
    await expect(runWorkflow(routed(), {}, { handlers: rest })).rejects.toBeInstanceOf(HandlerError);
  });

  it("does not route an abort", async () => {
    const controller = new AbortController();
    const run = runWorkflow(routed(), {}, { signal: controller.signal, handlers: { ...handlers, lookup: hang } });
    setTimeout(() => controller.abort(), 10);
    await expect(run).rejects.toBeInstanceOf(WorkflowAbortedError);
  });

  it("records enteredViaEdge when the error route reaches an interrupt", async () => {
    const wf = parse({
      graph_id: "g",
      entry_point: "a",
      nodes: [
        { id: "a", type: "fail", on_error: "ask" },
        { id: "ask", type: "interrupt" },
        { id: "done", type: "ok" },
      ],
      edges: [{ from: "ask", to: "done", type: "standard" }],
    });
    const h = { fail: async () => Promise.reject(new Error("nope")), ok: async (_n: WorkflowNode, s: WorkflowState) => s };
    const res = await runWorkflow(wf, {}, { handlers: h });
    expect(res.status).toBe("suspended");
    if (res.status !== "suspended") return;
    expect(res.snapshot.enteredViaEdge).toEqual({ from: "a", to: "ask", edgeType: "error" });
    const resumed = await resumeWorkflow(res.snapshot, { handlers: h });
    expect(resumed.status).toBe("completed");
  });
});

describe("validation of failure options", () => {
  const wf = (nodes: Record<string, unknown>[], edges: unknown[] = []) =>
    parse({ graph_id: "g", entry_point: "a", nodes, edges });

  it("rejects an unknown on_error target", () => {
    expect(() => validateParallelWorkflow(wf([{ id: "a", type: "t", on_error: "nope" }]))).toThrow(
      WorkflowConfigurationError,
    );
  });

  it("rejects on_error pointing at the node itself", () => {
    expect(() => validateParallelWorkflow(wf([{ id: "a", type: "t", on_error: "a" }]))).toThrow(/itself/);
  });

  it("rejects failure options on interrupt and sub_workflow nodes", () => {
    expect(() => validateParallelWorkflow(wf([{ id: "a", type: "interrupt", timeout_ms: 5 }]))).toThrow(
      /handler nodes only/,
    );
    expect(() =>
      validateParallelWorkflow(wf([{ id: "a", type: "sub_workflow", workflow_id: "x", retries: 1 }])),
    ).toThrow(/handler nodes only/);
  });

  it("rejects invalid field types at parse time", () => {
    expect(() => single({ timeout_ms: -1 })).toThrow();
    expect(() => single({ retries: 1.5 })).toThrow();
  });

  const parallel = (overrides: Record<string, Record<string, unknown>>) =>
    wf(
      [
        { id: "a", type: "t" },
        { id: "b1", type: "t", ...overrides.b1 },
        { id: "b2", type: "t" },
        { id: "j", type: "t" },
        { id: "out", type: "t", ...overrides.out },
      ],
      [
        { from: "a", type: "parallel", targets: ["b1", "b2"], join: "j" },
        { from: "b1", to: "j", type: "standard" },
        { from: "b2", to: "j", type: "standard" },
        { from: "j", to: "out", type: "standard" },
      ],
    );

  it("rejects on_error inside a parallel branch", () => {
    expect(() => validateParallelWorkflow(parallel({ b1: { on_error: "out" } }))).toThrow(/parallel branch/);
  });

  it("rejects on_error that targets a parallel branch or join", () => {
    expect(() => validateParallelWorkflow(parallel({ out: { on_error: "j" } }))).toThrow(/parallel region/);
    expect(() => validateParallelWorkflow(parallel({ out: { on_error: "b2" } }))).toThrow(/parallel region/);
  });

  it("allows timeout_ms and retries inside a parallel branch", () => {
    expect(() => validateParallelWorkflow(parallel({ b1: { timeout_ms: 100, retries: 1 } }))).not.toThrow();
  });
});
