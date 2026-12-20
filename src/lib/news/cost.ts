import "server-only";

// US dollars per 1 million tokens (input, output). Update these if Anthropic changes its prices.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
};
const PER_SEARCH = 0.01;

export const newsModel = () => process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/** Upper estimate: cached input is really billed at a lower price. Null for a model without a known price. */
export function estimateClaudeCost(u: { input_tokens: number; output_tokens: number; web_searches: number }): number | null {
  const p = PRICES[newsModel()];
  return p ? (u.input_tokens * p[0] + u.output_tokens * p[1]) / 1_000_000 + u.web_searches * PER_SEARCH : null;
}
