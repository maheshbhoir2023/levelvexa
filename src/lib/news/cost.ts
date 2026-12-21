import "server-only";

/**
 * List prices in US dollars per 1 million tokens: input, output, cached input.
 * Update these if a provider changes its prices. The real bill is in the provider's console.
 */
const CLAUDE: Record<string, [number, number, number]> = {
  "claude-fable-5-2": [8, 40, 0.2],
  "claude-fable-5-1": [10, 50, 0.25],
  "claude-fable-5": [10, 50, 1],
  "claude-opus-5-5": [4, 20, 0.2],
  "claude-opus-5": [5, 25, 0.5],
  "claude-sonnet-5-5": [2, 10, 0.1],
  "claude-sonnet-5": [2, 10, 0.2],
  "claude-haiku-5-5": [0.5, 2.5, 0.05], // the price for long prompts
};
const UNKNOWN: [number, number, number] = [10, 50, 1]; // high on purpose, so the budget still protects you
const CACHE_WRITE = 1.25; // times the input price
const PER_SEARCH = 0.01;
const IMAGE = { input: 5, output: 30 };
const PER_IMAGE: Record<string, number> = { low: 0.01, medium: 0.06, high: 0.25 }; // only if the provider reports no usage

export const newsModel = () => process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/** What one job used. `cost` is an estimate in US dollars. */
export type Usage = { model: string | null; input: number; output: number; searches: number; images: number; cost: number };
export const newUsage = (): Usage => ({ model: null, input: 0, output: 0, searches: 0, images: 0, cost: 0 });

export function addUsage(total: Usage, u: Usage) {
  total.model = u.model ?? total.model;
  total.input += u.input;
  total.output += u.output;
  total.searches += u.searches;
  total.images += u.images;
  total.cost += u.cost;
}

export function claudeUsage(
  model: string,
  u: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
    server_tool_use?: { web_search_requests: number } | null;
  },
): Usage {
  const [input, output, cached] = CLAUDE[model] ?? UNKNOWN;
  const write = u.cache_creation_input_tokens ?? 0;
  const read = u.cache_read_input_tokens ?? 0;
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  return {
    model,
    input: u.input_tokens + write + read,
    output: u.output_tokens,
    searches,
    images: 0,
    cost: (u.input_tokens * input + write * input * CACHE_WRITE + read * cached + u.output_tokens * output) / 1_000_000 + searches * PER_SEARCH,
  };
}

export function imageUsage(model: string, quality: string, u?: { input_tokens?: number; output_tokens?: number } | null): Usage {
  const input = Number(u?.input_tokens) || 0;
  const output = Number(u?.output_tokens) || 0;
  return {
    model,
    input,
    output,
    searches: 0,
    images: 1,
    cost: output ? (input * IMAGE.input + output * IMAGE.output) / 1_000_000 : (PER_IMAGE[quality] ?? 0.3),
  };
}
