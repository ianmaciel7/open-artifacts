/** The `agents` engine's refusals and failures: an {@link OpenHandoffError} whose code is one of `AGENT_CODES`. */

import { OpenHandoffError } from '@openhandoff/protocol';
import { agentText, type AgentCode } from './contract.ts';

/** An action's refusal or failure, with its code (`AGENT_CODES`) as the error's code and its fix. */
export class AgentsError extends OpenHandoffError {
  readonly agentCode: AgentCode;
  readonly args: Record<string, string>;
  constructor(code: AgentCode, args: Record<string, string> = {}, fix?: string) {
    super(code, agentText({ code, args }), fix ? { fix } : {});
    this.name = 'AgentsError';
    this.agentCode = code;
    this.args = args;
  }
}
