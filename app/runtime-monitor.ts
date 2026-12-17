import { channel } from "node:diagnostics_channel";
import type { IncomingMessage, ServerResponse } from "node:http";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { heartbeat, monitorState, observe } from "./performance.ts";

export function registerMonitor() {
  const state = monitorState();
  if (state.registered) return;
  state.registered = true;
  channel("http.server.request.start").subscribe((message) => {
    const { request, response } = message as {
      request: IncomingMessage;
      response: ServerResponse;
    };
    observe(request, response);
  });
  const h = monitorEventLoopDelay({ resolution: 20 });
  h.enable();
  let prev = performance.eventLoopUtilization();
  heartbeat(0, 0, 0);
  setInterval(() => {
    const elu = performance.eventLoopUtilization(prev);
    prev = performance.eventLoopUtilization();
    heartbeat(
      Math.round(h.max / 1e6),
      Number(elu.utilization.toFixed(3)),
      Math.round(h.percentile(95) / 1e6),
    );
    h.reset();
  }, 60000).unref();
}
