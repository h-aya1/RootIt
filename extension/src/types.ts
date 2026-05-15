// Shared types across background, content, and popup scripts.
// Keep these in sync with the backend NetworkRequestRecord type.

export type NetworkRequest = {
  method: string;
  url: string;
  status: number | null;
  duration: number | null; // ms
  timestamp: number;       // unix ms
};

export type CaptureState = {
  consoleErrors: string[];   // rolling window, max 50
  networkRequests: NetworkRequest[]; // rolling window, max 100
  isCapturing: boolean;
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

export type StoredDiagnosis = DiagnosisResult & {
  expected: string;
  actual: string;
  codeSnippet?: string;
  createdAt: number; // unix ms
};

export const MAX_ERRORS = 50;
export const MAX_REQUESTS = 100;
