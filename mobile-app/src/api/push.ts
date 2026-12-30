// src/api/push.ts
// Device-token registration for push notifications.
// NOTE: the backend does not have these routes yet (see
// REMOTE_PUSH_ENABLED in config/env.ts). They are the contract the server
// needs to implement for remote push.

import { api } from "@/api/client";

export function registerPushToken(payload: {
  token: string;
  platform: string;
  device_name?: string;
}) {
  return api.post("push/register", payload);
}

export function unregisterPushToken(token: string) {
  return api.post("push/unregister", { token });
}

