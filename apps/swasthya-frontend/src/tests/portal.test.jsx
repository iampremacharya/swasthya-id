import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LandingPage } from '../pages/LandingPage.jsx';
import { RecordList, SourceStatusBanner } from '../components/RecordList.jsx';

describe('Swasthya ID UI components', () => {
  it('renders landing page with both Flow A and Flow B product promise', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/One health identity\. Multiple independent hospitals/i)).toBeInTheDocument();
    expect(screen.getByText(/Flow A: Patient-Initiated QR/i)).toBeInTheDocument();
    expect(screen.getByText(/Flow B: Doctor Request/i)).toBeInTheDocument();
  });

  it('displays normalized records with source hospital provenance and local record ID', () => {
    render(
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
            interpretation: 'NORMAL',
            sourceHospital: { code: 'hospital-a', name: 'Dhading Valley General Hospital' },
            sourceSystem: 'FHIR_R4_HTTP_ADAPTER',
          },
        ]}
      />
    );
    expect(screen.getByText('Hemoglobin')).toBeInTheDocument();
    expect(screen.getByText('HA-L-301')).toBeInTheDocument();
    expect(screen.getByText(/Dhading Valley General Hospital/i)).toBeInTheDocument();
  });

  it('displays partial source failure warning prominently', () => {
    render(
      <SourceStatusBanner
        partialFailure={true}
        sourcesStatus={[
          { sourceCode: 'hospital-a', sourceName: 'Hospital A', status: 'OK', recordCount: 3 },
          { sourceCode: 'hospital-b', sourceName: 'Hospital B', status: 'UNAVAILABLE', recordCount: 0 },
        ]}
        warnings={['Kathmandu Metro Care Hospital FHIR adapter is currently unreachable.']}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Partial source availability/i);
    expect(screen.getByText(/Hospital B: UNAVAILABLE/i)).toBeInTheDocument();
  });
});
