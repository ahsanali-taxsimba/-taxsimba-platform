/**
 * SIMBA AI Node server.
 *
 * Dual-run with Python:
 *   - Python (uvicorn): typically PORT 8090
 *   - Node (this file): defaults to PORT||8091 so both can run side-by-side
 *
 * Override with PORT=8090 if Node should take the primary port after cutover.
 */
import "dotenv/config";
import { createApp } from "./app.js";
import { createSettings } from "./config/settings.js";
import { assertBootOrThrow } from "./config/boot_guard.js";
import { VERSION, releaseIdentity } from "./version.js";
import { startHmrcScheduler } from "./knowledge/monitor/service.js";
import { startCatalogueScheduler } from "./catalog/sync/service.js";
import { ensureRuntimeDirs } from "./ops/runtime_paths.js";

const settings = createSettings();
assertBootOrThrow(settings);
ensureRuntimeDirs();
const app = createApp(settings);

const port = Number(process.env.PORT || 8091);
// Bind loopback by default; externally accessible hosts must set HOST=0.0.0.0 explicitly.
const host = process.env.HOST || "127.0.0.1";

app.listen(port, host, () => {
  const id = releaseIdentity();
  console.log(
    `SIMBA AI Node listening on http://${host}:${port} (v${VERSION}, sha=${id.git_sha_short}, env=${settings.conciergeEnv}, llm=${settings.useMockLlm ? "mock" : "openai"})`,
  );
  console.log(
    `Dual-run tip: Python often uses :8090; Node defaults to :8091. Set PORT to override.`,
  );
  const hmrc = startHmrcScheduler();
  const catalog = startCatalogueScheduler();
  console.log(
    `Dynamic systems: hmrc_monitor=${hmrc.enabled ? `on/${hmrc.interval_ms}ms` : "off"} catalogue_sync=${catalog.enabled ? `on/${catalog.interval_ms}ms` : "off"}`,
  );
});
