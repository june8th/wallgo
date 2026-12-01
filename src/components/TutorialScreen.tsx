import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canToggleWallBreak,
  getInteractiveWalls,
  getPieceValidMoves,
} from '../engine';
import type { GameState, WallEdge } from '../engine';
import { LanguageToggle, useI18n } from '../i18n';
import {
  TUTORIAL_TOTAL_STEPS,
  applyTutorialCellClick,
  applyTutorialToggleWallBreak,
  applyTutorialWallClick,
  createTutorialStepState,
  getTutorialGuideTarget,
  getTutorialStep4SubStage,
} from '../tutorial/scenarios';
import type { TutorialFeedbackKind, TutorialStepId } from '../tutorial/scenarios';
import { Board } from './Board';
import type { BoardGuideHighlight } from './Board';

export interface TutorialScreenProps {
  onComplete: () => void;
  onStartQuickAi: () => void;
  onGoHome: () => void;
  onSkip: () => void;
}

const STEP_ADVANCE_DELAY_MS: Record<TutorialStepId, number> = {
  1: 500,
  2: 500,
  3: 1100,
  4: 450,
};

export function TutorialScreen({
  onComplete,
  onStartQuickAi,
  onGoHome,
  onSkip,
}: TutorialScreenProps) {
  const { t } = useI18n();
  const [step, setStep] = useState<TutorialStepId>(1);
  const [completed, setCompleted] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [state, setState] = useState<GameState>(() => createTutorialStepState(1));
  const [feedback, setFeedback] = useState<TutorialFeedbackKind | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearAdvanceTimer();
    };
  }, []);

  const handleReplay = () => {
    clearAdvanceTimer();
    setCompleted(false);
    setIsTransitioning(false);
    setStep(1);
    setState(createTutorialStepState(1));
    setFeedback(null);
  };

  const scheduleStepAdvance = (currentStep: TutorialStepId) => {
    clearAdvanceTimer();
    setIsTransitioning(true);
    if (currentStep === 4) {
      onComplete();
      advanceTimerRef.current = window.setTimeout(() => {
        advanceTimerRef.current = null;
        setIsTransitioning(false);
        setCompleted(true);
      }, STEP_ADVANCE_DELAY_MS[4]);
      return;
    }

    const nextStep = (currentStep + 1) as TutorialStepId;
    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      setStep(nextStep);
      setState(createTutorialStepState(nextStep));
      setFeedback(null);
      setIsTransitioning(false);
    }, STEP_ADVANCE_DELAY_MS[currentStep]);
  };

  const validMoves = useMemo(() => {
    if (completed || isTransitioning || state.phase !== 'move_piece') {
      return [];
    }
    const pieceId = state.turnSubState.selectedPieceId;
    if (!pieceId) {
      return [];
    }
    return getPieceValidMoves(state, pieceId);
  }, [completed, isTransitioning, state]);

  const interactiveWalls = useMemo(() => {
    if (completed || isTransitioning) {
      return [];
    }
    return getInteractiveWalls(state);
  }, [completed, isTransitioning, state]);

  const guideHighlight: BoardGuideHighlight | null = useMemo(() => {
    if (completed || isTransitioning) {
      return null;
    }
    const target = getTutorialGuideTarget(step, state);
    return {
      pieceId: target.pieceId ?? null,
      cell: target.cell ?? null,
      wall: target.wall ?? null,
    };
  }, [completed, isTransitioning, step, state]);

  const handleCellClick = (row: number, col: number) => {
    if (completed || isTransitioning) return;
    const outcome = applyTutorialCellClick(step, state, { row, col });
    setState(outcome.nextState);
    setFeedback(outcome.feedback);
    if (outcome.completed) {
      scheduleStepAdvance(step);
    }
  };

  const handleWallClick = (edge: WallEdge) => {
    if (completed || isTransitioning) return;
    const outcome = applyTutorialWallClick(step, state, edge);
    setState(outcome.nextState);
    setFeedback(outcome.feedback);
    if (outcome.completed) {
      scheduleStepAdvance(step);
    }
  };

  const handleToggleWallBreak = () => {
    if (completed || isTransitioning) return;
    const outcome = applyTutorialToggleWallBreak(step, state);
    setState(outcome.nextState);
    setFeedback(outcome.feedback);
  };

  const myScore = state.territory.scores[0]?.totalTerritory ?? 0;
  const step4SubStage = step === 4 ? getTutorialStep4SubStage(state) : null;
  const wallBreakEnabled =
    step === 4 &&
    !completed &&
    !isTransitioning &&
    step4SubStage === 'toggle_break' &&
    canToggleWallBreak(state);

  const stepTitle =
    step === 1
      ? t.tutorial.step1Title
      : step === 2
        ? t.tutorial.step2Title
        : step === 3
          ? t.tutorial.step3Title
          : t.tutorial.step4Title;

  const stepPrompt = (() => {
    if (step === 1) {
      return state.phase === 'select_piece'
        ? t.tutorial.step1SelectPrompt
        : t.tutorial.step1MovePrompt;
    }
    if (step === 2) {
      return t.tutorial.step2Prompt;
    }
    if (step === 3) {
      return isTransitioning ? t.tutorial.step3Celebration : t.tutorial.step3Prompt;
    }
    if (step4SubStage === 'toggle_break') {
      return t.tutorial.step4TogglePrompt;
    }
    if (step4SubStage === 'break_wall') {
      return t.tutorial.step4BreakPrompt;
    }
    if (step4SubStage === 'move_after_break') {
      return t.tutorial.step4MovePrompt;
    }
    return t.tutorial.step4WallPrompt;
  })();

  const feedbackMessage = (() => {
    if (feedback === 'step_complete') {
      return step === 3 ? t.tutorial.step3Celebration : t.tutorial.stepCompleteBanner;
    }
    if (feedback === 'wrong_piece') {
      return t.tutorial.wrongPieceFeedback;
    }
    if (feedback === 'wrong_cell') {
      return t.tutorial.wrongCellFeedback;
    }
    if (feedback === 'wrong_wall') {
      return t.tutorial.wrongWallFeedback;
    }
    if (feedback === 'need_wall_break') {
      return t.tutorial.needWallBreakFeedback;
    }
    return stepPrompt;
  })();

  const feedbackTone =
    feedback === 'step_complete'
      ? 'success'
      : feedback !== null
        ? 'warning'
        : 'guide';

  return (
    <main
      className="tutorial-screen"
      data-testid="tutorial-screen"
      data-step={completed ? 'complete' : String(step)}
      role="main"
    >
      <header className="tutorial-topbar">
        <div className="tutorial-topbar-left">
          <span className="tutorial-brand-pill">{t.tutorial.title}</span>
          <span className="tutorial-progress-pill" data-testid="tutorial-progress">
            {completed
              ? t.tutorial.progress(TUTORIAL_TOTAL_STEPS, TUTORIAL_TOTAL_STEPS)
              : t.tutorial.progress(step, TUTORIAL_TOTAL_STEPS)}
          </span>
        </div>
        <div className="tutorial-topbar-right">
          <LanguageToggle className="btn-lang-toggle--compact" />
          {!completed && (
            <button
              type="button"
              className="btn-tutorial-skip"
              data-testid="tutorial-skip-btn"
              aria-label={t.tutorial.skipAria}
              onClick={() => {
                clearAdvanceTimer();
                onSkip();
              }}
            >
              {t.tutorial.skipButton}
            </button>
          )}
        </div>
      </header>

      {completed ? (
        <section
          className="tutorial-complete-wrap"
          aria-label={t.tutorial.completeTitle}
        >
          <div
            className="tutorial-complete-card"
            data-testid="tutorial-complete-card"
          >
            <div className="tutorial-complete-badge" aria-hidden="true">
              4 / 4
            </div>
            <h1 className="tutorial-complete-title">{t.tutorial.completeTitle}</h1>
            <p className="tutorial-complete-desc">{t.tutorial.completeDesc}</p>
            <div className="tutorial-complete-actions">
              <button
                type="button"
                className="btn-tutorial-primary"
                data-testid="tutorial-start-ai-btn"
                onClick={onStartQuickAi}
              >
                {t.tutorial.startFirstAiMatch}
              </button>
              <div className="tutorial-complete-secondary">
                <button
                  type="button"
                  className="btn-tutorial-secondary"
                  data-testid="tutorial-home-btn"
                  onClick={onGoHome}
                >
                  {t.tutorial.backHome}
                </button>
                <button
                  type="button"
                  className="btn-tutorial-secondary"
                  data-testid="tutorial-replay-btn"
                  onClick={handleReplay}
                >
                  {t.tutorial.replayButton}
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="tutorial-body">
          <div className="tutorial-board-col">
            <Board
              state={state}
              validMoves={validMoves}
              interactiveWalls={interactiveWalls}
              pendingBreakTarget={null}
              isInteractive={!isTransitioning}
              isPaused={false}
              guideHighlight={guideHighlight}
              onCellClick={handleCellClick}
              onWallClick={handleWallClick}
            />
          </div>

          <aside className="tutorial-side-col">
            <div className="tutorial-step-dots" aria-hidden="true">
              {([1, 2, 3, 4] as const).map((idx) => (
                <span
                  key={idx}
                  className="tutorial-step-dot"
                  data-state={
                    idx < step ? 'done' : idx === step ? 'active' : 'upcoming'
                  }
                />
              ))}
            </div>

            <section className="tutorial-guide-card">
              <div className="tutorial-guide-head">
                <h1 className="tutorial-step-title">{stepTitle}</h1>
                <div className="tutorial-score-chip">
                  <span className="tutorial-score-label">{t.tutorial.scoreLabel}</span>
                  <strong
                    className="tutorial-score-value"
                    data-testid="tutorial-score-value"
                    data-value={myScore}
                  >
                    {t.hud.cellsCount(myScore)}
                  </strong>
                </div>
              </div>

              <div
                className="tutorial-feedback"
                data-testid="tutorial-feedback"
                data-tone={feedbackTone}
                role="status"
                aria-live="polite"
              >
                {feedbackMessage}
              </div>

              {step === 4 && (
                <div className="tutorial-step-controls">
                  <button
                    type="button"
                    className={
                      wallBreakEnabled
                        ? 'btn-action btn-action--break tutorial-break-btn tutorial-break-btn--pulse'
                        : 'btn-action btn-action--break tutorial-break-btn'
                    }
                    data-testid="wall-break-toggle"
                    aria-pressed={state.turnSubState.wallBreakActive}
                    disabled={!wallBreakEnabled}
                    onClick={handleToggleWallBreak}
                  >
                    {t.hud.wallBreakButton}
                  </button>
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
