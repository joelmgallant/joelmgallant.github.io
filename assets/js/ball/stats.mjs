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

// Reading localStorage itself throws when the browser blocks site data.
function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function readCount(storage, key) {
  try {
    return parseInt(storage?.getItem(key) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function createStats({
  nudgeEl,
  returnEl,
  storage = defaultStorage(),
  capture = captureWithPosthog,
  fetchStats = fetchFromApi,
}) {
  const local = {
    nudges: readCount(storage, NUDGES_KEY),
    returns: readCount(storage, RETURNS_KEY),
  };
  const server = { nudges: 0, returns: 0 };

  function show() {
    const sum = totals(server, local);
    nudgeEl.textContent = sum.nudges.toLocaleString();
    returnEl.textContent = sum.returns.toLocaleString();
  }

  function save() {
    try {
      storage?.setItem(NUDGES_KEY, local.nudges);
      storage?.setItem(RETURNS_KEY, local.returns);
    } catch {
      // Storage full or blocked: keep counting in memory.
    }
  }

  async function load() {
    show();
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
