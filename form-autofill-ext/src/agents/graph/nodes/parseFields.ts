import type { AgentGraphState } from "../state";

export async function parseFieldsNode(state: AgentGraphState): Promise<Partial<AgentGraphState>> {
  console.log("Node A: Running parseFieldsNode...");
  return {
    fields: state.fields
  };
}
