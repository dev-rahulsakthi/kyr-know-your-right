const baseUrl = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");

async function main() {
  try {
    const res = await fetch(`${baseUrl}/api/health?deep=1`);
    if (!res.ok) {
      console.error(`Preflight failed: HTTP ${res.status}`);
      process.exit(1);
    }
    const data = await res.json();
    const services = data.services || {};
    let anyConfiguredUnreachable = false;

    for (const [name, info] of Object.entries(services)) {
      const configured = Boolean(info.configured);
      const reachable = info.reachable || "not checked";
      const latency =
        typeof info.latencyMs === "number" ? `${info.latencyMs}ms` : "-";
      const ok = !configured || reachable === "yes";
      if (!ok) anyConfiguredUnreachable = true;
      console.log(
        `${ok ? "PASS" : "FAIL"}  ${name.padEnd(12)} configured=${configured ? "yes" : "no"} reachable=${reachable} latency=${latency}`
      );
    }

    if (anyConfiguredUnreachable) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Preflight request error:", err instanceof Error ? err.message : "unknown");
    process.exit(1);
  }
}

main();
