export interface AuthenticatedUser {
  id: string;
  email?: string;
  displayName?: string;
  rawClaims: Record<string, unknown>;
}
