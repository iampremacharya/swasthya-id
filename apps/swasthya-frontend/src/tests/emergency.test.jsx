import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmergencyProfileView } from '../components/EmergencyProfileView.jsx';
import { EmergencySettingsPage } from '../pages/patient/EmergencySettingsPage.jsx';
import * as apiModule from '../services/api.js';

vi.mock('../hooks/useAuth.jsx', () => ({
  useAuth: () => ({
    session: { user: { role: 'PATIENT' }, profile: { swasthyaId: 'SW-10001' } },
    refresh: vi.fn().mockResolvedValue(undefined),
  }),
}));

const BASE_PROFILE = {
  retrievedAt: '2026-12-25T12:00:00Z',
  partialAvailability: true,
  hasAnyConflict: true,
  warnings: ['Kathmandu Metro Care Hospital is offline. Do NOT assume this hospital has no records.'],
  hospitalsStatus: [
    { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital', status: 'OK', itemCount: 2 },
    { hospitalCode: 'hospital-b', hospitalName: 'Kathmandu Metro Care Hospital', status: 'UNAVAILABLE', itemCount: 0 },
  ],
  categories: {
    bloodGroup: {
      category: 'BLOOD_GROUP',
      label: 'Blood Group',
      status: 'AVAILABLE',
      displayValue: 'A+',
      hasConflict: true,
      conflictSummary: 'Conflicting blood group records detected across sources (Hospital A: A+ vs Hospital B: O+).',
      items: [
        {
          id: 'ha:bg',
          displayValue: 'A+',
          verificationStatus: 'SELF_REPORTED',
          sourceHospital: { code: 'hospital-a', name: 'Dhading Valley General Hospital' },
          lastUpdated: '2026-12-20T09:00:00Z',
          sourceRef: 'patient_master:HA-204#blood_type',
        },
        {
          id: 'hb:bg',
          displayValue: 'O+',
          verificationStatus: 'LAB_VERIFIED',
          sourceHospital: { code: 'hospital-b', name: 'Kathmandu Metro Care Hospital' },
          lastUpdated: '2026-11-15T09:00:00Z',
          sourceRef: 'person_registry:HB-871#abo_group',
        },
      ],
    },
    allergies: {
      category: 'ALLERGIES',
      label: 'Known Allergies',
      status: 'NOT_RECORDED',
      displayValue: 'Not recorded',
      hasConflict: false,
      items: [],
    },
    currentMedications: {
      category: 'CURRENT_MEDICATIONS',
      label: 'Current Medications',
      status: 'PARTIAL_UNAVAILABLE',
      displayValue: 'Not available (mapped hospital offline)',
      hasConflict: false,
      items: [],
    },
    previousMajorSurgeries: {
      category: 'PREVIOUS_MAJOR_SURGERIES',
      label: 'Previous Major Surgeries',
      status: 'NOT_RECORDED',
      displayValue: 'Not recorded',
      hasConflict: false,
      items: [],
    },
    criticalMedicalConditions: {
      category: 'CRITICAL_MEDICAL_CONDITIONS',
      label: 'Critical Medical Conditions',
      status: 'NOT_RECORDED',
      displayValue: 'Not recorded',
      hasConflict: false,
      items: [],
    },
  },
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('EmergencyProfileView', () => {
  it('renders all 5 categories, conflict warning, offline hospital warning, verification badges, and Not recorded state without empty contact card', () => {
    render(<EmergencyProfileView profile={BASE_PROFILE} emergencyContact={null} />);

    expect(screen.getByText('Blood Group')).toBeInTheDocument();
    expect(screen.getByText('Known Allergies')).toBeInTheDocument();
    expect(screen.getByText('Current Medications')).toBeInTheDocument();
    expect(screen.getByText('Previous Major Surgeries')).toBeInTheDocument();
    expect(screen.getByText('Critical Medical Conditions')).toBeInTheDocument();

    expect(screen.getByText(/Conflicting Clinical Records Detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Partial Data Availability — Hospital Offline/i)).toBeInTheDocument();
    expect(screen.getByText(/Self-Reported \(Not Lab-Verified\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Laboratory Verified/i)).toBeInTheDocument();
    expect(screen.getByText(/Not available \(mapped hospital offline\)/i)).toBeInTheDocument();
    expect(screen.getAllByText('Not recorded').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText('Patient Emergency Contact')).not.toBeInTheDocument();
  });

  it('displays optional emergency contact only when saved for authorized emergency session', () => {
    render(
      <EmergencyProfileView
        profile={BASE_PROFILE}
        emergencyContact={{
          name: 'Sunita Shrestha',
          relationship: 'Spouse',
          phone: '+977-9801003211',
          notifyEnabled: true,
        }}
      />
    );

    expect(screen.getByText('Patient Emergency Contact')).toBeInTheDocument();
    expect(screen.getByText('Sunita Shrestha')).toBeInTheDocument();
    expect(screen.getByText('Spouse')).toBeInTheDocument();
    expect(screen.getByText('+977-9801003211')).toBeInTheDocument();
    expect(screen.getByText('Notifications Enabled')).toBeInTheDocument();
  });
});

describe('EmergencySettingsPage emergency contact persistence', () => {
  let storedContact;

  beforeEach(() => {
    storedContact = {
      hasContact: false,
      name: '',
      relationship: '',
      phone: '',
      notifyEnabled: false,
      updatedAt: null,
      legacyTextNote: 'Sunita Shrestha (+977-9801003211)',
    };

    vi.spyOn(apiModule, 'api').mockImplementation(async (path, options = {}) => {
      if (path === '/api/patients/me/emergency-settings') {
        return {
          swasthyaId: 'SW-10001',
          emergencyAccessEnabled: true,
          emergencyAccessUpdatedAt: '2026-12-25T10:00:00Z',
          sessionDurationMinutes: 30,
          includedCategories: [],
          emergencyContact: { ...storedContact },
        };
      }
      if (path === '/api/patients/me/emergency-history') {
        return { requests: [], notifications: [] };
      }
      if (path === '/api/patients/me/emergency-settings/contact' && options.method === 'PUT') {
        const body = JSON.parse(options.body);
        storedContact = {
          hasContact: true,
          name: body.name,
          relationship: body.relationship || '',
          phone: body.phone,
          notifyEnabled: Boolean(body.notifyEnabled),
          updatedAt: '2026-12-25T11:00:00Z',
          legacyTextNote: '',
        };
        return { ...storedContact };
      }
      if (path === '/api/patients/me/emergency-settings/contact' && options.method === 'DELETE') {
        storedContact = {
          hasContact: false,
          name: '',
          relationship: '',
          phone: '',
          notifyEnabled: false,
          updatedAt: '2026-12-25T11:05:00Z',
          legacyTextNote: '',
        };
        return { ...storedContact };
      }
      return {};
    });
  });

  it('validates empty contact, transitions to saved card after save, supports edit/cancel, and supports remove confirmation', async () => {
    render(<EmergencySettingsPage />);

    // Initially no structured contact -> form and Save Emergency Contact button appear (legacy text is NOT treated as structured contact)
    await screen.findByRole('button', { name: /Save Emergency Contact/i });
    expect(screen.getByText(/Legacy registration note on file:/i)).toBeInTheDocument();

    // Empty submission shows validation error and does NOT call PUT or show success
    fireEvent.click(screen.getByRole('button', { name: /Save Emergency Contact/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Enter the emergency contact name/i);
    expect(apiModule.api).not.toHaveBeenCalledWith('/api/patients/me/emergency-settings/contact', expect.anything());

    // Fill valid contact (relationship omitted as optional) and save
    fireEvent.change(screen.getByLabelText(/Contact Name/i), { target: { value: 'Sunita Shrestha' } });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), { target: { value: '+977-9801003211' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Emergency Contact/i }));

    // After backend confirmation, read-only saved card appears and Save Emergency Contact button is gone
    await screen.findByText('Emergency contact saved.');
    expect(screen.getByText('Sunita Shrestha')).toBeInTheDocument();
    expect(screen.getByText('+977-9801003211')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Emergency Contact/i })).not.toBeInTheDocument();

    // Edit -> Cancel preserves saved contact
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    fireEvent.change(screen.getByLabelText(/Contact Name/i), { target: { value: 'Temporary Change' } });
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(screen.getByText('Sunita Shrestha')).toBeInTheDocument();

    // Edit -> Save Changes updates saved contact
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    fireEvent.change(screen.getByLabelText(/Relationship/i), { target: { value: 'Spouse' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await screen.findByText('Emergency contact updated.');
    expect(screen.getByText(/Relationship: Spouse/i)).toBeInTheDocument();

    // Remove Contact -> confirmation -> removes and returns to add form
    fireEvent.click(screen.getByRole('button', { name: /Remove Contact/i }));
    expect(screen.getByText(/Remove saved emergency contact\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Remove/i }));

    await screen.findByText('Emergency contact removed.');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Save Emergency Contact/i })).toBeInTheDocument();
    });
  });

  it('hydrates saved contact card immediately on refresh/reload', async () => {
    storedContact = {
      hasContact: true,
      name: 'Prem Gurung',
      relationship: 'Parent',
      phone: '+977-9802004411',
      notifyEnabled: true,
      updatedAt: '2026-12-25T10:30:00Z',
      legacyTextNote: '',
    };

    render(<EmergencySettingsPage />);
    expect(await screen.findByText('Prem Gurung')).toBeInTheDocument();
    expect(screen.getByText(/Relationship: Parent/i)).toBeInTheDocument();
    expect(screen.getByText('Notifications Enabled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Emergency Contact/i })).not.toBeInTheDocument();
  });
});
