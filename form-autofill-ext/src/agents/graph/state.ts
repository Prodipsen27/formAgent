import type { DOMFieldMeta, ClassificationResult } from "../../types/field";

export interface AgentGraphState {
  fields: DOMFieldMeta[];
  classifications: ClassificationResult[];
  missingDependencies: string[];
  profileKeys?: string[];
}

export interface DependencyRule {
  trigger_field: string;
  value: string;
  unlocks: string[];
}

export const DEPENDENCY_RULES: DependencyRule[] = [
  {
    trigger_field: "category",
    value: "OBC",
    unlocks: ["obc_certificate_number", "obc_issue_date"]
  }
];
