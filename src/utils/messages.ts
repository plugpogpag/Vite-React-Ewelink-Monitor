export const MSG_START_LOGIN = 'START_LOGIN' as const;

export type StartLoginRequest = {
  type: typeof MSG_START_LOGIN;
};

export type StartLoginResponse =
  | { ok: true }
  | { ok: false; error: string };

export function isStartLoginRequest(msg: unknown): msg is StartLoginRequest {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as StartLoginRequest).type === MSG_START_LOGIN
  );
}
