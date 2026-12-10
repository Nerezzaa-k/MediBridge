import React from 'react';
import type { ExplainResponse } from '../domain/types';

interface ExplanationSectionProps {
  explanation: ExplainResponse | null;
  loading: boolean;
}

export const ExplanationSection: React.FC<ExplanationSectionProps> = ({ explanation, loading }) => (
  <section className="space-y-2 border-b border-rule pb-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
        Why &amp; Risk Assessment
      </h3>
      {explanation && (
        <span className="text-xs font-medium text-muted">
          {explanation.source === 'gemini' ? 'Explained by Gemini AI' : 'Rule-based explanation'}
        </span>
      )}
    </div>
    {loading && !explanation ? (
      <p className="text-sm text-muted">Preparing explanation...</p>
    ) : explanation ? (
      <div className="space-y-2 text-sm text-ink">
        <p>
          {explanation.cause} {explanation.action}
        </p>
        <p className="text-muted">
          <strong className="text-ink">Affected facilities:</strong>{' '}
          {explanation.affectedFacilities.join(', ')}
        </p>
        <p className="text-urgent">
          <strong>Risk if ignored:</strong> {explanation.riskIfIgnored}
        </p>
      </div>
    ) : null}
  </section>
);
