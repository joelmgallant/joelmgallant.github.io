// Nudge and return counters: a local tally in localStorage plus the global tally
// from the ball-stats API. PostHog events feed the global tally.

const ENDPOINT = 'https://api.joelmgallant.com/ball-stats';
const NUDGES_KEY = 'ballNudges';
const RETURNS_KEY = 'ballReturns';

export function totals(server, local) {
  return { nudges: server.nudges + local.nudges, returns: server.returns + local.returns };
}

async function fetchFromApi() {
  const response = await fetch(ENDPOINT);
  if (!response.ok) throw new Error(`ball-stats responded ${response.status}`);
  return response.json();
}

function captureWithPosthog(name, properties) {
  if (globalThis.posthog) globalThis.posthog.capture(name, properties);
}

export function createStats({
  nudgeEl,
  returnEl,
  storage = globalThis.localStorage,
  capture = captureWithPosthog,
  fetchStats = fetchFromApi,
}) {
  const local = {
    nudges: parseInt(storage.getItem(NUDGES_KEY) || '0', 10),
    returns: parseInt(storage.getItem(RETURNS_KEY) || '0', 10),
  };
  const server = { nudges: 0, returns: 0 };

  function show() {
    const sum = totals(server, local);
    nudgeEl.textContent = sum.nudges.toLocaleString();
    returnEl.textContent = sum.returns.toLocaleString();
  }

  function save() {
    storage.setItem(NUDGES_KEY, local.nudges);
    storage.setItem(RETURNS_KEY, local.returns);
  }

  async function load() {
    try {
      const data = await fetchStats();
      if (data.nudges != null && data.returns != null) {
        server.nudges = data.nudges;
        server.returns = data.returns;
      }
    } catch {
      // Offline or API down: the local tally is still worth showing.
    }
    show();
  }

  function recordNudge({ force, distance, wasResting }) {
    local.nudges += 1;
    save();
    show();
    capture('ball_nudged', { force: Number(force.toFixed(2)), distance: Number(distance.toFixed(1)) });
    if (wasResting) capture('ball_left_socket');
  }

  function recordReturn() {
    local.returns += 1;
    save();
    show();
    capture('ball_returned_to_socket');
  }

  return { load, recordNudge, recordReturn };
}
