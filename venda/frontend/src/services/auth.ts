export interface AuthData {
  username: string;
  role: "admin" | "manager1" | "manager2" | "cashier";
  is_first_login: boolean;
  session_id?: number;
  token: string;
}

const AUTH_KEY = "store_im_auth";

export function getAuth(): AuthData | null {
  const json = localStorage.getItem(AUTH_KEY);
  const auth = json ? JSON.parse(json) : null;
  // Sign-ins saved before tokens existed are no longer valid.
  return auth?.token ? auth : null;
}

export function setAuth(auth: AuthData) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

export function clearAuth() {
  localStorage.removeItem(AUTH_KEY);
}

/** Save a file from the API. A plain link cannot send the sign-in token. */
export async function downloadFile(url: string, filename: string) {
  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : `HTTP ${response.status}`);
  }
  const objectUrl = URL.createObjectURL(await response.blob());
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}

export async function fetchWithAuthInterceptors(input: RequestInfo, init?: RequestInit) {
  const response = await fetch(input, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (response.status === 403) {
    const body = await response.json().catch(() => null);
    if (body?.is_first_login) {
      throw new Error("PASSWORD_RESET_REQUIRED");
    }
  }

  return response;
}
