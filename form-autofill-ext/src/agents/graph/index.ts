import { StateGraph, START, END } from "@langchain/langgraph";
import type { AgentGraphState } from "./state";
import { parseFieldsNode } from "./nodes/parseFields";
import { classifyFieldsNode } from "./nodes/classifyFields";
import { resolveDependenciesNode } from "./nodes/resolveDependencies";

const graphStateChannels = {
  fields: {
    value: (x: any, y: any) => y ?? x,
    default: () => []
  },
  classifications: {
    value: (x: any, y: any) => y ?? x,
    default: () => []
  },
  missingDependencies: {
    value: (x: any, y: any) => y ?? x,
    default: () => []
  },
  profileKeys: {
    value: (x: any, y: any) => y ?? x,
    default: () => []
  }
};

export function createAgentGraph() {
  const workflow = new StateGraph<AgentGraphState>({ channels: graphStateChannels as any })
    .addNode("parseFields", parseFieldsNode)
    .addNode("classifyFields", classifyFieldsNode)
    .addNode("resolveDependencies", resolveDependenciesNode)
    .addEdge(START, "parseFields")
    .addEdge("parseFields", "classifyFields")
    .addEdge("classifyFields", "resolveDependencies")
    .addEdge("resolveDependencies", END);

  return workflow.compile();
}
