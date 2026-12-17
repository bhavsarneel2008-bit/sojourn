import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from './App';

const mockFacilities = [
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

describe('Sojourn Frontend Application', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/facilities')) {
        return new Response(JSON.stringify({ facilities: mockFacilities }), { status: 200 });
      }
      if (url.endsWith('/referrals')) {
        return new Response(
          JSON.stringify({
            referral: {
              referralId: 'ref-test1',
              referralCode: 'SJN-ABC12',
              status: 'CONFIRMED',
              headcount: 2,
              hasWomenOrChildren: true,
              soloMale: false,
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
            attempts: [
              {
                attemptId: 'att-1',
                referralId: 'ref-test1',
                facilityId: 'dusib-584',
                sequence: 1,
                status: 'ACCEPTED',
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
            ],
            deduplicated: false,
          }),
          { status: 201 }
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
        return new Response(JSON.stringify({ events: [] }), { status: 200 });
      }
      if (url.endsWith('/ops/inspector')) {
        return new Response(
          JSON.stringify({
            executionMode: 'LOCAL_LAMBDA_ADAPTER_MOTO_DYNAMODB',
            cedarEngine: 'cedarpy',
            tables: ['sojourn-facilities', 'sojourn-referrals', 'sojourn-attempts', 'sojourn-audit-events'],
            cedarEvaluations: [],
            dynamodbOperations: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/attempts')) {
        return new Response(JSON.stringify({ attempts: [] }), { status: 200 });
      }
      if (url.endsWith('/ops/reset')) {
        return new Response(JSON.stringify({ reset: true, facilityCount: 1 }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof fetch;
  });

  it('switches between English and Hindi', async () => {
    render(<App />);
    expect(screen.getByText('Step 1 — Who needs accommodation?')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Switch language'));
    expect(screen.getByText('चरण 1 — किसे आवास की आवश्यकता है?')).toBeInTheDocument();
  });

  it('completes 3-step triage and renders QR referral pass', async () => {
    render(<App />);
    fireEvent.click(screen.getByText('Continue'));
    expect(screen.getByText('Step 2 — Group size & affordability')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Continue'));
    expect(screen.getByText('Step 3 — Confirm referral request')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Request Confirmed Placement'));
    await waitFor(() => {
      expect(screen.getByText('SJN-ABC12')).toBeInTheDocument();
      expect(screen.getByLabelText('Referral QR Code')).toBeInTheDocument();
    });
  });

  it('navigates across Operator Console, Operations Dashboard, and AWS Inspector', async () => {
    render(<App />);
    fireEvent.click(screen.getByText('Operator Console'));
    expect(screen.getByText('Incoming Referral Requests')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Operations'));
    await waitFor(() => {
      expect(screen.getByText('Unmet-Demand & Operations Dashboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Local Stack Viewer'));
    await waitFor(() => {
      expect(screen.getByText('Local Stack & Cedar Execution Viewer')).toBeInTheDocument();
    });
  });

  it('displays error banner when referral creation fails', async () => {
    const baseFetch = globalThis.fetch as ReturnType<typeof vi.fn>;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/referrals') && init?.method === 'POST') {
        return new Response(JSON.stringify({ message: 'Prohibited personal or medical field rejected' }), { status: 400 });
      }
      return baseFetch(input, init);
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
