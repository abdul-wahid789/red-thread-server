export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export type AiWriteToolName =
  | "create_blood_request"
  | "donate_to_request"
  | "assign_donor_to_request"
  | "update_request_status"
  | "delete_blood_request";

export interface AiActionDetail {
  label: string;
  value: string;
}

export interface AiPendingAction {
  tool: AiWriteToolName;
  title: string;
  summary: string;
  details: AiActionDetail[];
  payload: Record<string, unknown>;
}

export interface AiChatResult {
  reply: string;
  pendingAction?: AiPendingAction;
}

export interface AiExecuteResult {
  message: string;
  requestId?: string;
}
