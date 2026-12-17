export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.ACADEMY_MONITOR === "1"
  ) {
    const { registerMonitor } = await import("./app/runtime-monitor");
    registerMonitor();
  }
}
