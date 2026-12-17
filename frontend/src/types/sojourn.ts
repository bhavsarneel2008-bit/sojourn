export type Language = 'en' | 'hi';

export type FreshnessStatus = 'FRESH' | 'AGING' | 'STALE' | 'BLOCKED';
export type ReferralStatus =
  | 'CREATED'
  | 'ATTEMPTING'
  | 'CONFIRMED'
  | 'ADMITTED'
  | 'EXHAUSTED'
  | 'CANCELLED'
  | 'NO_SHOW';
export type AttemptStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'TIMED_OUT';
export type RejectReason = 'FULL' | 'ELIGIBILITY_MISMATCH' | 'MAINTENANCE' | 'OTHER';

export interface FacilityRules {
  maxChargeInr: number;
  allowsWomenAndChildren: boolean;
  allowsSoloMale: boolean;
  maleOnly: boolean;
  wheelchairAccessibleVerified: boolean;
  elderlyFriendlyVerified: boolean;
  requiresHospitalSlipInPerson: boolean;
}

export interface Facility {
  facilityId: string;
  nameEn: string;
  nameHi: string;
  category: string;
  dusibCode?: string | null;
  addressEn: string;
  addressHi: string;
  publishedCapacity: number;
  publishedOccupancy?: number | null;
  sourceName: string;
  sourceUrl: string;
  sourceDate: string;
  sourceUpdatedAt: string;
  operatorVerifiedAt?: string | null;
  verifiedAvailableBeds: number;
  admissionPolicyStatus: 'VERIFIED' | 'UNVERIFIED';
  acceptingRequests: boolean;
  operationalMode: 'PUBLIC_LISTING_ONLY' | 'SIMULATED_OPERATOR' | 'LIVE_OPERATOR';
  walkingDistanceMeters?: number | null;
  rules: FacilityRules;
  version: number;
  freshnessStatus?: FreshnessStatus;
}

export interface Referral {
  referralId: string;
  referralCode: string;
  status: ReferralStatus;
  headcount: number;
  hasWomenOrChildren: boolean;
  soloMale: boolean;
  elderlyPresent: boolean;
  wheelchairRequired: boolean;
  budgetCapInr: number;
  volunteerAssisted: boolean;
  language: Language;
  activeAttemptId?: string | null;
  confirmedFacilityId?: string | null;
  triedFacilityIds: string[];
  requiredDocumentsVerifiedInPerson?: boolean | null;
  documentsVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  admittedAt?: string | null;
  version: number;
}

export interface Attempt {
  attemptId: string;
  referralId: string;
  facilityId: string;
  sequence: number;
  status: AttemptStatus;
  headcount: number;
  hasWomenOrChildren: boolean;
  soloMale: boolean;
  elderlyPresent: boolean;
  wheelchairRequired: boolean;
  budgetCapInr: number;
  rejectReason?: RejectReason | null;
  createdAt: string;
  expiresAt: string;
  expiresAtEpochMs: number;
  respondedAt?: string | null;
  respondedByOperatorId?: string | null;
}

export interface CedarEvaluationTrace {
  principal: string;
  action: string;
  resource: string;
  context: Record<string, unknown>;
  decision: 'ALLOW' | 'DENY';
  determiningPolicies: string[];
  errors: string[];
  engine: string;
}

export interface AuditEvent {
  eventId: string;
  referralId: string;
  facilityId?: string | null;
  attemptId?: string | null;
  eventType: string;
  actorType: string;
  actorId: string;
  timestamp: string;
  summary: string;
  cedarTrace?: CedarEvaluationTrace | null;
  dbOperation?: string | null;
  dbOutcome?: string | null;
  simulated: boolean;
}

export interface OpsMetrics {
  simulated: boolean;
  simulationNotice: string;
  totalRequests: number;
  confirmedPlacements: number;
  verifiedArrivals: number;
  timedOutAttempts: number;
  exhaustedReferrals: number;
  noShows: number;
  rejectionsByReason: Record<RejectReason, number>;
  reroutingSuccessRatePercent: number;
  facilityFreshnessCounts: Record<FreshnessStatus, number>;
  publishedCapacityTotal: number;
  operatorVerifiedAvailableTotal: number;
}

export interface InspectorPayload {
  executionMode: string;
  cedarEngine: string;
  tables: string[];
  cedarEvaluations: AuditEvent[];
  dynamodbOperations: AuditEvent[];
}

export interface CreateReferralPayload {
  hasWomenOrChildren: boolean;
  soloMale: boolean;
  elderlyPresent: boolean;
  wheelchairRequired: boolean;
  headcount: number;
  budgetCapInr: number;
  volunteerAssisted: boolean;
  language: Language;
  clientRequestId?: string;
}
