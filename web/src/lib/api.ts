// Thin API client — centralizes the base URL and auth header injection.
// All fetch calls go through here so we change one place if the URL changes.

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

function getStoredTokens() {
  if (typeof window === "undefined") return { accessToken: null, refreshToken: null };
  return {
    accessToken: localStorage.getItem("rootit_access_token"),
    refreshToken: localStorage.getItem("rootit_refresh_token"),
  };
}

function storeTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem("rootit_access_token", accessToken);
  localStorage.setItem("rootit_refresh_token", refreshToken);
  // Set a presence cookie for the Edge middleware to read — not security-critical,
  // just used as a redirect hint. Actual auth is enforced by the API.
  document.cookie = "rootit_session=1; path=/; max-age=2592000; SameSite=Lax";
}

function clearTokens() {
  localStorage.removeItem("rootit_access_token");
  localStorage.removeItem("rootit_refresh_token");
  document.cookie = "rootit_session=; path=/; max-age=0";
}

async function refreshAccessToken(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  const res = await fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    clearTokens();
    return null;
  }

  const data = (await res.json()) as { accessToken: string; refreshToken: string };
  storeTokens(data.accessToken, data.refreshToken);
  return data.accessToken;
}

// Core fetch wrapper with automatic token refresh
async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const { accessToken } = getStoredTokens();

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  // Auto-refresh on 401
  if (res.status === 401 && retry) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiFetch<T>(path, options, false);
    }
    // Refresh failed — redirect to login
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new Error("Session expired");
  }

  const body = await res.json() as T & { error?: string };
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export async function register(email: string, password: string) {
  const data = await apiFetch<{
    user: { id: string; email: string };
    accessToken: string;
    refreshToken: string;
  }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  storeTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function login(email: string, password: string) {
  const data = await apiFetch<{
    user: { id: string; email: string; aiProvider: string | null };
    accessToken: string;
    refreshToken: string;
  }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  storeTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function logout() {
  const { refreshToken } = getStoredTokens();
  if (refreshToken) {
    await apiFetch("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
  }
  clearTokens();
}

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------
export async function getMe() {
  return apiFetch<{
    id: string;
    email: string;
    aiProvider: string | null;
    createdAt: string;
  }>("/user/me");
}

export async function updateProvider(aiProvider: string, apiKey: string) {
  return apiFetch<{ ok: boolean; aiProvider: string }>("/user/provider", {
    method: "PATCH",
    body: JSON.stringify({ aiProvider, apiKey }),
  });
}

export async function deleteAccount(confirmEmail: string) {
  return apiFetch<{ ok: boolean }>("/user", {
    method: "DELETE",
    body: JSON.stringify({ confirmEmail }),
  });
}

// ---------------------------------------------------------------------------
// Diagnosis
// ---------------------------------------------------------------------------
export type NetworkRequest = {
  method: string;
  url: string;
  status: number | null;
  duration: number | null;
  timestamp: number;
};

export type DiagnosePayload = {
  consoleErrors: string[];
  networkRequests: NetworkRequest[];
  expected: string;
  actual: string;
  codeSnippet?: string;
};

export type DiagnosisResult = {
  id: string | null;
  matched: boolean;
  confidence: "high" | "medium" | "low";
  category: string;
  whereTo: string;
  suggestedQuestion: string;
  ruleMatched?: string;
  aiUsed: boolean;
};

export async function runDiagnosis(payload: DiagnosePayload) {
  return apiFetch<DiagnosisResult>("/diagnosis", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getDiagnoses(page = 1, limit = 20) {
  return apiFetch<{
    diagnoses: Array<{
      id: string;
      category: string;
      whereTo: string;
      suggestedQuestion: string;
      aiUsed: boolean;
      ruleMatched: string | null;
      isPublic: boolean;
      shareableSlug: string | null;
      createdAt: string;
    }>;
    page: number;
    limit: number;
  }>(`/diagnosis?page=${page}&limit=${limit}`);
}

export async function getDiagnosis(id: string) {
  return apiFetch<{
    id: string;
    category: string;
    whereTo: string;
    suggestedQuestion: string;
    expected: string;
    actual: string;
    codeSnippet: string | null;
    consoleErrors: string[];
    networkRequests: NetworkRequest[];
    ruleMatched: string | null;
    aiUsed: boolean;
    shareableSlug: string | null;
    isPublic: boolean;
    createdAt: string;
  }>(`/diagnosis/${id}`);
}

export async function getDiagnosisStats() {
  return apiFetch<{
    total: number;
    ruleMatchedCount: number;
    aiUsedCount: number;
    thisWeek: number;
    topCategories: Array<{ category: string; cnt: number }>;
  }>("/diagnosis/stats");
}

export async function shareDiagnosis(id: string) {
  return apiFetch<{ slug: string }>(`/diagnosis/${id}/share`, {
    method: "POST",
  });
}

export async function getPublicDiagnosis(slug: string) {
  return apiFetch<{
    id: string;
    category: string;
    whereTo: string;
    suggestedQuestion: string;
    expected: string;
    actual: string;
    codeSnippet: string | null;
    consoleErrors: string[];
    networkRequests: NetworkRequest[];
    ruleMatched: string | null;
    aiUsed: boolean;
    createdAt: string;
  }>(`/public/${slug}`);
}

export { storeTokens, clearTokens, getStoredTokens };
