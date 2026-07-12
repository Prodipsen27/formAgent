import type { DOMFieldMeta, ClassificationResult } from "../../types/field";
import type { FormReadinessResult } from '../formReadinessChecker';

export interface AgentGraphState {
  fields: DOMFieldMeta[];
  classifications: ClassificationResult[];
  missingDependencies: string[];
  profileKeys?: string[];
  readinessResult?: FormReadinessResult;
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
