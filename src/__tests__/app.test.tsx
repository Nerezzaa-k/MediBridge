import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import { fetchSupplyExplanation } from '../services/explainClient';

describe('MediBridge App Integration', () => {
  it('renders Facility A Insulin 4 days left headline, summary line, 3x3 table, and Reset/Run demo buttons', async () => {
    render(<App />);
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stock' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reset demo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run demo/i })).toBeInTheDocument();
    expect(screen.getByText('Simulated data')).toBeInTheDocument();

    expect(
      await screen.findByRole(
        'heading',
        { name: /Cedar Grove Clinic \(Facility A\) runs out of Insulin Glargine in 4 days/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        /shortages predicted, .* can be fixed by transfer, .* units at risk of expiring/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Stock across facilities')).toBeInTheDocument();
    expect(screen.getByText('5 units')).toBeInTheDocument();
  });

  it('approves transfer, shows Undo banner, and restores state on Undo', async () => {
    const user = userEvent.setup();
    render(<App />);

    const reviewButtons = await screen.findAllByRole('button', { name: /^Review$/i });
    const firstBtn = reviewButtons[0];
    expect(firstBtn).toBeDefined();
    if (firstBtn) {
      await user.click(firstBtn);
    }

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Approve transfer/i }));
    expect(screen.getAllByText('APPROVED').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(await screen.findByRole('button', { name: /Undo/i })).toBeInTheDocument();

    // Clicking Undo restores Cedar Grove Clinic 4 days headline
    await user.click(screen.getByRole('button', { name: /Undo/i }));
    expect(
      await screen.findByRole('heading', {
        name: /Cedar Grove Clinic \(Facility A\) runs out of Insulin Glargine in 4 days/i,
      }),
    ).toBeInTheDocument();
  }, 15000);

  it('Run demo opens Review panel paused on explanation and lets user click Approve', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Run demo/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Demo step:/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Approve transfer/i }));
    expect(screen.getAllByText('APPROVED').length).toBeGreaterThan(0);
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
