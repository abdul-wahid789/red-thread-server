export interface SendContactMessageInput {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export interface SendContactMessageResult {
  id: string;
}
