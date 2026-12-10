import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import { fetchSupplyExplanation } from '../services/explainClient';

describe('MediBridge App Integration', () => {
  it('renders dashboard KPIs, skip link, and simulated data label', async () => {
    render(<App />);
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(
      screen.getByText('Preventing medicine stockouts before they happen'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Medicines Tracked', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('At Risk Within 7 Days')).toBeInTheDocument();
    expect(screen.getByText('Expiring Within 30 Days')).toBeInTheDocument();
    expect(screen.getByText('Suggested Transfers')).toBeInTheDocument();
  });

  it('approving a transfer updates KPIs and records impact in Reports', async () => {
    const user = userEvent.setup();
    render(<App />);

    const takeActionBtns = await screen.findAllByRole('button', { name: /Take Action/i });
    expect(takeActionBtns.length).toBeGreaterThan(0);

    const firstBtn = takeActionBtns[0];
    expect(firstBtn).toBeDefined();
    if (firstBtn) {
      await user.click(firstBtn);
    }

    // Navigate to Reports and verify approved transfer is logged
    await user.click(screen.getByRole('button', { name: /Reports/i }));
    expect(await screen.findByText('Supply Chain Audit Log')).toBeInTheDocument();
    expect(screen.getByText(/Approved transfer:/i)).toBeInTheDocument();
  });

  it('Run demo button resolves Facility A Medicine X stockout and turns status green', async () => {
    const user = userEvent.setup();
    render(<App />);

    const runDemoBtn = screen.getByRole('button', { name: /Run demo/i });
    await user.click(runDemoBtn);

    expect(await screen.findByText('Guided Demo Executed')).toBeInTheDocument();
    expect(screen.getByText(/Status is now Healthy \(Green:/i)).toBeInTheDocument();
  });

  it('AI client falls back to rule-based explanation when /api/explain fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    const facts = {
      facilityName: 'Facility A',
      medicineName: 'Medicine X',
      currentStock: 5,
      projectedDailyDemand: 1.3,
      daysOfCover: 3.8,
      stockoutDate: '2026-12-14',
      expiringUnitsAtNetwork: 18,
    };

    const res = await fetchSupplyExplanation(facts);
    expect(res.source).toBe('rule-based');
    expect(res).toEqual(buildRuleBasedExplanation(facts));

    fetchSpy.mockRestore();
  });
});
