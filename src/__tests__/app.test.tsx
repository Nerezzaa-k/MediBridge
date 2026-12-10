import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import { fetchSupplyExplanation } from '../services/explainClient';

describe('MediBridge App Integration', () => {
  it('renders Today headline, 4 nav items, 3x3 stock table, and problem rows', async () => {
    render(<App />);
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stock' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByText('Simulated data')).toBeInTheDocument();

    expect(
      await screen.findByRole(
        'heading',
        { name: /Facility A runs out of Insulin Glargine in 4 days/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();

    expect(screen.getByText('Network Stock (3 × 3)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Review$/i }).length).toBeGreaterThan(0);
  });

  it('opens Review transfer slip, approves proposal, stamps APPROVED, and logs in History', async () => {
    const user = userEvent.setup();
    render(<App />);

    const reviewButtons = await screen.findAllByRole('button', { name: /^Review$/i });
    const firstBtn = reviewButtons[0];
    expect(firstBtn).toBeDefined();
    if (firstBtn) {
      await user.click(firstBtn);
    }

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText(/A transfer is only a PROPOSAL until authorised staff approve it/i),
    ).toBeInTheDocument();
    expect(screen.getByText('14-Day Stock Timeline')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Approve transfer/i }));
    const approvedStamps = await screen.findAllByText('APPROVED');
    expect(approvedStamps.length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(
      await screen.findByText(/Decision History & Impact/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/APPROVED:/i).length).toBeGreaterThan(0);
  }, 15000);

  it('navigates to Stock and Orders screens', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Stock' }));
    expect(
      await screen.findByText(/Full Stock & Batch Ledger/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Orders' }));
    expect(await screen.findByRole('button', { name: /Export CSV/i })).toBeInTheDocument();
  });

  it('Run demo button opens approved transfer slip for Facility A / Medicine X', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Run demo/i }));
    expect(
      await screen.findByText(/APPROVED \(Demo Executed\)/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
  });

  it('AI client falls back to rule-based explanation when /api/explain fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    const facts = {
      facilityName: 'Facility A (Cedar Grove Clinic)',
      medicineName: 'Insulin Glargine (Medicine X)',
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
