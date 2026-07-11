import type { AgentGraphState } from "../state";
import { classifyFields } from "../../classify";

export async function classifyFieldsNode(state: AgentGraphState): Promise<Partial<AgentGraphState>> {
  console.log("Node B: Running classifyFieldsNode...");
  
  if (state.classifications && state.classifications.length > 0) {
    console.log("Classifications already provided, skipping LLM call for this test...");
    return {};
  }

  if (!state.fields || state.fields.length === 0) {
    return { classifications: [] };
  }

  const results = await classifyFields(state.fields, state.profileKeys || []);
  return { classifications: results };
}
