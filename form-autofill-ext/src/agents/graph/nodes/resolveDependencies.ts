import type { AgentGraphState } from "../state";
import { DEPENDENCY_RULES } from "../state";

export async function resolveDependenciesNode(state: AgentGraphState): Promise<Partial<AgentGraphState>> {
  console.log("Node C: Running resolveDependenciesNode...");
  
  const classifications = state.classifications || [];
  const missingDependencies: string[] = [];

  for (const classification of classifications) {
    const mapped = classification.maps_to;
    
    // For Track 6.3 Acceptance: we mock the category classification to include the value for testing
    for (const rule of DEPENDENCY_RULES) {
      if (mapped === `${rule.trigger_field}=${rule.value}`) {
        missingDependencies.push(...rule.unlocks);
      }
    }
  }

  return { missingDependencies };
}
