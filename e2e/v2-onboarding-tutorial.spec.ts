import { expect, test } from '@playwright/test';
import {
  IPAD_VIEWPORTS,
  assertGameRegionsNoOverlap,
  assertInteractiveWallHitTargets,
  assertNoDuplicateVisibleTestIds,
  assertZeroOverflow,
  type ViewportSize,
} from './helpers/layout.ts';
import {
  cellLocator,
  closeRulesModal,
  openCustomSetup,
  openLobby,
  openRulesModal,
  playerCardLocator,
  returnToLobby,
  switchRulesTab,
  waitForHumanTurnOrGameOver,
} from './helpers/game.ts';
import {
  V2_STORAGE_KEYS,
  V2_VIEWPORTS,
  assertCardHasMiniBoardPreview,
  assertElementsWithinHorizontalViewport,
  assertNoUninterpolatedTemplates,
  assertV2InteractiveWallHitTargets,
  assertV2ScreenLayout,
  assertZeroStrayHangul,
  attachApiRequestTracker,
  createGuardedContext,
  createOnlineRoom,
  ensureLocale,
  makeUniqueNickname,
  mockRedisUnconfigured,
  openOnlineTab,
  setWaitingRoomSeatRole,
  startOnlineGame,
  toggleLanguage,
} from './helpers/v2.ts';

test.describe(
  'Wall Go Plan B — Adaptive Home Hub, 60s Tutorial, Guides & Responsive Polish',
  { tag: ['@v2', '@tier1'] },
  () => {
    test('V2-ONB-01: Fresh Home Hub renders 3 adaptive cards + MiniBoardPreview with 0 /api/* calls and Mobile 390x844 Above-the-Fold CTAs in KO & EN', async ({
      browser,
    }, testInfo) => {
      for (const localeTag of ['ko-KR', 'en-US'] as const) {
        const ctx = await createGuardedContext(browser, {
          testInfo,
          locale: localeTag,
          viewport: V2_VIEWPORTS.mobileIphone14,
          hasTouch: true,
          isMobile: true,
        });
        const apiTracker = attachApiRequestTracker(ctx.page);

        try {
          await openLobby(ctx.page);

          await expect(ctx.page.getByTestId('nav-local-tab')).toBeVisible();
          await expect(ctx.page.getByTestId('nav-online-tab')).toBeVisible();
          await expect(ctx.page.getByTestId('nav-history-tab')).toBeVisible();
          await expect(ctx.page.getByTestId('rules-button')).toBeVisible();
          await expect(ctx.page.getByTestId('language-toggle')).toBeVisible();

          const previewCard = ctx.page.getByTestId('home-preview-card');
          await expect(previewCard).toBeVisible();
          await assertCardHasMiniBoardPreview(previewCard);

          const tutorialBtn = ctx.page.getByTestId('home-tutorial-btn');
          const quickAiBtn = ctx.page.getByTestId('home-quick-ai-btn');
          const customBtn = ctx.page.getByTestId('home-custom-setup-btn');

          await expect(tutorialBtn).toBeVisible();
          await expect(quickAiBtn).toBeVisible();
          await expect(customBtn).toBeVisible();

          // First visit emphasizes 1-Min Tutorial
          await expect(tutorialBtn).toHaveAttribute('data-primary', 'true');
          await expect(quickAiBtn).toHaveAttribute('data-primary', 'false');

          // Mobile 390x844 Above-the-Fold check (no scrolling)
          const scrollY = await ctx.page.evaluate(() => window.scrollY);
          expect(scrollY).toBe(0);

          for (const btn of [tutorialBtn, quickAiBtn]) {
            const box = await btn.boundingBox();
            expect(box, 'Primary Home Hub CTA must have a bounding box').not.toBeNull();
            if (box) {
              expect(
                box.y + box.height,
                `CTA must sit Above the Fold on 390x844 (${localeTag})`,
              ).toBeLessThanOrEqual(844 + 0.5);
            }
          }

          await assertElementsWithinHorizontalViewport(ctx.page, [
            'home-tutorial-btn',
            'home-quick-ai-btn',
            'home-custom-setup-btn',
            'language-toggle',
          ]);
          await assertNoDuplicateVisibleTestIds(ctx.page);
          await assertNoUninterpolatedTemplates(ctx.page);
          if (localeTag === 'en-US') {
            await assertZeroStrayHangul(ctx.page);
          }

          apiTracker.assertZeroApiRequests(`Fresh Home Hub (${localeTag})`);
          ctx.assertClean();
        } finally {
          apiTracker.detach();
          await ctx.close();
        }
      }
    });

    test('V2-ONB-02: Quick AI Start launches WallGo I 2P vs Easy AI immediately and switches adaptive Home Hub emphasis on return & reload', async ({
      browser,
    }, testInfo) => {
      const ctx = await createGuardedContext(browser, { testInfo, locale: 'ko-KR' });

      try {
        await openLobby(ctx.page);
        await expect(ctx.page.getByTestId('home-tutorial-btn')).toHaveAttribute(
          'data-primary',
          'true',
        );
        await expect(ctx.page.getByTestId('home-quick-ai-btn')).toHaveAttribute(
          'data-primary',
          'false',
        );

        await ctx.page.getByTestId('home-quick-ai-btn').click();
        const game = ctx.page.getByTestId('game-screen');
        await expect(game).toBeVisible();
        await expect(game).toHaveAttribute('data-variant', 'wallgo1');
        await expect(game).toHaveAttribute('data-format', '2p');
        await expect(game).toHaveAttribute('data-mode', 'local');
        await expect(ctx.page.getByTestId('turn-timer')).toHaveCount(0);

        await expect(playerCardLocator(ctx.page, 0)).toHaveAttribute('data-is-ai', 'false');
        await expect(playerCardLocator(ctx.page, 1)).toHaveAttribute('data-is-ai', 'true');
        await expect(playerCardLocator(ctx.page, 1)).toContainText('AI 쉬움');

        const storedRaw = await ctx.page.evaluate(
          (key) => window.localStorage.getItem(key),
          V2_STORAGE_KEYS.onboarding,
        );
        expect(storedRaw).not.toBeNull();
        const stored = JSON.parse(storedRaw ?? '{}') as {
          tutorialCompleted?: boolean;
          hasPlayedMatch?: boolean;
        };
        expect(stored.hasPlayedMatch).toBe(true);

        // Returning to Lobby lands on Home Hub with Quick AI now primary
        await returnToLobby(ctx.page);
        await expect(ctx.page.getByTestId('home-quick-ai-btn')).toHaveAttribute(
          'data-primary',
          'true',
        );
        await expect(ctx.page.getByTestId('home-tutorial-btn')).toHaveAttribute(
          'data-primary',
          'false',
        );

        // Reload persists adaptive emphasis
        await ctx.page.reload({ waitUntil: 'load' });
        await expect(ctx.page.getByTestId('lobby-screen')).toBeVisible();
        await expect(ctx.page.getByTestId('home-quick-ai-btn')).toHaveAttribute(
          'data-primary',
          'true',
        );
        await expect(ctx.page.getByTestId('home-tutorial-btn')).toHaveAttribute(
          'data-primary',
          'false',
        );

        ctx.assertClean();
      } finally {
        await ctx.close();
      }
    });

    test('V2-ONB-03: Custom Setup view preserves controls, shows Wall Go II square-vs-round hint in KO & EN, and returns cleanly to Home Hub', async ({
      browser,
    }, testInfo) => {
      const ctx = await createGuardedContext(browser, { testInfo, locale: 'ko-KR' });

      try {
        await openLobby(ctx.page);
        await openCustomSetup(ctx.page);

        await expect(ctx.page.getByTestId('custom-back-home-btn')).toBeVisible();
        await expect(ctx.page.getByTestId('variant-wallgo1')).toBeVisible();
        await expect(ctx.page.getByTestId('variant-wallgo2')).toBeVisible();
        await expect(ctx.page.getByTestId('format-3p')).toBeVisible();
        await expect(ctx.page.getByTestId('format-2p')).toBeVisible();
        await expect(ctx.page.getByTestId('seat-row-0')).toBeVisible();
        await expect(ctx.page.getByTestId('start-game-button')).toBeVisible();
        await expect(ctx.page.getByTestId('wg2-diff-hint')).toHaveCount(0);

        // Selecting Wall Go II reveals concise square-vs-round hint
        await ctx.page.getByTestId('variant-wallgo2').click();
        const hintBox = ctx.page.getByTestId('wg2-diff-hint');
        await expect(hintBox).toBeVisible();
        await expect(hintBox).toContainText(/사각/);
        await expect(hintBox).toContainText(/원형/);

        // Switch to EN -> hint translates cleanly with zero Hangul
        await toggleLanguage(ctx.page, 'en');
        await expect(hintBox).toBeVisible();
        await expect(hintBox).toContainText(/Square/i);
        await expect(hintBox).toContainText(/Round/i);
        await assertZeroStrayHangul(ctx.page);
        await assertNoUninterpolatedTemplates(ctx.page);

        // Switch back to Wall Go I -> hint hides
        await ctx.page.getByTestId('variant-wallgo1').click();
        await expect(ctx.page.getByTestId('wg2-diff-hint')).toHaveCount(0);

        // Back to Home Hub
        await ctx.page.getByTestId('custom-back-home-btn').click();
        await expect(ctx.page.getByTestId('home-tutorial-btn')).toBeVisible();
        await expect(ctx.page.getByTestId('start-game-button')).toHaveCount(0);

        ctx.assertClean();
      } finally {
        await ctx.close();
      }
    });

    test('V2-ONB-04: 60s 4-Step Interactive Tutorial supports skip, wrong-click feedback, mid-flow KO/EN toggle, 0->4 territory jump, 3P wall break, replay, and first AI match', async ({
      browser,
    }, testInfo) => {
      test.setTimeout(60_000);
      const ctx = await createGuardedContext(browser, { testInfo, locale: 'ko-KR' });
      const apiTracker = attachApiRequestTracker(ctx.page);

      try {
        await openLobby(ctx.page);

        // 1. Enter tutorial and verify skip returns to Home Hub without marking completed
        await ctx.page.getByTestId('home-tutorial-btn').click();
        const tut = ctx.page.getByTestId('tutorial-screen');
        await expect(tut).toBeVisible();
        await expect(tut).toHaveAttribute('data-step', '1');
        await expect(ctx.page.getByTestId('tutorial-progress')).toHaveText('1 / 4');
        await expect(ctx.page.getByTestId('board-grid')).toBeVisible();

        await ctx.page.getByTestId('tutorial-skip-btn').click();
        await expect(ctx.page.getByTestId('lobby-screen')).toBeVisible();
        await expect(ctx.page.getByTestId('home-tutorial-btn')).toHaveAttribute(
          'data-primary',
          'true',
        );

        // 2. Re-enter and complete all 4 steps
        await ctx.page.getByTestId('home-tutorial-btn').click();
        await expect(tut).toHaveAttribute('data-step', '1');

        // Wrong click on Step 1 shows warning feedback without advancing
        await cellLocator(ctx.page, 5, 5).click();
        await expect(ctx.page.getByTestId('tutorial-feedback')).toHaveAttribute(
          'data-tone',
          'warning',
        );
        await expect(tut).toHaveAttribute('data-step', '1');

        // Step 1: Select p0_0 at (3,2) -> move to (3,4)
        await cellLocator(ctx.page, 3, 2).click();
        await expect(cellLocator(ctx.page, 3, 4)).toHaveAttribute('data-guide-highlight', 'true');
        await cellLocator(ctx.page, 3, 4).click();
        await expect(tut).toHaveAttribute('data-step', '2');
        await expect(ctx.page.getByTestId('tutorial-progress')).toHaveText('2 / 4');

        // Toggle KO -> EN mid-tutorial preserves step 2 with zero stray Hangul
        await toggleLanguage(ctx.page, 'en');
        await expect(tut).toHaveAttribute('data-step', '2');
        await assertZeroStrayHangul(ctx.page);
        await assertNoUninterpolatedTemplates(ctx.page);

        // Step 2: Place highlighted wall v:3:4
        const step2Wall = ctx.page.getByTestId('wall-v-3-4');
        await expect(step2Wall).toHaveAttribute('data-guide-highlight', 'true');
        await step2Wall.click();
        await expect(tut).toHaveAttribute('data-step', '3');
        await expect(ctx.page.getByTestId('tutorial-progress')).toHaveText('3 / 4');

        // Step 3: Verify initial score 0 -> place closing wall v:1:1 -> 4-cell territory + score 4!
        const scoreEl = ctx.page.getByTestId('tutorial-score-value');
        await expect(scoreEl).toHaveAttribute('data-value', '0');
        const step3Wall = ctx.page.getByTestId('wall-v-1-1');
        await expect(step3Wall).toHaveAttribute('data-guide-highlight', 'true');
        await step3Wall.click();

        await expect(scoreEl).toHaveAttribute('data-value', '4');
        await expect(ctx.page.locator('[data-territory-badge="true"][data-count="4"]')).toHaveCount(
          1,
        );

        // Auto-advances to Step 4
        await expect(tut).toHaveAttribute('data-step', '4');
        await expect(ctx.page.getByTestId('tutorial-progress')).toHaveText('4 / 4');

        // Step 4: 3P wall break -> toggle -> break v:0:0 -> move (0,2) -> place h:0:2
        const breakBtn = ctx.page.getByTestId('wall-break-toggle');
        await expect(breakBtn).toBeEnabled();
        await breakBtn.click();
        await expect(ctx.page.getByTestId('wall-v-0-0')).toBeVisible();
        await ctx.page.getByTestId('wall-v-0-0').click();
        await expect(cellLocator(ctx.page, 0, 2)).toHaveAttribute('data-guide-highlight', 'true');
        await cellLocator(ctx.page, 0, 2).click();
        await expect(ctx.page.getByTestId('wall-h-0-2')).toHaveAttribute(
          'data-guide-highlight',
          'true',
        );
        await ctx.page.getByTestId('wall-h-0-2').click();

        // Completion Card (topbar skip button is hidden when completed)
        await expect(tut).toHaveAttribute('data-step', 'complete');
        await expect(ctx.page.getByTestId('tutorial-complete-card')).toBeVisible();
        await expect(ctx.page.getByTestId('tutorial-skip-btn')).toHaveCount(0);
        await expect(ctx.page.getByTestId('tutorial-start-ai-btn')).toBeVisible();
        await expect(ctx.page.getByTestId('tutorial-home-btn')).toBeVisible();
        await expect(ctx.page.getByTestId('tutorial-replay-btn')).toBeVisible();

        // Persistence verified
        const storedRaw = await ctx.page.evaluate(
          (key) => window.localStorage.getItem(key),
          V2_STORAGE_KEYS.onboarding,
        );
        const stored = JSON.parse(storedRaw ?? '{}') as { tutorialCompleted?: boolean };
        expect(stored.tutorialCompleted).toBe(true);

        // Verify replay button resets to Step 1 and re-completes cleanly
        await ctx.page.getByTestId('tutorial-replay-btn').click();
        await expect(tut).toHaveAttribute('data-step', '1');
        await expect(ctx.page.getByTestId('tutorial-progress')).toHaveText('1 / 4');
        await expect(ctx.page.getByTestId('tutorial-complete-card')).toHaveCount(0);
        await expect(ctx.page.getByTestId('tutorial-skip-btn')).toBeVisible();

        // Replay Steps 1 -> 4 back to completion card
        await cellLocator(ctx.page, 3, 2).click();
        await cellLocator(ctx.page, 3, 4).click();
        await expect(tut).toHaveAttribute('data-step', '2');
        await ctx.page.getByTestId('wall-v-3-4').click();
        await expect(tut).toHaveAttribute('data-step', '3');
        await ctx.page.getByTestId('wall-v-1-1').click();
        await expect(tut).toHaveAttribute('data-step', '4');
        await ctx.page.getByTestId('wall-break-toggle').click();
        await ctx.page.getByTestId('wall-v-0-0').click();
        await cellLocator(ctx.page, 0, 2).click();
        await ctx.page.getByTestId('wall-h-0-2').click();
        await expect(tut).toHaveAttribute('data-step', 'complete');
        await expect(ctx.page.getByTestId('tutorial-complete-card')).toBeVisible();

        // Start first AI match from completion card
        await ctx.page.getByTestId('tutorial-start-ai-btn').click();
        const game = ctx.page.getByTestId('game-screen');
        await expect(game).toBeVisible();
        await expect(game).toHaveAttribute('data-variant', 'wallgo1');
        await expect(game).toHaveAttribute('data-format', '2p');
        await expect(playerCardLocator(ctx.page, 1)).toHaveAttribute('data-is-ai', 'true');

        // Returning to Lobby confirms adaptive Home Hub emphasis shifted to Quick AI
        await returnToLobby(ctx.page);
        await expect(ctx.page.getByTestId('home-quick-ai-btn')).toHaveAttribute(
          'data-primary',
          'true',
        );

        apiTracker.assertZeroApiRequests('Full 4-step Tutorial & Quick AI launch');
        ctx.assertClean();
      } finally {
        apiTracker.detach();
        await ctx.close();
      }
    });

    test('V2-ONB-05: In-game 3-step turn-stepper, selectable piece pulse, local-only AI hint across all 4 phases (incl. WG2 3P pieceKind sync), and zero hint-button in online mode', async ({
      browser,
    }, testInfo) => {
      test.setTimeout(60_000);
      const ctx = await createGuardedContext(browser, { testInfo, locale: 'ko-KR' });

      try {
        // 1. Local 2P Human vs Easy AI
        await openLobby(ctx.page);
        await ctx.page.getByTestId('home-quick-ai-btn').click();
        const game = ctx.page.getByTestId('game-screen');
        await expect(game).toBeVisible();
        await expect(game).toHaveAttribute('data-phase', 'placement');

        // During placement: turn-stepper absent, hint-button enabled
        await expect(ctx.page.getByTestId('turn-stepper')).toHaveCount(0);
        const hintBtn = ctx.page.getByTestId('hint-button');
        await expect(hintBtn).toBeVisible();
        await expect(hintBtn).toBeEnabled();

        // Use hint to place both human opening pieces
        while ((await game.getAttribute('data-phase')) === 'placement') {
          await waitForHumanTurnOrGameOver(ctx.page, {
            expectedPlayer: 0,
            expectedPhase: 'placement',
            timeout: 15_000,
          });
          if ((await game.getAttribute('data-phase')) !== 'placement') break;
          await hintBtn.click();
          const highlightedCell = ctx.page.locator('.board-cell[data-guide-highlight="true"]');
          await expect(highlightedCell).toHaveCount(1);
          await highlightedCell.click();
        }

        // Now in select_piece: turn-stepper active on 'select', own pieces have data-selectable="true"
        await waitForHumanTurnOrGameOver(ctx.page, {
          expectedPlayer: 0,
          expectedPhase: 'select_piece',
          timeout: 15_000,
        });
        const stepper = ctx.page.getByTestId('turn-stepper');
        await expect(stepper).toBeVisible();
        await expect(stepper).toHaveAttribute('data-active-step', 'select');

        const selectablePieces = ctx.page.locator('.piece-token[data-selectable="true"]');
        expect(await selectablePieces.count()).toBeGreaterThanOrEqual(1);

        // Hint during select_piece highlights a recommended piece
        await hintBtn.click();
        const highlightedPiece = ctx.page.locator('.piece-token[data-guide-highlight="true"]');
        await expect(highlightedPiece).toHaveCount(1);
        await highlightedPiece.click();

        // Now in move_piece: turn-stepper active on 'move', hint highlights a valid move cell
        await expect(game).toHaveAttribute('data-phase', 'move_piece');
        await expect(stepper).toHaveAttribute('data-active-step', 'move');
        await hintBtn.click();
        const highlightedMove = ctx.page.locator('.board-cell[data-guide-highlight="true"]');
        await expect(highlightedMove).toHaveCount(1);
        await highlightedMove.click();

        // Now in place_wall: turn-stepper active on 'wall', hint highlights a legal wall
        await expect(game).toHaveAttribute('data-phase', 'place_wall');
        await expect(stepper).toHaveAttribute('data-active-step', 'wall');
        await hintBtn.click();
        const highlightedWall = ctx.page.locator('.wall-hit-target[data-guide-highlight="true"]');
        await expect(highlightedWall).toHaveCount(1);
        await highlightedWall.click();

        // After wall placement, guide highlight clears automatically
        await expect(ctx.page.locator('[data-guide-highlight="true"]')).toHaveCount(0);

        // 2. Wall Go II 3P placement hint syncs pieceKind ('round') and preserves highlight
        await returnToLobby(ctx.page);
        await openCustomSetup(ctx.page);
        await ctx.page.getByTestId('variant-wallgo2').click();
        await ctx.page.getByTestId('format-3p').click();
        await ctx.page.getByTestId('start-game-button').click();

        await expect(game).toHaveAttribute('data-variant', 'wallgo2');
        await expect(game).toHaveAttribute('data-format', '3p');
        await expect(game).toHaveAttribute('data-phase', 'placement');
        await expect(game).toHaveAttribute('data-current-player', '0');

        // P1 places default 'square' piece at D4 (3,3)
        await cellLocator(ctx.page, 3, 3).click();
        await expect(game).toHaveAttribute('data-current-player', '1');
        await expect(ctx.page.getByTestId('pick-piece-square')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(ctx.page.getByTestId('pick-piece-round')).toHaveAttribute(
          'aria-pressed',
          'false',
        );

        // P2 requests hint -> recommends 'round', syncs picker, preserves highlight, and click places 'round'
        await ctx.page.getByTestId('hint-button').click();
        await expect(ctx.page.getByTestId('pick-piece-round')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        const wg2Highlighted = ctx.page.locator('.board-cell[data-guide-highlight="true"]');
        await expect(wg2Highlighted).toHaveCount(1);
        const targetRow = Number(await wg2Highlighted.getAttribute('data-row'));
        const targetCol = Number(await wg2Highlighted.getAttribute('data-col'));
        await wg2Highlighted.click();
        await expect(cellLocator(ctx.page, targetRow, targetCol)).toHaveAttribute(
          'data-piece-kind',
          'round',
        );
        await expect(ctx.page.locator('[data-guide-highlight="true"]')).toHaveCount(0);

        // 3. Online match MUST NOT render hint-button
        await returnToLobby(ctx.page);
        const hostNick = makeUniqueNickname('OnbH', testInfo);
        await createOnlineRoom(ctx.page, {
          nickname: hostNick,
          variant: 'wallgo1',
          format: '2p',
          timerSeconds: 0,
          shuffleOrder: false,
        });
        await setWaitingRoomSeatRole(ctx.page, 1, 'ai-easy');
        await startOnlineGame(ctx.page);

        await expect(ctx.page.getByTestId('game-screen')).toHaveAttribute('data-mode', 'online');
        await expect(ctx.page.getByTestId('hint-button')).toHaveCount(0);

        ctx.assertClean();
      } finally {
        await ctx.close();
      }
    });

    test('V2-ONB-06: RulesModal renders 3-step MiniBoardPreview visual guides on WallGo I & Scoring tabs and translates cleanly to EN', async ({
      browser,
    }, testInfo) => {
      const ctx = await createGuardedContext(browser, { testInfo, locale: 'ko-KR' });

      try {
        await openLobby(ctx.page);
        await openRulesModal(ctx.page);

        const modal = ctx.page.getByTestId('rules-modal');
        // Wall Go I tab has 3 MiniBoardPreview SVG steps
        await expect(ctx.page.getByTestId('rules-tab-wallgo1')).toHaveAttribute(
          'aria-selected',
          'true',
        );
        expect(await modal.locator('.mini-board--rules svg').count()).toBe(3);

        // Scoring tab also displays the 3-step visual guide
        await switchRulesTab(ctx.page, 'scoring');
        expect(await modal.locator('.mini-board--rules svg').count()).toBe(3);

        // Wall Go II tab retains square & round inline diagrams
        await switchRulesTab(ctx.page, 'wallgo2');
        expect(await modal.locator('.rules-diagrams svg').count()).toBe(2);

        await closeRulesModal(ctx.page, 'button');

        // Switch to EN and verify zero stray Hangul across all 3 tabs
        await toggleLanguage(ctx.page, 'en');
        await openRulesModal(ctx.page);
        for (const tab of ['wallgo1', 'wallgo2', 'scoring'] as const) {
          await switchRulesTab(ctx.page, tab);
          await assertZeroStrayHangul(ctx.page, { root: modal });
          await assertNoUninterpolatedTemplates(ctx.page, modal);
        }
        await closeRulesModal(ctx.page, 'escape');

        ctx.assertClean();
      } finally {
        await ctx.close();
      }
    });

    test('V2-ONB-07: Mobile portrait places turn-banner ABOVE board, 4 iPad viewports maintain zero-scroll & >=48px walls, and Redis-unconfigured notice is consumer-friendly', async ({
      browser,
    }, testInfo) => {
      test.setTimeout(90_000);

      // 1. Mobile Portrait (390x844 & 412x915): score-board -> turn-banner -> board-frame
      const mobileCtx = await createGuardedContext(browser, {
        testInfo,
        locale: 'ko-KR',
        viewport: V2_VIEWPORTS.mobileIphone14,
        hasTouch: true,
        isMobile: true,
      });

      try {
        await openLobby(mobileCtx.page);
        await mobileCtx.page.getByTestId('home-quick-ai-btn').click();
        const game = mobileCtx.page.getByTestId('game-screen');
        await expect(game).toBeVisible();

        // Advance past placement into select_piece -> place_wall
        while ((await game.getAttribute('data-phase')) === 'placement') {
          await waitForHumanTurnOrGameOver(mobileCtx.page, {
            expectedPlayer: 0,
            expectedPhase: 'placement',
            timeout: 15_000,
          });
          if ((await game.getAttribute('data-phase')) !== 'placement') break;
          await mobileCtx.page.getByTestId('hint-button').click();
          await mobileCtx.page.locator('.board-cell[data-guide-highlight="true"]').click();
        }

        await waitForHumanTurnOrGameOver(mobileCtx.page, {
          expectedPlayer: 0,
          expectedPhase: 'select_piece',
          timeout: 15_000,
        });
        await mobileCtx.page.getByTestId('hint-button').click();
        await mobileCtx.page.locator('.piece-token[data-guide-highlight="true"]').click();
        await mobileCtx.page.getByTestId('hint-button').click();
        await mobileCtx.page.locator('.board-cell[data-guide-highlight="true"]').click();
        await expect(game).toHaveAttribute('data-phase', 'place_wall');

        for (const vp of [V2_VIEWPORTS.mobileIphone14, V2_VIEWPORTS.mobilePixel7] as const) {
          await mobileCtx.page.setViewportSize(vp);
          await assertV2ScreenLayout(mobileCtx.page, 'game', vp);
          await assertV2InteractiveWallHitTargets(mobileCtx.page);

          const scoresBox = await mobileCtx.page.getByTestId('score-board').boundingBox();
          const bannerBox = await mobileCtx.page.getByTestId('turn-banner').boundingBox();
          const boardBox = await mobileCtx.page.getByTestId('board-frame').boundingBox();

          expect(scoresBox && bannerBox && boardBox).toBeTruthy();
          if (scoresBox && bannerBox && boardBox) {
            expect(
              scoresBox.y + scoresBox.height,
              `score-board must sit above turn-banner on ${vp.width}x${vp.height}`,
            ).toBeLessThanOrEqual(bannerBox.y + 0.5);
            expect(
              bannerBox.y + bannerBox.height,
              `turn-banner must sit strictly ABOVE board-frame on ${vp.width}x${vp.height}`,
            ).toBeLessThanOrEqual(boardBox.y + 0.5);
          }
        }

        mobileCtx.assertClean();
      } finally {
        await mobileCtx.close();
      }

      // 2. Sweep all 4 primary iPad viewports across Home Hub, Custom Setup (with WG2 hint), Tutorial, and Game
      const ipadCtx = await createGuardedContext(browser, {
        testInfo,
        locale: 'ko-KR',
        viewport: IPAD_VIEWPORTS.airLandscape,
        hasTouch: true,
        isMobile: false,
      });

      const ipadViewports: readonly ViewportSize[] = [
        IPAD_VIEWPORTS.airLandscape,
        IPAD_VIEWPORTS.airPortrait,
        IPAD_VIEWPORTS.gen10Landscape,
        IPAD_VIEWPORTS.gen10Portrait,
      ];

      try {
        await openLobby(ipadCtx.page);

        // Home Hub
        for (const vp of ipadViewports) {
          await ipadCtx.page.setViewportSize(vp);
          await assertZeroOverflow(ipadCtx.page, vp);
          await assertNoDuplicateVisibleTestIds(ipadCtx.page);
        }

        // Custom Setup with Wall Go II diff hint visible
        await openCustomSetup(ipadCtx.page);
        await ipadCtx.page.getByTestId('variant-wallgo2').click();
        await expect(ipadCtx.page.getByTestId('wg2-diff-hint')).toBeVisible();
        for (const vp of ipadViewports) {
          await ipadCtx.page.setViewportSize(vp);
          await assertZeroOverflow(ipadCtx.page, vp);
          await assertNoDuplicateVisibleTestIds(ipadCtx.page);
        }
        await ipadCtx.page.getByTestId('custom-back-home-btn').click();

        // Tutorial Screen (Step 1)
        await ipadCtx.page.getByTestId('home-tutorial-btn').click();
        await expect(ipadCtx.page.getByTestId('tutorial-screen')).toBeVisible();
        for (const vp of ipadViewports) {
          await ipadCtx.page.setViewportSize(vp);
          await assertZeroOverflow(ipadCtx.page, vp);
          await assertNoDuplicateVisibleTestIds(ipadCtx.page);
        }
        await ipadCtx.page.getByTestId('tutorial-skip-btn').click();

        // Game Screen (place_wall with turn-stepper + hint-button + >=48px walls)
        await ipadCtx.page.getByTestId('home-quick-ai-btn').click();
        const game = ipadCtx.page.getByTestId('game-screen');
        while ((await game.getAttribute('data-phase')) === 'placement') {
          await waitForHumanTurnOrGameOver(ipadCtx.page, {
            expectedPlayer: 0,
            expectedPhase: 'placement',
            timeout: 15_000,
          });
          if ((await game.getAttribute('data-phase')) !== 'placement') break;
          await ipadCtx.page.getByTestId('hint-button').click();
          await ipadCtx.page.locator('.board-cell[data-guide-highlight="true"]').click();
        }
        await waitForHumanTurnOrGameOver(ipadCtx.page, {
          expectedPlayer: 0,
          expectedPhase: 'select_piece',
          timeout: 15_000,
        });
        await ipadCtx.page.getByTestId('hint-button').click();
        await ipadCtx.page.locator('.piece-token[data-guide-highlight="true"]').click();
        await ipadCtx.page.getByTestId('hint-button').click();
        await ipadCtx.page.locator('.board-cell[data-guide-highlight="true"]').click();
        await expect(game).toHaveAttribute('data-phase', 'place_wall');

        for (const vp of ipadViewports) {
          await ipadCtx.page.setViewportSize(vp);
          await assertZeroOverflow(ipadCtx.page, vp);
          await assertGameRegionsNoOverlap(ipadCtx.page);
          await assertInteractiveWallHitTargets(ipadCtx.page);
          await assertNoDuplicateVisibleTestIds(ipadCtx.page);
        }

        // 3. Consumer-friendly OnlinePanel Redis-unconfigured notice & Go to Local Play button
        await returnToLobby(ipadCtx.page);
        await mockRedisUnconfigured(ipadCtx.page);
        await ipadCtx.page.reload({ waitUntil: 'load' });
        await openOnlineTab(ipadCtx.page, { expectConfigured: false });

        const notice = ipadCtx.page.getByTestId('redis-unconfigured-notice');
        await expect(notice).toBeVisible();
        await expect(notice).toHaveAttribute('role', 'status');
        const koText = ((await notice.textContent()) ?? '').trim();
        expect(koText).not.toMatch(/UPSTASH_REDIS_REST_URL|vercel|upstash|redis/i);

        await ensureLocale(ipadCtx.page, 'en');
        const enText = ((await notice.textContent()) ?? '').trim();
        expect(enText).not.toMatch(/UPSTASH_REDIS_REST_URL|vercel|upstash|redis/i);
        await assertZeroStrayHangul(ipadCtx.page);

        await ipadCtx.page.getByTestId('online-go-local-button').click();
        await expect(ipadCtx.page.getByTestId('nav-local-tab')).toHaveAttribute(
          'aria-selected',
          'true',
        );
        await expect(ipadCtx.page.getByTestId('home-tutorial-btn')).toBeVisible();

        ipadCtx.assertClean();
      } finally {
        await ipadCtx.close();
      }
    });
  },
);
