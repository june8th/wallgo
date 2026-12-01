import { useEffect, useState } from 'react';
import type { RuleVariant } from '../engine';
import { useI18n } from '../i18n';
import type { RuleBullet } from '../i18n';
import type { MatchFinalBoardSnapshot, MatchPlayerSummary } from '../shared';
import { MiniBoardPreview } from './MiniBoardPreview';

export interface RulesModalProps {
  open: boolean;
  initialVariant: RuleVariant;
  onClose: () => void;
}

type RulesTab = 'wallgo1' | 'wallgo2' | 'scoring';

const RULES_PREVIEW_PLAYERS: readonly Pick<MatchPlayerSummary, 'playerId' | 'colorToken'>[] = [
  { playerId: 0, colorToken: 'p1' },
  { playerId: 1, colorToken: 'p2' },
];

const RULES_STEP_BOARDS: readonly [
  MatchFinalBoardSnapshot,
  MatchFinalBoardSnapshot,
  MatchFinalBoardSnapshot,
] = [
  // Step 1: Piece moved orthogonally
  {
    pieces: [
      { id: 'r1_p0', ownerId: 0, kind: 'standard', row: 3, col: 4 },
      { id: 'r1_p1', ownerId: 1, kind: 'standard', row: 1, col: 5 },
    ],
    walls: {},
    lastPlacedWall: null,
  },
  // Step 2: Adjacent wall placed next to moved piece
  {
    pieces: [
      { id: 'r2_p0', ownerId: 0, kind: 'standard', row: 3, col: 4 },
      { id: 'r2_p1', ownerId: 1, kind: 'standard', row: 1, col: 5 },
    ],
    walls: {
      'v:3:4': { orientation: 'v', row: 3, col: 4, ownerId: 0 },
    },
    lastPlacedWall: { orientation: 'v', row: 3, col: 4 },
  },
  // Step 3: Closing wall secures 4-cell territory
  {
    pieces: [
      { id: 'r3_p0_a', ownerId: 0, kind: 'standard', row: 1, col: 1 },
      { id: 'r3_p0_b', ownerId: 0, kind: 'standard', row: 5, col: 2 },
      { id: 'r3_p1', ownerId: 1, kind: 'standard', row: 4, col: 5 },
    ],
    walls: {
      'h:1:0': { orientation: 'h', row: 1, col: 0, ownerId: 0 },
      'h:1:1': { orientation: 'h', row: 1, col: 1, ownerId: 0 },
      'v:0:1': { orientation: 'v', row: 0, col: 1, ownerId: 0 },
      'v:1:1': { orientation: 'v', row: 1, col: 1, ownerId: 0 },
    },
    lastPlacedWall: { orientation: 'v', row: 1, col: 1 },
  },
];

function RulesVisualGuide() {
  const { t } = useI18n();
  return (
    <div className="rules-visual-guide">
      <p className="rules-visual-title">{t.rules.visualGuideTitle}</p>
      <div className="rules-visual-grid">
        {RULES_STEP_BOARDS.map((board, index) => (
          <div key={index} className="rules-visual-step">
            <MiniBoardPreview
              board={board}
              players={RULES_PREVIEW_PLAYERS}
              className="mini-board--rules"
              ariaLabel={t.rules.visualStepAria(index + 1)}
            />
            <span className="rules-visual-caption">{t.rules.visualSteps[index]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RulesBulletList({ items }: { items: readonly RuleBullet[] }) {
  return (
    <ul className="rules-list">
      {items.map((item) => (
        <li key={item.lead}>
          <strong>{item.lead}</strong>: {item.body}
          {item.emphasis && <strong>{item.emphasis}</strong>}
          {item.bodyAfter}
        </li>
      ))}
    </ul>
  );
}

export function RulesModal({ open, initialVariant, onClose }: RulesModalProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<RulesTab>(initialVariant);

  useEffect(() => {
    if (open) {
      setActiveTab(initialVariant);
    }
  }, [open, initialVariant]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        data-testid="rules-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <h2 id="rules-modal-title" className="modal-title">
              {t.rules.title}
            </h2>
            <p className="modal-subtitle">{t.rules.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn-modal-close"
            data-testid="rules-close-button"
            aria-label={t.rules.closeAria}
            onClick={onClose}
          >
            {t.common.close}
          </button>
        </header>

        <div className="rules-tabs" role="tablist" aria-label={t.rules.tabsAria}>
          <button
            type="button"
            role="tab"
            className="rules-tab"
            data-testid="rules-tab-wallgo1"
            aria-selected={activeTab === 'wallgo1'}
            onClick={() => setActiveTab('wallgo1')}
          >
            {t.rules.tabWallGo1}
          </button>
          <button
            type="button"
            role="tab"
            className="rules-tab"
            data-testid="rules-tab-wallgo2"
            aria-selected={activeTab === 'wallgo2'}
            onClick={() => setActiveTab('wallgo2')}
          >
            {t.rules.tabWallGo2}
          </button>
          <button
            type="button"
            role="tab"
            className="rules-tab"
            data-testid="rules-tab-scoring"
            aria-selected={activeTab === 'scoring'}
            onClick={() => setActiveTab('scoring')}
          >
            {t.rules.tabScoring}
          </button>
        </div>

        <div className="modal-body" role="tabpanel">
          {activeTab === 'wallgo1' && (
            <div className="rules-section">
              <RulesVisualGuide />
              <RulesBulletList items={t.rules.wg1Items} />
            </div>
          )}

          {activeTab === 'wallgo2' && (
            <div className="rules-section">
              <div className="rules-diagrams">
                <div className="rules-diagram-card">
                  <svg
                    width="78"
                    height="78"
                    viewBox="0 0 80 80"
                    fill="none"
                    role="img"
                    aria-label={t.rules.wg2DiagramSquareAria}
                  >
                    <title>{t.rules.wg2DiagramSquareSvgTitle}</title>
                    <rect
                      x="2"
                      y="2"
                      width="76"
                      height="76"
                      rx="10"
                      fill="#F7F3EA"
                      stroke="#D4C7B2"
                    />
                    <rect x="30" y="30" width="20" height="20" rx="4" fill="#C84B31" />
                    <path
                      d="M40 26V10M40 54V70M26 40H10M54 40H70"
                      stroke="#C48320"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle cx="40" cy="12" r="3" fill="#C48320" />
                    <circle cx="40" cy="68" r="3" fill="#C48320" />
                    <circle cx="12" cy="40" r="3" fill="#C48320" />
                    <circle cx="68" cy="40" r="3" fill="#C48320" />
                  </svg>
                  <span className="rules-diagram-title">
                    {t.rules.wg2DiagramSquareTitle}
                  </span>
                  <span className="rules-diagram-desc">
                    {t.rules.wg2DiagramSquareDesc}
                  </span>
                </div>
                <div className="rules-diagram-card">
                  <svg
                    width="78"
                    height="78"
                    viewBox="0 0 80 80"
                    fill="none"
                    role="img"
                    aria-label={t.rules.wg2DiagramRoundAria}
                  >
                    <title>{t.rules.wg2DiagramRoundSvgTitle}</title>
                    <rect
                      x="2"
                      y="2"
                      width="76"
                      height="76"
                      rx="10"
                      fill="#F7F3EA"
                      stroke="#D4C7B2"
                    />
                    <circle cx="40" cy="40" r="10" fill="#2B5F8F" />
                    <path
                      d="M40 28V20H54M40 28V20H26M40 52V60H54M40 52V60H26"
                      stroke="#C48320"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="56" cy="20" r="3" fill="#C48320" />
                    <circle cx="24" cy="20" r="3" fill="#C48320" />
                    <circle cx="56" cy="60" r="3" fill="#C48320" />
                    <circle cx="24" cy="60" r="3" fill="#C48320" />
                  </svg>
                  <span className="rules-diagram-title">
                    {t.rules.wg2DiagramRoundTitle}
                  </span>
                  <span className="rules-diagram-desc">
                    {t.rules.wg2DiagramRoundDesc}
                  </span>
                </div>
              </div>
              <RulesBulletList items={t.rules.wg2Items} />
            </div>
          )}

          {activeTab === 'scoring' && (
            <div className="rules-section">
              <RulesVisualGuide />
              <RulesBulletList items={t.rules.scoringItems} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
