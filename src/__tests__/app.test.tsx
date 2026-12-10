import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import { clearExplanationCache, fetchSupplyExplanation } from '../services/explainClient';

describe('MediBridge App Integration', () => {
  beforeEach(() => {
    clearExplanationCache();
  });

  it('renders Facility A Insulin 4 days left headline, demand surge slider, and Stock across facilities', async () => {
    render(<App />);
    expect(screen.getByText('Skip to main content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stock' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reset demo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run demo/i })).toBeInTheDocument();

    expect(
      await screen.findByRole(
        'heading',
        { name: /Cedar Grove Clinic \(Facility A\) runs out of Insulin Glargine in 4 days/i },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();

    expect(screen.getByText('Stock across facilities')).toBeInTheDocument();
    expect(screen.getByLabelText('Demand surge')).toBeInTheDocument();

    // Demand surge slider updates multiplier label
    const slider = screen.getByLabelText('Demand surge');
    fireEvent.change(slider, { target: { value: '1.5' } });
    expect(screen.getByText('1.50x')).toBeInTheDocument();
  });

  it('opens Review slip, traps/returns focus on close, shows source label, and supports Undo', async () => {
    const user = userEvent.setup();
    render(<App />);

    const reviewButtons = await screen.findAllByRole('button', { name: /^Review$/i });
    const firstBtn = reviewButtons[0];
    expect(firstBtn).toBeDefined();
    if (!firstBtn) return;

    firstBtn.focus();
    await user.click(firstBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('Rule-based explanation')).toBeInTheDocument();

    // Closing returns focus to the trigger button
    await user.click(screen.getByRole('button', { name: /Close review slip/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(firstBtn);

    // Reopen and approve
    await user.click(firstBtn);
    await user.click(screen.getByRole('button', { name: /Approve transfer/i }));
    expect(screen.getAllByText('APPROVED').length).toBeGreaterThan(0);

    // After Approve unmounts the Approve/Reject buttons, Tab must keep focus inside the dialog
    await user.tab();
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(await screen.findByRole('button', { name: /Undo/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Undo/i }));
    expect(
      await screen.findByRole('heading', {
        name: /Cedar Grove Clinic \(Facility A\) runs out of Insulin Glargine in 4 days/i,
      }),
    ).toBeInTheDocument();
  }, 15000);

  it('shows estimated cost on Orders screen', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Orders' }));
    expect(await screen.findByText('Est. Cost', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/Total estimated cost:/i)).toBeInTheDocument();
  });

  it('does not cache fallback results from failed requests so temporary errors can be retried', async () => {
    const facts = {
      facilityName: 'Facility A (Cedar Grove Clinic)',
      medicineName: 'Insulin Glargine (Medicine X)',
      currentStock: 5,
      projectedDailyDemand: 1.3,
      daysOfCover: 3.8,
      stockoutDate: '2026-12-14',
      expiringUnitsAtNetwork: 18,
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Temporary network error'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            cause: '5 units left at Cedar Grove Clinic.',
            affectedFacilities: ['Facility A (Cedar Grove Clinic)'],
            action: 'Approve transfer from Facility B.',
            riskIfIgnored: 'Stockout on 2026-12-14.',
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'X-Explanation-Source': 'gemini',
            },
          },
        ),
      );

    const first = await fetchSupplyExplanation(facts);
    expect(first.source).toBe('rule-based');
    expect(first).toEqual(buildRuleBasedExplanation(facts));

    // Second call retries fetch because the failed fallback was not cached
    const second = await fetchSupplyExplanation(facts);
    expect(second.source).toBe('gemini');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Third call hits the cache for the valid response
    const third = await fetchSupplyExplanation(facts);
    expect(third.source).toBe('gemini');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    fetchSpy.mockRestore();
  });
});
