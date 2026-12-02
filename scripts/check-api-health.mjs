// Health returns a diagnostic body even when degraded. Container readiness must
// inspect it so Compose cannot start the web service against a broken API.
try {
  const response = await fetch('http://127.0.0.1:4000/api/v1/health', {
    signal: AbortSignal.timeout(5000),
  });
  const health = await response.json();
  if (!response.ok || health.status !== 'ok') process.exitCode = 1;
} catch {
  process.exitCode = 1;
}
