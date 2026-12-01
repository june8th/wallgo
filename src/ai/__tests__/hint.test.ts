import { describe, expect, it } from 'vitest';
import {
  analyzeTerritory,
  breakWallAt,
  createFreshTurnSubState,
  createInitialGameState,
  getInteractiveWalls,
  getLegalWallPlacements,
  getPieceValidMoves,
  getSelectablePieceIds,
  getWallGo1BreakableWalls,
  isSameCellPos,
  isSameWallEdge,
  movePiece,
  placeInitialPiece,
  selectPiece,
  selectWallGo2BreakDestination,
  toggleWallBreak,
  wallKey,
} from '../../engine';
import type { GameState, LobbyConfig, Piece, WallEdge } from '../../engine';
import { createTutorialStepState } from '../../tutorial/scenarios';
import { computeLocalHint, prepareLocalHintState } from '../hint';

function make2pConfig(ruleVariant: 'wallgo1' | 'wallgo2' = 'wallgo1'): LobbyConfig {
  return {
    ruleVariant,
    format: '2p',
    shuffleOrder: false,
    timerSeconds: 0,
    players: [
      { name: 'P1', colorToken: 'p1', isAI: false, aiDifficulty: 'easy' },
      { name: 'P2', colorToken: 'p2', isAI: true, aiDifficulty: 'easy' },
    ],
  };
}

function make3pConfig(ruleVariant: 'wallgo1' | 'wallgo2'): LobbyConfig {
  return {
    ruleVariant,
    format: '3p',
    shuffleOrder: false,
    timerSeconds: 0,
    players: [
      { name: 'P1', colorToken: 'p1', isAI: false, aiDifficulty: 'normal' },
      { name: 'P2', colorToken: 'p2', isAI: false, aiDifficulty: 'normal' },
      { name: 'P3', colorToken: 'p3', isAI: false, aiDifficulty: 'normal' },
    ],
  };
}

function createBoxed3pState(ruleVariant: 'wallgo1' | 'wallgo2'): GameState {
  const base = createInitialGameState(make3pConfig(ruleVariant));
  const pieceKindA = ruleVariant === 'wallgo2' ? 'square' : 'standard';
  const pieceKindB = ruleVariant === 'wallgo2' ? 'round' : 'standard';
  const pieces: Piece[] = [
    // Both P0 pieces boxed in 1x1 corners; P1 and P2 remain open so game is not over
    { id: 'p0_0', ownerId: 0, row: 0, col: 0, kind: pieceKindA },
    { id: 'p0_1', ownerId: 0, row: 6, col: 6, kind: pieceKindB },
    { id: 'p1_0', ownerId: 1, row: 3, col: 3, kind: pieceKindA },
    { id: 'p1_1', ownerId: 1, row: 3, col: 5, kind: pieceKindB },
    { id: 'p2_0', ownerId: 2, row: 5, col: 1, kind: pieceKindA },
    { id: 'p2_1', ownerId: 2, row: 5, col: 3, kind: pieceKindB },
  ];
  const wallEdges: WallEdge[] = [
    { orientation: 'h', row: 0, col: 0 },
    { orientation: 'v', row: 0, col: 0 },
    { orientation: 'h', row: 5, col: 6 },
    { orientation: 'v', row: 6, col: 5 },
  ];
  const walls: GameState['walls'] = {};
  for (const edge of wallEdges) {
    walls[wallKey(edge)] = { ...edge, ownerId: 1 };
  }
  const players = base.players.map((p) => ({
    ...p,
    wallBreaksRemaining: 1,
  }));
  const draft: GameState = {
    ...base,
    players,
    pieces,
    walls,
    phase: 'select_piece',
    currentPlayerIndex: 0,
    placementStep: base.placementQueue.length,
    turnNumber: 1,
    turnSubState: createFreshTurnSubState(),
  };
  return {
    ...draft,
    territory: analyzeTerritory(draft),
  };
}

describe('phase-safe local AI hint (src/ai/hint.ts)', () => {
  it('computes a valid cell hint during placement phase without throwing', () => {
    const state = createInitialGameState(make2pConfig('wallgo1'));
    expect(state.phase).toBe('placement');

    const hint = computeLocalHint(state);
    expect(hint).not.toBeNull();
    expect(hint?.kind).toBe('placement');
    expect(hint?.cell).toBeTruthy();

    const next = placeInitialPiece(state, hint!.cell!);
    expect(next).not.toBe(state);
  });

  it('computes hints across select_piece, normal move_piece, and place_wall without throwing', () => {
    let state = createInitialGameState(make2pConfig('wallgo1'));
    while (state.phase === 'placement') {
      const h = computeLocalHint(state);
      expect(h?.cell).toBeTruthy();
      state = placeInitialPiece(state, h!.cell!);
    }

    // select_piece
    expect(state.phase).toBe('select_piece');
    const selectHint = computeLocalHint(state);
    expect(selectHint?.kind).toBe('select_piece');
    expect(selectHint?.pieceId).toBeTruthy();
    expect(getSelectablePieceIds(state)).toContain(selectHint!.pieceId!);

    // move_piece (normal)
    const afterSelect = selectPiece(state, selectHint!.pieceId!);
    expect(afterSelect.phase).toBe('move_piece');
    const moveHint = computeLocalHint(afterSelect);
    expect(moveHint?.kind).toBe('move_piece');
    expect(moveHint?.cell).toBeTruthy();
    const validMoves = getPieceValidMoves(afterSelect, selectHint!.pieceId!);
    expect(validMoves.some((m) => isSameCellPos(m, moveHint!.cell!))).toBe(true);

    // place_wall
    const afterMove = movePiece(afterSelect, moveHint!.cell!);
    expect(afterMove.phase).toBe('place_wall');
    const wallHint = computeLocalHint(afterMove);
    expect(wallHint?.kind).toBe('place_wall');
    expect(wallHint?.wall).toBeTruthy();
    const movedPiece = afterMove.pieces.find((p) => p.id === selectHint!.pieceId!)!;
    const legalWalls = getLegalWallPlacements(afterMove, {
      row: movedPiece.row,
      col: movedPiece.col,
    });
    expect(legalWalls.some((w) => isSameWallEdge(w, wallHint!.wall!))).toBe(true);
  });

  it('computes hints during move_piece wall-break substates (boxed, wallBreakActive, brokenWallBeforeMove)', () => {
    const boxed = createTutorialStepState(4);
    expect(boxed.phase).toBe('move_piece');

    // Boxed piece with 0 normal moves: should not throw and should return actionable hint
    const boxedHint = computeLocalHint(boxed);
    expect(boxedHint).not.toBeNull();

    // wallBreakActive === true (Wall Go I)
    const breakActive = toggleWallBreak(boxed);
    const breakHint = computeLocalHint(breakActive);
    expect(breakHint?.kind).toBe('break_wall');
    expect(breakHint?.wall).toBeTruthy();
    const breakables = getWallGo1BreakableWalls(breakActive, 'p0_0');
    expect(breakables.some((w) => isSameWallEdge(w, breakHint!.wall!))).toBe(true);

    // brokenWallBeforeMove !== null (locked post-break move)
    const afterBreak = breakWallAt(breakActive, breakHint!.wall!);
    expect(afterBreak.phase).toBe('move_piece');
    expect(afterBreak.turnSubState.brokenWallBeforeMove).not.toBeNull();
    const postBreakMoveHint = computeLocalHint(afterBreak);
    expect(postBreakMoveHint?.kind).toBe('move_piece');
    expect(postBreakMoveHint?.cell).toBeTruthy();
    const postBreakMoves = getPieceValidMoves(afterBreak, 'p0_0');
    expect(postBreakMoves.some((m) => isSameCellPos(m, postBreakMoveHint!.cell!))).toBe(true);
  });

  it('syncs selectedPlacementKind for Wall Go II 3P placement hints so clicking places the hinted pieceKind', () => {
    const start = createInitialGameState(make3pConfig('wallgo2'));
    const p2Turn = placeInitialPiece(start, { row: 3, col: 3 }, 'square');
    expect(p2Turn.phase).toBe('placement');
    expect(p2Turn.turnSubState.selectedPlacementKind).toBe('square');

    const hint = computeLocalHint(p2Turn);
    expect(hint).not.toBeNull();
    expect(hint?.kind).toBe('placement');
    expect(hint?.pieceKind).toBe('round');
    expect(hint?.cell).toBeTruthy();

    const prepared = prepareLocalHintState(p2Turn, hint!);
    expect(prepared.stateChanged).toBe(true);
    expect(prepared.wallBreakToggleStillNeeded).toBe(false);
    expect(prepared.nextState.turnSubState.selectedPlacementKind).toBe('round');

    const placed = placeInitialPiece(
      prepared.nextState,
      hint!.cell!,
      prepared.nextState.turnSubState.selectedPlacementKind,
    );
    expect(placed).not.toBe(prepared.nextState);
    const placedPiece = placed.pieces.find(
      (p) => p.row === hint!.cell!.row && p.col === hint!.cell!.col,
    );
    expect(placedPiece?.kind).toBe('round');
  });

  it('auto-activates wall break for boxed 3P Wall Go I break_wall hints so the highlighted wall is immediately clickable', () => {
    const selectState = createBoxed3pState('wallgo1');
    const selectHint = computeLocalHint(selectState);
    expect(selectHint?.kind).toBe('select_piece');
    const selected = selectPiece(selectState, selectHint!.pieceId!);
    expect(selected.phase).toBe('move_piece');
    expect(selected.turnSubState.wallBreakActive).toBe(false);

    const hint = computeLocalHint(selected);
    expect(hint?.kind).toBe('break_wall');
    expect(hint?.requiresWallBreakToggle).toBe(true);
    expect(hint?.wall).toBeTruthy();

    const prepared = prepareLocalHintState(selected, hint!);
    expect(prepared.stateChanged).toBe(true);
    expect(prepared.wallBreakToggleStillNeeded).toBe(false);
    expect(prepared.nextState.turnSubState.wallBreakActive).toBe(true);

    const interactive = getInteractiveWalls(prepared.nextState);
    expect(interactive.some((w) => isSameWallEdge(w, hint!.wall!))).toBe(true);
    const broken = breakWallAt(prepared.nextState, hint!.wall!);
    expect(broken).not.toBe(prepared.nextState);
  });

  it('auto-activates wall break for boxed 3P Wall Go II move_piece hints so the highlighted cell is immediately legal', () => {
    const selectState = createBoxed3pState('wallgo2');
    const selectHint = computeLocalHint(selectState);
    expect(selectHint?.kind).toBe('select_piece');
    const selected = selectPiece(selectState, selectHint!.pieceId!);
    expect(selected.phase).toBe('move_piece');
    expect(selected.turnSubState.wallBreakActive).toBe(false);

    const hint = computeLocalHint(selected);
    expect(hint?.kind).toBe('move_piece');
    expect(hint?.requiresWallBreakToggle).toBe(true);
    expect(hint?.cell).toBeTruthy();

    const prepared = prepareLocalHintState(selected, hint!);
    expect(prepared.stateChanged).toBe(true);
    expect(prepared.wallBreakToggleStillNeeded).toBe(false);
    expect(prepared.nextState.turnSubState.wallBreakActive).toBe(true);

    const validMoves = getPieceValidMoves(prepared.nextState, selectHint!.pieceId!);
    const matched = validMoves.find((m) => isSameCellPos(m, hint!.cell!));
    expect(matched?.moveType).toBe('wall-break');
    const moved = selectWallGo2BreakDestination(prepared.nextState, hint!.cell!);
    expect(moved).not.toBe(prepared.nextState);
  });

  it('returns null when game is over', () => {
    const state = createTutorialStepState(1);
    const ended = { ...state, phase: 'game_over' as const };
    expect(computeLocalHint(ended)).toBeNull();
  });
});
