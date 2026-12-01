/** SIMBA AI backend version — parity with Python app.__version__. */
export const VERSION = "0.5.0-rc1";

/** Build-time / runtime release identity (never secrets). */
export function releaseIdentity(): {
  version: string;
  git_sha: string;
  git_sha_short: string;
  build_time: string | null;
  release_channel: string;
} {
  const sha = (
    process.env.SIMBA_GIT_SHA ||
    process.env.GIT_SHA ||
    process.env.COMMIT_SHA ||
    process.env.SOURCE_VERSION ||
    "unknown"
  ).trim();
  return {
    version: VERSION,
    git_sha: sha,
    git_sha_short: sha === "unknown" ? "unknown" : sha.slice(0, 12),
    build_time: (process.env.SIMBA_BUILD_TIME || "").trim() || null,
    release_channel: (
      process.env.SIMBA_RELEASE_CHANNEL ||
      process.env.CONCIERGE_ENV ||
      "development"
    ).trim(),
  };
}
