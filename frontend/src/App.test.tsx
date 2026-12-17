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
      walkingDistanceMeters: 140,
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
    {
      facilityId: 'aiims-aashray',
      nameEn: 'Aashray / CRPF Vishram Sadan (AIIMS)',
      nameHi: 'आश्रय / सीआरपीएफ विश्राम सदन (एम्स)',
      category: 'AIIMS_VISHRAM_SADAN',
      addressEn: 'AIIMS New Delhi Campus',
      addressHi: 'एम्स नई दिल्ली परिसर',
      publishedCapacity: 300,
      sourceName: 'AIIMS Memo',
      sourceUrl: 'https://www.aiims.edu/',
      sourceDate: '2024-01-10',
      sourceUpdatedAt: '2024-01-10T00:00:00Z',
      operatorVerifiedAt: null,
      verifiedAvailableBeds: 0,
      admissionPolicyStatus: 'UNVERIFIED',
      acceptingRequests: false,
      operationalMode: 'PUBLIC_LISTING_ONLY',
      walkingDistanceMeters: null,
      rules: {
        maxChargeInr: 0,
        allowsWomenAndChildren: false,
        allowsSoloMale: false,
        maleOnly: false,
        wheelchairAccessibleVerified: false,
        elderlyFriendlyVerified: false,
        requiresHospitalSlipInPerson: true,
      },
      version: 1,
      freshnessStatus: 'BLOCKED',
    },
  ];

  let pendingAttempts: Array<Record<string, unknown>> = [];
  let auditEvents: Array<Record<string, unknown>> = [];
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const bodyStr = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, method, body: bodyStr });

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
    if (url.endsWith('/referrals/ref-lookup') && method === 'GET') {
      return new Response(
        JSON.stringify({
          referral: {
            referralId: 'ref-lookup',
            referralCode: 'SJN-LOOK1',
            status: 'CONFIRMED',
            headcount: 1,
            hasWomenOrChildren: false,
            soloMale: true,
            elderlyPresent: false,
            wheelchairRequired: false,
            budgetCapInr: 0,
            volunteerAssisted: false,
            language: 'en',
            confirmedFacilityId: 'dusib-584',
            triedFacilityIds: ['dusib-584'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 2,
          },
          attempts: [],
        }),
        { status: 200 }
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

describe('Sojourn Redesigned Product Workflow Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders editorial Overview landing page, interactive coordination chips, and switches between English and Hindi', async () => {
    const { fetchMock, calls } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    expect(screen.getByRole('heading', { name: 'A place to rest. A clearer way to find it.' })).toBeInTheDocument();
    expect(screen.getByText('Example referral pass')).toBeInTheDocument();

    // Interactive coordination chips update educational explanation without API calls
    const beforeCalls = calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'PRE-CHECK' }));
    expect(screen.getByText(/checks whether a facility's latest reported information fits your group's needs/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'EXHAUSTED' }));
    expect(screen.getByText(/No attempted facility has confirmed this request/i)).toBeInTheDocument();
    expect(calls.length).toBe(beforeCalls);

    fireEvent.click(screen.getByLabelText('Switch language'));
    expect(screen.getByRole('heading', { name: 'ठहरने की जगह। उसे पाने का एक स्पष्ट रास्ता।' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('आवास अनुरोध करें'));
    expect(screen.getByText('चरण 1 — किसे आवास की आवश्यकता है?')).toBeInTheDocument();
  });

  it('completes 3-step triage, shows facility provenance, confirms via Operator dialog, and renders QR pass', async () => {
    const { fetchMock, calls } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Find accommodation'));
    await waitFor(() => {
      expect(screen.getByText('8 simulated beds')).toBeInTheDocument();
      expect(screen.getByText('~140m (est.)')).toBeInTheDocument();
      expect(screen.getByText('Public Historical Listing')).toBeInTheDocument();
      expect(screen.getByText('300 historical cap (unverified)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByLabelText('Increase beds')); // 2 -> 3
    fireEvent.click(screen.getByText('Subsidised up to ₹150 / night'));
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Request Confirmed Placement'));

    await waitFor(() => {
      expect(screen.getByText('Waiting for facility confirmation...')).toBeInTheDocument();
      expect(screen.getByText('Simulated facility')).toBeInTheDocument();
    });

    const postCall = calls.find((c) => c.url.endsWith('/referrals') && c.method === 'POST');
    expect(postCall).toBeTruthy();
    expect(JSON.parse(postCall!.body!)).toMatchObject({ headcount: 3, budgetCapInr: 150 });

    fireEvent.click(screen.getByText('Operator Console'));
    await waitFor(() => {
      expect(screen.getByText('Accept & Lock Bed')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Accept & Lock Bed'));
    // Confirm consequential action in modal
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.getByText(/Confirmed SJN-ABC12/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Find Shelter'));
    await waitFor(() => {
      expect(screen.getByText('SJN-ABC12')).toBeInTheDocument();
      expect(screen.getByLabelText('Referral QR Code')).toBeInTheDocument();
    });
  });

  it('supports existing referral lookup from Find Shelter', async () => {
    const { fetchMock } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Find accommodation'));
    fireEvent.change(screen.getByLabelText('Already have a Referral ID?'), { target: { value: 'ref-lookup' } });
    fireEvent.click(screen.getByText('View Referral'));

    await waitFor(() => {
      expect(screen.getByText('SJN-LOOK1')).toBeInTheDocument();
    });
  });

  it('supports operator capacity verification, pause intake confirmation, and rejection', async () => {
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
    fireEvent.click(screen.getByText('For facility operators'));

    await waitFor(() => {
      expect(screen.getByText('FULL')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Available beds count'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify Available Beds' }));
    await waitFor(() => {
      expect(screen.getByText('Capacity verified: 12 available beds.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Pause Intake'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => {
      expect(calls.some((c) => c.url.includes('/pause') && c.body?.includes('"paused":true'))).toBe(true);
    });

    fireEvent.click(screen.getByText('FULL'));
    await waitFor(() => {
      expect(screen.getByText(/Rejected \(FULL\)/)).toBeInTheDocument();
      expect(screen.getByText('No pending requests for this facility right now.')).toBeInTheDocument();
    });
  });

  it('renders Operations Dashboard metrics and Local Stack Viewer Cedar traces', async () => {
    const { fetchMock } = createMockBackend();
    globalThis.fetch = fetchMock as typeof fetch;

    render(<App />);
    fireEvent.click(screen.getByText('Find accommodation'));
    await waitFor(() => {
      expect(screen.getByText('8 simulated beds')).toBeInTheDocument();
      expect(screen.getByText('~140m (est.)')).toBeInTheDocument();
      expect(screen.getByText('Public Historical Listing')).toBeInTheDocument();
      expect(screen.getByText('300 historical cap (unverified)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Request Confirmed Placement'));
    await waitFor(() => {
      expect(screen.getByText('Waiting for facility confirmation...')).toBeInTheDocument();
    });

    // Open Demo Tools dropdown -> Operations
    const demoBtn = screen.getByRole('button', { name: /Demo Tools/i });
    fireEvent.click(demoBtn);
    expect(demoBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Operations' }));
    await waitFor(() => {
      expect(screen.getByText('Operations & Unmet-Demand Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Total Requests (Simulated)')).toBeInTheDocument();
    });

    // Open Demo Tools dropdown -> Local Stack Viewer
    fireEvent.click(screen.getByRole('button', { name: /Demo Tools/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Local Stack Viewer' }));
    await waitFor(() => {
      expect(screen.getByText('Local Stack & Cedar Execution Viewer')).toBeInTheDocument();
      expect(screen.getByText('LOCAL EXECUTION TRACE (NOT AWS INSPECTOR SERVICE)')).toBeInTheDocument();
      expect(screen.getByText(/facility-admission-baseline/)).toBeInTheDocument();
    });

    // Escape closes Demo Tools dropdown and Reset Demo opens confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /Demo Tools/i }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('button', { name: /Demo Tools/i })).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: /Demo Tools/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset Demo' }));
    expect(screen.getByText('Reset demonstration data?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Demo' }));
    await waitFor(() => {
      expect(screen.queryByText('Reset demonstration data?')).not.toBeInTheDocument();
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
    fireEvent.click(screen.getByText('Find accommodation'));
    await waitFor(() => {
      expect(screen.getByText('8 simulated beds')).toBeInTheDocument();
      expect(screen.getByText('~140m (est.)')).toBeInTheDocument();
      expect(screen.getByText('Public Historical Listing')).toBeInTheDocument();
      expect(screen.getByText('300 historical cap (unverified)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Continue'));
    fireEvent.click(screen.getByText('Request Confirmed Placement'));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Prohibited personal or medical field rejected');
    });
  });
});
