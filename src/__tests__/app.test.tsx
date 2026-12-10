import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import { fetchSupplyExplanation } from '../services/explainClient';

describe('MediBridge App Integration', () => {
  it('renders Today headline, 3 nav items, skip link, and at most 3 action cards', async () => {
    render(<App />);
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Stock' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Order List' })).toBeInTheDocument();
    expect(screen.getByText('Simulated data')).toBeInTheDocument();

    expect(
      await screen.findByText(/will run out this week/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();

    const reviewButtons = screen.getAllByRole('button', { name: /Review fix/i });
    expect(reviewButtons.length).toBeGreaterThan(0);
    expect(reviewButtons.length).toBeLessThanOrEqual(3);
  });

  it('opens Decision View from Review fix and approves transfer live', async () => {
    const user = userEvent.setup();
    render(<App />);

    const reviewButtons = await screen.findAllByRole('button', { name: /Review fix/i });
    const firstBtn = reviewButtons[0];
    expect(firstBtn).toBeDefined();
    if (firstBtn) {
      await user.click(firstBtn);
    }

    expect(await screen.findByText(/1\. Problem/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/2\. Why/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Fix/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Decide/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Approve transfer/i }));
    expect(await screen.findByRole('heading', { name: /Transfer approved/i })).toBeInTheDocument();
  }, 20000);

  it('navigates to All Stock grid and Order List', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'All Stock' }));
    expect(await screen.findByText('Insulin Glargine', {}, { timeout: 5000 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Order List' }));
    expect(await screen.findByRole('button', { name: /Export CSV/i })).toBeInTheDocument();
  });

  it('Run demo button resolves Cedar Grove Insulin Glargine stockout with clear outcome', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Run demo/i }));
    expect(
      await screen.findByText(/Demo complete: Transfer approved/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText(/What changed:/i)).toBeInTheDocument();
  });

  it('AI client falls back to rule-based explanation when /api/explain fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    const facts = {
      facilityName: 'Cedar Grove Clinic',
      medicineName: 'Insulin Glargine',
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
