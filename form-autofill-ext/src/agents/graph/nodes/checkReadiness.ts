import type { AgentGraphState } from '../state';
import { checkFormReadiness } from '../../formReadinessChecker';
import { getProfile } from '../../profileStore';

export async function checkReadinessNode(state: AgentGraphState): Promise<Partial<AgentGraphState>> {
  console.log('Node D: Running checkReadinessNode...');

  const profile = await getProfile();
  const result = checkFormReadiness(
    state.classifications || [],
    state.fields || [],
    profile,
  );

  return {
    readinessResult: result,
  };
}
