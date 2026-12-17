import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from './App';

function createMockBackend() {
  const facilities = [
    {
      facilityId: 'dusib-584',
      nameEn: 'DUSIB Night Shelter NS-584 (AIIMS Metro Gate 2)',
      nameHi: 'डूसिब रैन बसेरा NS-584 (एम्स मेट्रो गेट 2)',
      category: 'DUSIB_NIGHT_SHELTER',
      addressEn: 'AIIMS Metro Gate No. 2',
      addressHi: 'एम्स मेट्रो गेट नंबर 2',
      publishedCapacity: 30,
      sourceName: 'DUSIB',
      sourceUrl: 'https://delhishelterboard.in/',
      sourceDate: '2026-12-01',
      sourceUpdatedAt: '2026-12-01T00:00:00Z',
      operatorVerifiedAt: new Date().toISOString(),
      verifiedAvailableBeds: 8,
      admissionPolicyStatus: 'VERIFIED',
      acceptingRequests: true,
      operationalMode: 'SIMULATED_OPERATOR',
      rules: {
        maxChargeInr: 0,
        allowsWomenAndChildren: true,
        allowsSoloMale: true,
        maleOnly: false,
        wheelchairAccessibleVerified: false,
        elderlyFriendlyVerified: true,
        requiresHospitalSlipInPerson: false,
      },
      version: 1,
      freshnessStatus: 'FRESH',
    },
  ];

  let pendingAttempts: Array<Record<string, unknown>> = [];
  let auditEvents: Array<Record<string, unknown>> = [];
  const calls: Array<{ url: string; method: string; body?: string; headers?: Record<string, string> }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const bodyStr = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, method, body: bodyStr, headers: init?.headers as Record<string, string> | undefined });

    if (url.endsWith('/facilities')) {
      return new Response(JSON.stringify({ facilities }), { status: 200 });
    }
    if (url.includes('/facilities/dusib-584/verify') && method === 'POST') {
      const parsed = JSON.parse(bodyStr ?? '{}');
      facilities[0].verifiedAvailableBeds = parsed.verifiedAvailableBeds;
      return new Response(JSON.stringify({ facility: facilities[0] }), { status: 200 });
    }
    if (url.includes('/facilities/dusib-584/pause') && method === 'POST') {
      const parsed = JSON.parse(bodyStr ?? '{}');
      facilities[0].acceptingRequests = !parsed.paused;
      return new Response(JSON.stringify({ facility: facilities[0] }), { status: 200 });
    }
    if (url.includes('/facilities/dusib-584/attempts')) {
      return new Response(JSON.stringify({ attempts: pendingAttempts }), { status: 200 });
    }
    if (url.endsWith('/referrals') && method === 'POST') {
      const att = {
        attemptId: 'att-1',
        referralId: 'ref-test1',
        facilityId: 'dusib-584',
        sequence: 1,
        status: 'PENDING',
        headcount: 3,
        hasWomenOrChildren: true,
        soloMale: false,
        elderlyPresent: false,
        wheelchairRequired: false,
        budgetCapInr: 150,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 10000).toISOString(),
        expiresAtEpochMs: Date.now() + 10000,
      };
      pendingAttempts = [att];
      auditEvents = [
        {
          eventId: 'evt-1',
          referralId: 'ref-test1',
          facilityId: 'dusib-584',
          attemptId: 'att-1',
          eventType: 'ATTEMPT_DISPATCHED',
          actorType: 'CEDAR',
          actorId: 'matcher+cedarpy',
          timestamp: new Date().toISOString(),
          summary: 'Dispatched attempt #1 to dusib-584',
          cedarTrace: {
            principal: 'Sojourn::FamilyGroup::"ref-test1"',
            action: 'Sojourn::Action::"AdmitFamily"',
            resource: 'Sojourn::Facility::"dusib-584"',
            context: {},
            decision: 'ALLOW',
            determiningPolicies: ['facility-admission-baseline'],
            errors: [],
            engine: 'cedarpy',
          },
          dbOperation: 'TransactWriteItems(Put Attempt + Update Referral)',
          dbOutcome: 'SUCCESS',
          simulated: true,
        },
      ];
      return new Response(
        JSON.stringify({
          referral: {
            referralId: 'ref-test1',
            referralCode: 'SJN-ABC12',
            status: 'ATTEMPTING',
            headcount: 3,
            hasWomenOrChildren: true,
            soloMale: false,
            elderlyPresent: false,
            wheelchairRequired: false,
            budgetCapInr: 150,
            volunteerAssisted: false,
            language: 'en',
            activeAttemptId: 'att-1',
            triedFacilityIds: ['dusib-584'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 1,
          },
          attempts: [att],
          deduplicated: false,
        }),
        { status: 201 }
      );
    }
    if (url.endsWith('/attempts/att-1/accept') && method === 'POST') {
      pendingAttempts = [];
      return new Response(
        JSON.stringify({
          referral: {
            referralId: 'ref-test1',
            referralCode: 'SJN-ABC12',
            status: 'CONFIRMED',
            headcount: 3,
            hasWomenOrChildren: true,
            soloMale: false,
            elderlyPresent: false,
            wheelchairRequired: false,
            budgetCapInr: 150,
            volunteerAssisted: false,
            language: 'en',
            confirmedFacilityId: 'dusib-584',
            triedFacilityIds: ['dusib-584'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 2,
          },
          attempt: { attemptId: 'att-1', referralId: 'ref-test1', facilityId: 'dusib-584', sequence: 1, status: 'ACCEPTED', headcount: 3, hasWomenOrChildren: true, soloMale: false, elderlyPresent: false, wheelchairRequired: false, budgetCapInr: 150, createdAt: '', expiresAt: '', expiresAtEpochMs: Date.now() + 10000 },
          facility: facilities[0],
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/attempts/att-1/reject') && method === 'POST') {
      pendingAttempts = [];
      return new Response(
        JSON.stringify({
          referral: {
            referralId: 'ref-test1',
            referralCode: 'SJN-ABC12',
            status: 'EXHAUSTED',
            headcount: 3,
            hasWomenOrChildren: true,
            soloMale: false,
            elderlyPresent: false,
            wheelchairRequired: false,
            budgetCapInr: 150,
            volunteerAssisted: false,
            language: 'en',
            triedFacilityIds: ['dusib-584'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 2,
          },
          attempts: [{ attemptId: 'att-1', referralId: 'ref-test1', facilityId: 'dusib-584', sequence: 1, status: 'REJECTED', rejectReason: 'FULL', headcount: 3, hasWomenOrChildren: true, soloMale: false, elderlyPresent: false, wheelchairRequired: false, budgetCapInr: 150, createdAt: '', expiresAt: '', expiresAtEpochMs: Date.now() + 10000 }],
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/referrals/ref-test1/cancel') && method === 'POST') {
      return new Response(
        JSON.stringify({
          referral: {
            referralId: 'ref-test1',
            referralCode: 'SJN-ABC12',
            status: 'CANCELLED',
            headcount: 3,
            hasWomenOrChildren: true,
            soloMale: false,
            elderlyPresent: false,
            wheelchairRequired: false,
            budgetCapInr: 150,
            volunteerAssisted: false,
            language: 'en',
            triedFacilityIds: ['dusib-584'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 2,
          },
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/ops/metrics')) {
      return new Response(
        JSON.stringify({
          simulated: true,
          simulationNotice: 'Simulated',
          totalRequests: 1,
          confirmedPlacements: 1,
          verifiedArrivals: 0,
          timedOutAttempts: 0,
          exhaustedReferrals: 0,
          noShows: 0,
          rejectionsByReason: { FULL: 0, ELIGIBILITY_MISMATCH: 0, MAINTENANCE: 0, OTHER: 0 },
          reroutingSuccessRatePercent: 0,
          facilityFreshnessCounts: { FRESH: 1, AGING: 0, STALE: 0, BLOCKED: 0 },
          publishedCapacityTotal: 30,
          operatorVerifiedAvailableTotal: 8,
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/ops/audit')) {
      return new Response(JSON.stringify({ events: auditEvents }), { status: 200 });
    }
    if (url.endsWith('/ops/inspector')) {
      return new Response(
        JSON.stringify({
          executionMode: 'LOCAL_LAMBDA_ADAPTER_MOTO_DYNAMODB',
          cedarEngine: 'cedarpy (Rust-backed Cedar Policy Engine)',
          tables: ['sojourn-facilities', 'sojourn-referrals', 'sojourn-attempts', 'sojourn-audit-events', 'sojourn-idempotency'],
          cedarEvaluations: auditEvents,
          dynamodbOperations: auditEvents,
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/ops/reset')) {
      return new Response(JSON.stringify({ reset: true, facilityCount: 1 }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  });

  return { fetchMock, calls, setPending: (a: Array<Record<string, unknown>>) => { pendingAttempts = a; } };
}

describe('Sojourn Frontend Workflow Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('switches between English and Hindi across triage steps', async () => {
    const { fetchMock } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    expect(screen.getByText('Step 1 — Who needs accommodation?')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Switch language'));
    expect(screen.getByText('चरण 1 — किसे आवास की आवश्यकता है?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('आगे बढ़ें'));
    expect(screen.getByText('चरण 2 — समूह का आकार और बजट')).toBeInTheDocument();
  });

  it('submits triage with headcount/budget, shows pending cascade, and allows operator acceptance to QR pass', async () => {
    const { fetchMock, calls } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByLabelText('Increase beds')); // 2 -> 3
    fireEvent.click(screen.getByText('Subsidised up to ₹150 / night'));
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Request Confirmed Placement'));

    await waitFor(() => {
      expect(screen.getByText('Waiting for operator confirmation...')).toBeInTheDocument();
    });

    const postCall = calls.find((c) => c.url.endsWith('/referrals') && c.method === 'POST');
    expect(postCall).toBeTruthy();
    expect(JSON.parse(postCall!.body!)).toMatchObject({ headcount: 3, budgetCapInr: 150 });

    // Switch to Operator Console and accept the pending request
    fireEvent.click(screen.getByText('Operator Console'));
    await waitFor(() => {
      expect(screen.getByText('Accept & Reserve')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Accept & Reserve'));

    await waitFor(() => {
      expect(screen.getByText(/Confirmed SJN-ABC12/)).toBeInTheDocument();
    });

    // Switch back to Triage and verify QR pass & Cancel button
    fireEvent.click(screen.getByText('Attendant Triage'));
    await waitFor(() => {
      expect(screen.getByText('SJN-ABC12')).toBeInTheDocument();
      expect(screen.getByLabelText('Referral QR Code')).toBeInTheDocument();
    });
  });

  it('supports operator capacity verification, pause intake, and rejection', async () => {
    const { fetchMock, calls, setPending } = createMockBackend();
    setPending([
      {
        attemptId: 'att-1',
        referralId: 'ref-test1',
        facilityId: 'dusib-584',
        sequence: 1,
        status: 'PENDING',
        headcount: 2,
        hasWomenOrChildren: true,
        soloMale: false,
        elderlyPresent: false,
        wheelchairRequired: false,
        budgetCapInr: 0,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 10000).toISOString(),
        expiresAtEpochMs: Date.now() + 10000,
      },
    ]);
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Operator Console'));

    await waitFor(() => {
      expect(screen.getByText('FULL')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Available beds count'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify Capacity' }));
    await waitFor(() => {
      expect(screen.getByText('Capacity verified: 12 available beds.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Pause Intake'));
    await waitFor(() => {
      expect(calls.some((c) => c.url.includes('/pause') && c.body?.includes('"paused":true'))).toBe(true);
    });

    fireEvent.click(screen.getByText('FULL'));
    await waitFor(() => {
      expect(screen.getByText(/Rejected \(FULL\)/)).toBeInTheDocument();
      expect(screen.getByText('No pending requests for this facility.')).toBeInTheDocument();
    });
  });

  it('renders Operations Dashboard metrics and Local Stack Viewer Cedar traces', async () => {
    const { fetchMock } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Request Confirmed Placement'));
    await waitFor(() => {
      expect(screen.getByText('Waiting for operator confirmation...')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Operations'));
    await waitFor(() => {
      expect(screen.getByText('Unmet-Demand & Operations Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Total Requests (Simulated)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Local Stack Viewer'));
    await waitFor(() => {
      expect(screen.getByText('Local Stack & Cedar Execution Viewer')).toBeInTheDocument();
      expect(screen.getByText('LOCAL EXECUTION TRACE (NOT AWS INSPECTOR SERVICE)')).toBeInTheDocument();
      expect(screen.getByText(/facility-admission-baseline/)).toBeInTheDocument();
    });
  });

  it('displays error banner when backend returns 400/409', async () => {
    const { fetchMock } = createMockBackend();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/referrals') && init?.method === 'POST') {
        return new Response(JSON.stringify({ message: 'Prohibited personal or medical field rejected' }), { status: 400 });
      }
      return fetchMock(input, init);
    }) as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Request Confirmed Placement'));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Prohibited personal or medical field rejected');
    });
  });
});
