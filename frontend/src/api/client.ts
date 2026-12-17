import type {
  Attempt,
  AuditEvent,
  CreateReferralPayload,
  Facility,
  InspectorPayload,
  OpsMetrics,
  Referral,
  RejectReason,
} from '../types/sojourn';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  listFacilities: () => request<{ facilities: Facility[] }>('/facilities'),

  verifyCapacity: (facilityId: string, operatorId: string, verifiedAvailableBeds: number, acceptingRequests: boolean) =>
    request<{ facility: Facility }>(`/facilities/${facilityId}/verify`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify({ verifiedAvailableBeds, acceptingRequests }),
    }),

  pauseIntake: (facilityId: string, operatorId: string, paused: boolean) =>
    request<{ facility: Facility }>(`/facilities/${facilityId}/pause`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify({ paused }),
    }),

  createReferral: (payload: CreateReferralPayload) =>
    request<{ referral: Referral; attempts: Attempt[]; deduplicated: boolean }>('/referrals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReferral: (referralId: string) =>
    request<{ referral: Referral; attempts: Attempt[] }>(`/referrals/${referralId}`),

  tickReferral: (referralId: string) =>
    request<{ referral: Referral; attempts: Attempt[] }>(`/referrals/${referralId}/tick`, {
      method: 'POST',
    }),

  cancelReferral: (referralId: string) =>
    request<{ referral: Referral }>(`/referrals/${referralId}/cancel`, {
      method: 'POST',
    }),

  listFacilityAttempts: (facilityId: string) =>
    request<{ attempts: Attempt[] }>(`/facilities/${facilityId}/attempts`),

  acceptAttempt: (attemptId: string, operatorId: string) =>
    request<{ referral: Referral; attempt: Attempt; facility: Facility }>(`/attempts/${attemptId}/accept`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
    }),

  rejectAttempt: (attemptId: string, operatorId: string, reason: RejectReason) =>
    request<{ referral: Referral; attempts: Attempt[] }>(`/attempts/${attemptId}/reject`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify({ reason }),
    }),

  confirmArrival: (referralId: string, operatorId: string, referralCode: string, requiredDocumentsVerifiedInPerson: boolean) =>
    request<{ referral: Referral }>(`/referrals/${referralId}/arrive`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
      body: JSON.stringify({ referralCode, requiredDocumentsVerifiedInPerson }),
    }),

  markNoShow: (referralId: string, operatorId: string) =>
    request<{ referral: Referral }>(`/referrals/${referralId}/no-show`, {
      method: 'POST',
      headers: { 'X-Operator-Id': operatorId },
    }),

  getOpsMetrics: () => request<OpsMetrics>('/ops/metrics'),
  getAuditEvents: (referralId?: string) =>
    request<{ events: AuditEvent[] }>(referralId ? `/ops/audit?referralId=${encodeURIComponent(referralId)}` : '/ops/audit'),
  getInspector: () => request<InspectorPayload>('/ops/inspector'),
  resetDemo: () => request<{ reset: boolean; facilityCount: number }>('/ops/reset', { method: 'POST' }),
};
