/**
 * Future: outbound phone calls. This is an interface only; no provider is implemented.
 * A Twilio/Vonage/etc. adapter would implement it, and the AI orchestrator would
 * propose a "place_call" action that the user must approve like any other action.
 */
export interface OutboundCallRequest { toNumber: string; script: string; userId: string }
export interface OutboundCallResult { callId: string; status: "queued" | "in_progress" | "completed" | "failed" }

export interface TelephonyProvider {
  readonly name: string;
  placeCall(req: OutboundCallRequest): Promise<OutboundCallResult>;
  getCallStatus(callId: string): Promise<OutboundCallResult>;
}
