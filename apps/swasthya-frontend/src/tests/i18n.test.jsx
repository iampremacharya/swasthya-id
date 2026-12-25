import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageSwitcher } from '../components/LanguageSwitcher.jsx';
import { RecordList } from '../components/RecordList.jsx';
import { EN_MESSAGES } from '../i18n/en.js';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../i18n/index.jsx';
import { NE_MESSAGES } from '../i18n/ne.js';
import { PortalLayout } from '../layouts/PortalLayout.jsx';
import { LandingPage } from '../pages/LandingPage.jsx';
import { PatientDashboard } from '../pages/patient/PatientDashboard.jsx';
import { PatientHistoryPage } from '../pages/patient/PatientHistoryPage.jsx';
import { ProviderDashboard } from '../pages/provider/ProviderDashboard.jsx';
import { ProviderEmergencyPage } from '../pages/provider/ProviderEmergencyPage.jsx';
import { RequestAccessPage } from '../pages/provider/RequestAccessPage.jsx';
import { SessionRecordsPage } from '../pages/provider/SessionRecordsPage.jsx';
import * as apiModule from '../services/api.js';

let mockSessionState = {
  user: { id: 'u1', email: 'aarav.patient@demo.swasthya.test', role: 'PATIENT' },
  profile: {
    swasthyaId: 'SW-10001',
    fullName: 'Aarav Shrestha (Synthetic)',
    dateOfBirth: '1991-05-14',
    bloodGroup: 'O+',
    phone: '+977-9801003210',
    emergencyAccessEnabled: false,
  },
};

vi.mock('../hooks/useAuth.jsx', () => ({
  useAuth: () => ({
    session: mockSessionState,
    loading: false,
    logout: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
  }),
}));

function collectKeys(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) out.push(...collectKeys(v, full));
    else out.push(full);
  }
  return out;
}

function createMemoryStorage() {
  let store = {};
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    setItem(key, value) {
      store[String(key)] = String(value);
    },
    removeItem(key) {
      delete store[String(key)];
    },
    clear() {
      store = {};
    },
  };
}

function ensureMockStorage() {
  if (typeof window !== 'undefined' && (!window.localStorage || typeof window.localStorage.clear !== 'function')) {
    const storage = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', { value: storage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  }
}

beforeEach(() => {
  ensureMockStorage();
  window.localStorage.clear();
  document.documentElement.lang = 'en';
  apiModule.setApiLocale('en');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Bilingual i18n dictionaries, switcher & localStorage persistence', () => {
  it('maintains 100% key parity between English and Nepali dictionaries', () => {
    const enKeys = new Set(collectKeys(EN_MESSAGES));
    const neKeys = new Set(collectKeys(NE_MESSAGES));
    expect([...enKeys].filter((k) => !neKeys.has(k))).toEqual([]);
    expect([...neKeys].filter((k) => !enKeys.has(k))).toEqual([]);
  });

  it('defaults to English, persists Nepali selection in localStorage, updates html lang, and restores on remount', () => {
    const { unmount } = render(
      <I18nProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </I18nProvider>
    );

    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByText(/One health identity\. Multiple independent hospitals/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'नेपाली' }));

    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ne');
    expect(document.documentElement.lang).toBe('ne');
    expect(apiModule.getApiLocale()).toBe('ne');
    expect(screen.getByText(/एउटै स्वास्थ्य पहिचान। अनेक स्वतन्त्र अस्पताल/)).toBeInTheDocument();

    unmount();

    // Fresh mount reads persisted 'ne' from localStorage
    render(
      <I18nProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </I18nProvider>
    );
    expect(document.documentElement.lang).toBe('ne');
    expect(screen.getByText(/एउटै स्वास्थ्य पहिचान। अनेक स्वतन्त्र अस्पताल/)).toBeInTheDocument();
  });
});

describe('Patient Portal localization & clinical record preservation', () => {
  it('renders PatientDashboard, navigation, and key-based notifications in Nepali while preserving clinical data unchanged', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'ne');
    mockSessionState = {
      user: { id: 'u1', email: 'aarav.patient@demo.swasthya.test', role: 'PATIENT' },
      profile: {
        swasthyaId: 'SW-10001',
        fullName: 'Aarav Shrestha (Synthetic)',
        dateOfBirth: '1991-05-14',
        bloodGroup: 'O+',
        phone: '+977-9801003210',
        emergencyAccessEnabled: false,
      },
    };

    vi.spyOn(apiModule, 'api').mockImplementation(async (path) => {
      if (path === '/api/patients/me/hospitals') {
        return [
          { code: 'swasthya_id', name: 'स्वास्थ्य आईडी स्वास्थ्य वालेट', city: 'प्लेटफर्म भल्ट', connected: true, localPatientId: 'SW-10001' },
          { code: 'hospital-a', name: 'Dhading Valley General Hospital', city: 'Dhading Besi', connected: true, localPatientId: 'HA-204' },
        ];
      }
      if (path === '/api/patients/me/share-requests') return [];
      if (path === '/api/patients/me/link-requests') return [];
      if (path === '/api/patients/me/notifications') {
        return [
          {
            id: 'n1',
            type: 'ACCESS_REQUEST',
            i18nKey: 'notif.accessRequest',
            i18nParams: {
              providerName: 'Dr. Priya Adhikari',
              hospitalName: 'Kathmandu Metro Care Hospital',
              count: 2,
              purpose: 'Review',
            },
            title: 'Fallback',
            message: 'Fallback',
            created_at: '2026-12-25T10:00:00Z',
          },
        ];
      }
      if (path === '/api/patients/me/access-history') return [];
      return [];
    });

    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/patient']}>
          <PortalLayout mode="PATIENT">
            <PatientDashboard />
          </PortalLayout>
        </MemoryRouter>
      </I18nProvider>
    );

    expect(await screen.findByText(/स्वागत छ, Aarav/)).toBeInTheDocument();
    expect(screen.getByText('बिरामी पोर्टल')).toBeInTheDocument();
    expect(screen.getByText('स्वास्थ्य वालेट')).toBeInTheDocument();
    expect(screen.getByText('धादिङ भ्याली जनरल अस्पताल')).toBeInTheDocument();
    // Notification rendered in Nepali via i18nKey + i18nParams
    expect(screen.getByText('नयाँ स्वास्थ्य अभिलेख पहुँच अनुरोध')).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Priya Adhikari \(Kathmandu Metro Care Hospital\)/)).toBeInTheDocument();

    // Verify original clinical record text remains untouched when wrapped in Nepali UI
    render(
      <I18nProvider initialLocale="ne">
        <RecordList
          records={[
            {
              id: 'hospital-a:Observation:HA-L-301',
              sourceRecordId: 'HA-L-301',
              resourceType: 'Observation',
              category: 'LAB_REPORT',
              display: 'Hemoglobin',
              effectiveDate: '2026-11-04T15:10:00Z',
              value: '13.4',
              unit: 'g/dL',
              summary: 'Complete blood count marker',
              sourceHospital: { code: 'hospital-a', name: 'Dhading Valley General Hospital' },
              sourceSystem: 'FHIR_R4_HTTP_ADAPTER',
            },
          ]}
        />
      </I18nProvider>
    );
    expect(screen.getByText('Hemoglobin')).toBeInTheDocument();
    expect(screen.getByText(/13\.4 g\/dL/)).toBeInTheDocument();
    expect(screen.getByText('Complete blood count marker')).toBeInTheDocument();
    expect(screen.getByText('प्रयोगशाला प्रतिवेदन र भाइटल्स')).toBeInTheDocument();
  });

  it('localizes PatientHistoryPage table headers and decision badges', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'ne');
    vi.spyOn(apiModule, 'api').mockResolvedValue([
      {
        id: 'a1',
        created_at: '2026-12-25T10:00:00Z',
        action: 'EMERGENCY_ACCESS_DENIED',
        actor_role: 'DOCTOR',
        decision: 'DENIED',
        reason_code: 'EMERGENCY_ACCESS_DISABLED',
        source_code: 'hospital-a',
      },
    ]);

    render(
      <I18nProvider>
        <PatientHistoryPage />
      </I18nProvider>
    );

    expect(await screen.findByText('पहुँच र सहमति अडिट इतिहास')).toBeInTheDocument();
    expect(screen.getByText('EMERGENCY_ACCESS_DENIED')).toBeInTheDocument();
    expect(screen.getByText('चिकित्सक')).toBeInTheDocument();
    expect(screen.getByText('अस्वीकृत')).toBeInTheDocument();
  });
});

describe('Provider Portal localization & preserved Phase 1 guards', () => {
  beforeEach(() => {
    mockSessionState = {
      user: { id: 'u2', email: 'dr.adhiraj@hospital-b.demo.swasthya.test', role: 'PROVIDER' },
      profile: {
        providerCode: 'DR-B01',
        fullName: 'Dr. Priya Adhikari (Synthetic)',
        specialty: 'Emergency & Internal Medicine',
        hospital: { code: 'hospital-b', name: 'Kathmandu Metro Care Hospital' },
      },
    };
  });

  it('translates ProviderDashboard, RequestAccessPage, SessionRecordsPage, and ProviderEmergencyPage cleanly between EN and नेपाली', async () => {
    vi.spyOn(apiModule, 'api').mockImplementation(async (path) => {
      if (path === '/api/providers/sessions') {
        return [
          {
            id: 's1',
            initiationType: 'PROVIDER_REQUEST',
            status: 'PENDING_CONSENT',
            patient: { swasthyaId: 'SW-10001', displayName: 'Swasthya Patient (SW-10001)' },
            requestedSources: ['hospital-a'],
            createdAt: '2026-12-25T10:00:00Z',
          },
        ];
      }
      if (path === '/api/share-sessions/s1') {
        return {
          id: 's1',
          initiationType: 'PROVIDER_REQUEST',
          status: 'PENDING_CONSENT',
          patient: { swasthyaId: 'SW-10001', fullName: 'Swasthya Patient (SW-10001)' },
          requestedSources: ['hospital-a'],
          requestedCategories: ['DIAGNOSIS'],
          purpose: 'Consultation review',
        };
      }
      if (path === '/api/emergency/reasons') {
        return { reasons: [{ code: 'UNCONSCIOUS_PATIENT', label: 'Unconscious or unresponsive patient' }] };
      }
      if (path === '/api/emergency/sessions') {
        return { serverTime: '2026-12-25T10:00:00Z', sessions: [] };
      }
      return {};
    });

    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/provider']}>
          <PortalLayout mode="PROVIDER">
            <Routes>
              <Route path="/provider" element={<ProviderDashboard />} />
              <Route path="/provider/request" element={<RequestAccessPage />} />
              <Route path="/provider/sessions/:id" element={<SessionRecordsPage />} />
              <Route path="/provider/emergency" element={<ProviderEmergencyPage />} />
            </Routes>
          </PortalLayout>
        </MemoryRouter>
      </I18nProvider>
    );

    expect(await screen.findByText('Recent Sharing Sessions')).toBeInTheDocument();
    expect(screen.getByText('PROVIDER PORTAL')).toBeInTheDocument();

    // Switch to Nepali dynamically via sidebar toggle
    fireEvent.click(screen.getAllByRole('button', { name: 'नेपाली' })[0]);

    await waitFor(() => {
      expect(screen.getByText('चिकित्सक / प्रदायक पोर्टल')).toBeInTheDocument();
      expect(screen.getByText('हालका साझेदारी सत्रहरू')).toBeInTheDocument();
      expect(screen.getByText('सहमति प्रतीक्षामा')).toBeInTheDocument();
    });

    // Navigate to SessionRecordsPage in Nepali — verify consent lock remains translated and enforced
    fireEvent.click(screen.getByRole('link', { name: /खोल्नुहोस्/ }));
    expect(await screen.findByText(/अभिलेखहरू बन्द छन्/)).toBeInTheDocument();
    expect(screen.getByText(/बिरामीले आफ्नो स्वास्थ्य आईडी पोर्टलमा OTP प्रविष्ट गरी/)).toBeInTheDocument();

    // Navigate to RequestAccessPage in Nepali
    fireEvent.click(screen.getByRole('link', { name: /पहुँच अनुरोध/ }));
    expect(await screen.findByText('बिरामी खोज्नुहोस् र अभिलेख पहुँच अनुरोध गर्नुहोस्')).toBeInTheDocument();

    // Navigate to ProviderEmergencyPage in Nepali — verify 30-min emergency workflow stays localized
    fireEvent.click(screen.getByRole('link', { name: /आपतकालीन पहुँच/ }));
    expect(await screen.findByText('आपतकालीन पहुँच अनुरोध')).toBeInTheDocument();
    expect(screen.getByText('मेरा आपतकालीन सत्रहरू (व्यक्तिगत मात्र)')).toBeInTheDocument();
    expect(LanguageSwitcher).toBeDefined();
  });
});
