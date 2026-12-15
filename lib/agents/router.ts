import { intents, type Intent } from "@/lib/agents/intents";
import type { Plan } from "@/lib/agents/run";

const THRESHOLD = 4;

export interface Match { intent: Intent; plan: Plan; score: number }

/** Scores the question against each intent. The best score above the threshold wins. Otherwise: no match. */
export function route(question: string): Match | null {
  const q = question.toLowerCase();
  let best: Match | null = null;
  for (const intent of intents) {
    const score = intent.signals.reduce((a, [re, w]) => a + (re.test(q) ? w : 0), 0);
    if (score < THRESHOLD) continue;
    const plan = intent.build(question);
    if (!plan) continue;
    if (!best || score > best.score) best = { intent, plan, score };
  }
  return best;
}
