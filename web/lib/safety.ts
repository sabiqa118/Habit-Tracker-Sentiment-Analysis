import shared from "./safety-patterns.json";

// Fallback for when the ML service is unreachable (e.g. Cloud Run is starting up from zero):
// the crisis check must still run, so someone in distress still sees support resources.
// Same patterns as ml/app/safety.py; CI fails if the two JSON copies differ.
const RE = new RegExp(shared.patterns.join("|"), "i");

export function needsSupport(text: string): boolean {
  return RE.test(text);
}
