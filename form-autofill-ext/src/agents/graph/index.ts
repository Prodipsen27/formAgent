import { StateGraph, START, END } from "@langchain/langgraph";
import type { AgentGraphState } from "./state";
import { parseFieldsNode } from "./nodes/parseFields";
import { classifyFieldsNode } from "./nodes/classifyFields";
import { resolveDependenciesNode } from "./nodes/resolveDependencies";
import { checkReadinessNode } from "./nodes/checkReadiness";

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
  },
  readinessResult: {
    value: (x: any, y: any) => y ?? x,
    default: () => null
  }
};

export function createAgentGraph() {
  const workflow = new StateGraph<AgentGraphState>({ channels: graphStateChannels as any })
    .addNode("parseFields", parseFieldsNode)
    .addNode("classifyFields", classifyFieldsNode)
    .addNode("resolveDependencies", resolveDependenciesNode)
    .addNode("checkReadiness", checkReadinessNode)
    .addEdge(START, "parseFields")
    .addEdge("parseFields", "classifyFields")
    .addEdge("classifyFields", "resolveDependencies")
    .addEdge("resolveDependencies", "checkReadiness")
    .addEdge("checkReadiness", END);

  return workflow.compile();
}
