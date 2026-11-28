/** Minimum Node for this repo. Node 22.13+ is what `npm start` accepts. */
export const MIN_NODE = "22.13.0";

export function nodeSatisfies(version, minimum = MIN_NODE) {
  const parse = (value) =>
    String(value)
      .replace(/^v/, "")
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);
  const current = parse(version);
  const min = parse(minimum);
  for (let index = 0; index < 3; index += 1) {
    const left = current[index] ?? 0;
    const right = min[index] ?? 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return true;
}

export function nodeVersionMessage(version) {
  return [
    `Origin Engine needs Node.js ${MIN_NODE} or newer. This machine has ${version}.`,
    "On macOS, install Node 22 from https://nodejs.org or run: nvm install 22",
    "Then run: npm install && npm test && npm start",
  ].join("\n");
}
