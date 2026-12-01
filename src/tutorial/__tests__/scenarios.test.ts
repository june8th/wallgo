import { describe, expect, it } from 'vitest';
import {
  canToggleWallBreak,
  getInteractiveWalls,
  getWallGo1BreakableWalls,
  getWallGo1Moves,
  wallKey,
} from '../../engine';
import {
  TUTORIAL_STEP_TARGETS,
  applyTutorialCellClick,
  applyTutorialToggleWallBreak,
  applyTutorialWallClick,
  createTutorialStepState,
  getTutorialGuideTarget,
  getTutorialStep4SubStage,
} from '../scenarios';

describe('4-step Wall Go I tutorial scenarios (src/tutorial/scenarios.ts)', () => {
  it('Step 1: selects p0_0 at (3,2), rejects wrong clicks, and moves to (3,4) via real engine', () => {
    const s0 = createTutorialStepState(1);
    expect(s0.phase).toBe('select_piece');
    expect(getTutorialGuideTarget(1, s0)).toEqual({ pieceId: 'p0_0' });

    // Wrong piece click is rejected cleanly
    const wrongPiece = applyTutorialCellClick(1, s0, { row: 5, col: 5 });
    expect(wrongPiece.nextState).toBe(s0);
    expect(wrongPiece.completed).toBe(false);
    expect(wrongPiece.feedback).toBe('wrong_piece');

    // Select p0_0 at (3,2)
    const selected = applyTutorialCellClick(1, s0, { row: 3, col: 2 });
    expect(selected.completed).toBe(false);
    expect(selected.feedback).toBeNull();
    expect(selected.nextState.phase).toBe('move_piece');
    expect(selected.nextState.turnSubState.selectedPieceId).toBe('p0_0');
    expect(getTutorialGuideTarget(1, selected.nextState)).toEqual({
      cell: { row: 3, col: 4 },
    });

    // Wrong move destination is rejected cleanly
    const wrongCell = applyTutorialCellClick(1, selected.nextState, { row: 3, col: 3 });
    expect(wrongCell.nextState).toBe(selected.nextState);
    expect(wrongCell.completed).toBe(false);
    expect(wrongCell.feedback).toBe('wrong_cell');

    // Target destination (3,4) succeeds
    const moved = applyTutorialCellClick(1, selected.nextState, { row: 3, col: 4 });
    expect(moved.completed).toBe(true);
    expect(moved.feedback).toBe('step_complete');
    expect(moved.nextState.phase).toBe('place_wall');
    const p0 = moved.nextState.pieces.find((p) => p.id === 'p0_0');
    expect(p0).toMatchObject({ row: 3, col: 4 });
  });

  it('Step 2: rejects wrong wall/cell clicks and places target wall v:3:4 via real engine', () => {
    const s0 = createTutorialStepState(2);
    expect(s0.phase).toBe('place_wall');
    const targetWall = TUTORIAL_STEP_TARGETS[2].targetWall!;
    expect(getTutorialGuideTarget(2, s0)).toEqual({ wall: targetWall });

    const interactiveKeys = getInteractiveWalls(s0).map((slot) => wallKey(slot));
    expect(interactiveKeys).toContain(wallKey(targetWall));

    // Wrong cell click
    const wrongCell = applyTutorialCellClick(2, s0, { row: 3, col: 4 });
    expect(wrongCell.nextState).toBe(s0);
    expect(wrongCell.completed).toBe(false);
    expect(wrongCell.feedback).toBe('wrong_wall');

    // Wrong adjacent wall
    const wrongWall = applyTutorialWallClick(2, s0, { orientation: 'h', row: 3, col: 4 });
    expect(wrongWall.nextState).toBe(s0);
    expect(wrongWall.completed).toBe(false);
    expect(wrongWall.feedback).toBe('wrong_wall');

    // Target wall v:3:4
    const placed = applyTutorialWallClick(2, s0, targetWall);
    expect(placed.completed).toBe(true);
    expect(placed.feedback).toBe('step_complete');
    expect(placed.nextState.walls['v:3:4']).toBeDefined();
    expect(placed.nextState.lastPlacedWall).toEqual(targetWall);
  });

  it('Step 3: closes top-left 2x2 pocket with v:1:1, jumping P0 score 0 -> 4 while P1 stays 0 and game stays active', () => {
    const s0 = createTutorialStepState(3);
    expect(s0.phase).toBe('place_wall');
    expect(s0.territory.scores[0].totalTerritory).toBe(0);
    expect(s0.territory.scores[1].totalTerritory).toBe(0);
    expect(s0.territory.isGameOver).toBe(false);

    const targetWall = TUTORIAL_STEP_TARGETS[3].targetWall!;
    expect(targetWall).toEqual({ orientation: 'v', row: 1, col: 1 });

    // Wrong wall click does not advance
    const wrongWall = applyTutorialWallClick(3, s0, { orientation: 'h', row: 0, col: 1 });
    expect(wrongWall.nextState).toBe(s0);
    expect(wrongWall.completed).toBe(false);
    expect(wrongWall.feedback).toBe('wrong_wall');

    // Place closing wall v:1:1
    const closed = applyTutorialWallClick(3, s0, targetWall);
    expect(closed.completed).toBe(true);
    expect(closed.feedback).toBe('step_complete');
    expect(closed.nextState.territory.scores[0].totalTerritory).toBe(4);
    expect(closed.nextState.territory.scores[0].securedRegions).toEqual([4]);
    expect(closed.nextState.territory.scores[1].totalTerritory).toBe(0);
    expect(closed.nextState.territory.isGameOver).toBe(false);
    expect(closed.nextState.phase).not.toBe('game_over');

    const securedPocket = closed.nextState.territory.components.find(
      (c) => c.kind === 'secured' && c.ownerId === 0,
    );
    expect(securedPocket?.size).toBe(4);
  });

  it('Step 4: runs 3P wall-break (toggleWallBreak -> breakWallAt v:0:0 -> movePiece (0,2) -> placeWall h:0:2)', () => {
    const s0 = createTutorialStepState(4);
    expect(s0.format).toBe('3p');
    expect(s0.players).toHaveLength(3);
    expect(s0.players[0].wallBreaksRemaining).toBe(1);
    expect(s0.phase).toBe('move_piece');
    expect(getWallGo1Moves(s0, 'p0_0')).toHaveLength(0);
    expect(getWallGo1BreakableWalls(s0, 'p0_0').length).toBeGreaterThanOrEqual(2);
    expect(canToggleWallBreak(s0)).toBe(true);
    expect(getTutorialStep4SubStage(s0)).toBe('toggle_break');

    // Clicking board before toggling wall break prompts need_wall_break
    const beforeToggle = applyTutorialWallClick(4, s0, { orientation: 'v', row: 0, col: 0 });
    expect(beforeToggle.nextState).toBe(s0);
    expect(beforeToggle.feedback).toBe('need_wall_break');

    // 1. Toggle wall break
    const t1 = applyTutorialToggleWallBreak(4, s0);
    expect(t1.completed).toBe(false);
    expect(t1.feedback).toBeNull();
    expect(t1.nextState.turnSubState.wallBreakActive).toBe(true);
    expect(getTutorialStep4SubStage(t1.nextState)).toBe('break_wall');

    // Wrong break wall rejected
    const wrongBreak = applyTutorialWallClick(4, t1.nextState, { orientation: 'h', row: 0, col: 0 });
    expect(wrongBreak.nextState).toBe(t1.nextState);
    expect(wrongBreak.feedback).toBe('wrong_wall');

    // 2. Break v:0:0
    const t2 = applyTutorialWallClick(4, t1.nextState, { orientation: 'v', row: 0, col: 0 });
    expect(t2.completed).toBe(false);
    expect(t2.feedback).toBeNull();
    expect(t2.nextState.players[0].wallBreaksRemaining).toBe(0);
    expect(t2.nextState.walls['v:0:0']).toBeUndefined();
    expect(t2.nextState.turnSubState.brokenWallBeforeMove).toBeTruthy();
    expect(getTutorialStep4SubStage(t2.nextState)).toBe('move_after_break');

    // Wrong destination cell rejected
    const wrongMove = applyTutorialCellClick(4, t2.nextState, { row: 0, col: 1 });
    expect(wrongMove.nextState).toBe(t2.nextState);
    expect(wrongMove.feedback).toBe('wrong_cell');

    // 3. Move to (0,2)
    const t3 = applyTutorialCellClick(4, t2.nextState, { row: 0, col: 2 });
    expect(t3.completed).toBe(false);
    expect(t3.feedback).toBeNull();
    expect(t3.nextState.phase).toBe('place_wall');
    expect(getTutorialStep4SubStage(t3.nextState)).toBe('place_wall');

    // 4. Place wall h:0:2
    const t4 = applyTutorialWallClick(4, t3.nextState, { orientation: 'h', row: 0, col: 2 });
    expect(t4.completed).toBe(true);
    expect(t4.feedback).toBe('step_complete');
    expect(t4.nextState.walls['h:0:2']).toBeDefined();
    expect(t4.nextState.lastActionEvent?.kind).toBe('turn');
    if (t4.nextState.lastActionEvent?.kind === 'turn') {
      expect(t4.nextState.lastActionEvent.usedWallBreak).toBe(true);
    }
    expect(t4.nextState.phase).not.toBe('game_over');
  });
});
