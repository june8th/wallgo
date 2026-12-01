import {
  BOARD_SIZE,
  analyzeTerritory,
  breakWallAt,
  createFreshTurnSubState,
  isSameCellPos,
  isSameWallEdge,
  movePiece,
  placeWall,
  selectPiece,
  toggleWallBreak,
  wallKey,
} from '../engine';
import type {
  CellPos,
  GameFormat,
  GamePhase,
  GameState,
  Piece,
  PlacedWall,
  PlayerState,
  TurnSubState,
  WallEdge,
  WallKey,
} from '../engine';

export type TutorialStepId = 1 | 2 | 3 | 4;

export const TUTORIAL_TOTAL_STEPS = 4;

export type TutorialFeedbackKind =
  | 'wrong_piece'
  | 'wrong_cell'
  | 'wrong_wall'
  | 'need_wall_break'
  | 'step_complete';

export type TutorialStep4SubStage =
  | 'toggle_break'
  | 'break_wall'
  | 'move_after_break'
  | 'place_wall';

export interface TutorialGuideTarget {
  pieceId?: string | null;
  cell?: CellPos | null;
  wall?: WallEdge | null;
}

export interface TutorialStepTargets {
  readonly id: TutorialStepId;
  readonly targetPieceId: string;
  readonly targetCell?: CellPos;
  readonly targetWall?: WallEdge;
  readonly targetBreakWall?: WallEdge;
}

export interface TutorialActionOutcome {
  readonly nextState: GameState;
  readonly completed: boolean;
  readonly feedback: TutorialFeedbackKind | null;
}

export const TUTORIAL_STEP_TARGETS: Readonly<Record<TutorialStepId, TutorialStepTargets>> = {
  1: {
    id: 1,
    targetPieceId: 'p0_0',
    targetCell: { row: 3, col: 4 },
  },
  2: {
    id: 2,
    targetPieceId: 'p0_0',
    targetWall: { orientation: 'v', row: 3, col: 4 },
  },
  3: {
    id: 3,
    targetPieceId: 'p0_0',
    targetWall: { orientation: 'v', row: 1, col: 1 },
  },
  4: {
    id: 4,
    targetPieceId: 'p0_0',
    targetBreakWall: { orientation: 'v', row: 0, col: 0 },
    targetCell: { row: 0, col: 2 },
    targetWall: { orientation: 'h', row: 0, col: 2 },
  },
};

function makeWallsRecord(edges: readonly PlacedWall[]): Record<WallKey, PlacedWall> {
  const record: Record<WallKey, PlacedWall> = {};
  for (const edge of edges) {
    record[wallKey(edge)] = edge;
  }
  return record;
}

function buildTutorialPlayers(format: GameFormat): PlayerState[] {
  if (format === '3p') {
    return [
      { id: 0, name: 'P1', colorToken: 'p1', isAI: false, aiDifficulty: 'easy', wallBreaksRemaining: 1 },
      { id: 1, name: 'P2', colorToken: 'p2', isAI: true, aiDifficulty: 'easy', wallBreaksRemaining: 1 },
      { id: 2, name: 'P3', colorToken: 'p3', isAI: true, aiDifficulty: 'easy', wallBreaksRemaining: 1 },
    ];
  }
  return [
    { id: 0, name: 'P1', colorToken: 'p1', isAI: false, aiDifficulty: 'easy', wallBreaksRemaining: 0 },
    { id: 1, name: 'P2', colorToken: 'p2', isAI: true, aiDifficulty: 'easy', wallBreaksRemaining: 0 },
  ];
}

function buildScenarioState(params: {
  format: GameFormat;
  phase: GamePhase;
  pieces: Piece[];
  walls: readonly PlacedWall[];
  turnSubState: TurnSubState;
  turnNumber?: number;
}): GameState {
  const players = buildTutorialPlayers(params.format);
  const placementQueue = params.format === '3p' ? [0, 1, 2, 2, 1, 0] : [0, 1, 1, 0];
  const draft: GameState = {
    boardSize: BOARD_SIZE,
    ruleVariant: 'wallgo1',
    format: params.format,
    isPrisonMatchRound2: false,
    players,
    pieces: params.pieces,
    walls: makeWallsRecord(params.walls),
    lastPlacedWall: null,
    phase: params.phase,
    currentPlayerIndex: 0,
    placementQueue,
    placementStep: placementQueue.length,
    turnNumber: params.turnNumber ?? 1,
    turnSubState: params.turnSubState,
    timerSeconds: 0,
    lastSkippedPlayerIds: [],
    lastActionSummary: null,
    lastActionEvent: null,
    territory: {
      components: [],
      cellToComponentId: [],
      scores: [],
      isGameOver: false,
      endReason: null,
    },
  };
  return {
    ...draft,
    territory: analyzeTerritory(draft),
  };
}

export function createTutorialStepState(step: TutorialStepId): GameState {
  switch (step) {
    case 1:
      return buildScenarioState({
        format: '2p',
        phase: 'select_piece',
        pieces: [
          { id: 'p0_0', ownerId: 0, kind: 'standard', row: 3, col: 2 },
          { id: 'p0_1', ownerId: 0, kind: 'standard', row: 5, col: 5 },
          { id: 'p1_0', ownerId: 1, kind: 'standard', row: 1, col: 5 },
          { id: 'p1_1', ownerId: 1, kind: 'standard', row: 5, col: 1 },
        ],
        walls: [],
        turnSubState: createFreshTurnSubState(),
      });

    case 2:
      return buildScenarioState({
        format: '2p',
        phase: 'place_wall',
        pieces: [
          { id: 'p0_0', ownerId: 0, kind: 'standard', row: 3, col: 4 },
          { id: 'p0_1', ownerId: 0, kind: 'standard', row: 5, col: 5 },
          { id: 'p1_0', ownerId: 1, kind: 'standard', row: 1, col: 5 },
          { id: 'p1_1', ownerId: 1, kind: 'standard', row: 5, col: 1 },
        ],
        walls: [],
        turnSubState: {
          selectedPieceId: 'p0_0',
          originPos: { row: 3, col: 2 },
          wallBreakActive: false,
          brokenWallBeforeMove: null,
          pendingBreakChoice: null,
          selectedPlacementKind: 'square',
        },
      });

    case 3:
      return buildScenarioState({
        format: '2p',
        phase: 'place_wall',
        pieces: [
          { id: 'p0_0', ownerId: 0, kind: 'standard', row: 1, col: 1 },
          { id: 'p0_1', ownerId: 0, kind: 'standard', row: 5, col: 2 },
          { id: 'p1_0', ownerId: 1, kind: 'standard', row: 4, col: 5 },
          { id: 'p1_1', ownerId: 1, kind: 'standard', row: 1, col: 5 },
        ],
        walls: [
          { orientation: 'h', row: 1, col: 0, ownerId: 0 },
          { orientation: 'h', row: 1, col: 1, ownerId: 0 },
          { orientation: 'v', row: 0, col: 1, ownerId: 0 },
        ],
        turnSubState: {
          selectedPieceId: 'p0_0',
          originPos: { row: 0, col: 1 },
          wallBreakActive: false,
          brokenWallBeforeMove: null,
          pendingBreakChoice: null,
          selectedPlacementKind: 'square',
        },
        turnNumber: 4,
      });

    case 4:
      return buildScenarioState({
        format: '3p',
        phase: 'move_piece',
        pieces: [
          { id: 'p0_0', ownerId: 0, kind: 'standard', row: 0, col: 0 },
          { id: 'p0_1', ownerId: 0, kind: 'standard', row: 5, col: 5 },
          { id: 'p1_0', ownerId: 1, kind: 'standard', row: 3, col: 3 },
          { id: 'p1_1', ownerId: 1, kind: 'standard', row: 5, col: 1 },
          { id: 'p2_0', ownerId: 2, kind: 'standard', row: 1, col: 5 },
          { id: 'p2_1', ownerId: 2, kind: 'standard', row: 4, col: 4 },
        ],
        walls: [
          { orientation: 'h', row: 0, col: 0, ownerId: 1 },
          { orientation: 'v', row: 0, col: 0, ownerId: 2 },
        ],
        turnSubState: {
          selectedPieceId: 'p0_0',
          originPos: { row: 0, col: 0 },
          wallBreakActive: false,
          brokenWallBeforeMove: null,
          pendingBreakChoice: null,
          selectedPlacementKind: 'square',
        },
        turnNumber: 6,
      });
  }
}

export function getTutorialStep4SubStage(state: GameState): TutorialStep4SubStage {
  if (state.phase === 'place_wall') {
    return 'place_wall';
  }
  if (state.turnSubState.brokenWallBeforeMove !== null) {
    return 'move_after_break';
  }
  if (state.turnSubState.wallBreakActive) {
    return 'break_wall';
  }
  return 'toggle_break';
}

export function getTutorialGuideTarget(
  step: TutorialStepId,
  state: GameState,
): TutorialGuideTarget {
  const target = TUTORIAL_STEP_TARGETS[step];
  switch (step) {
    case 1:
      if (state.phase === 'select_piece') {
        return { pieceId: target.targetPieceId };
      }
      return { cell: target.targetCell ?? null };

    case 2:
    case 3:
      return { wall: target.targetWall ?? null };

    case 4: {
      const subStage = getTutorialStep4SubStage(state);
      if (subStage === 'toggle_break' || subStage === 'break_wall') {
        return { wall: target.targetBreakWall ?? null };
      }
      if (subStage === 'move_after_break') {
        return { cell: target.targetCell ?? null };
      }
      return { wall: target.targetWall ?? null };
    }
  }
}

export function applyTutorialToggleWallBreak(
  step: TutorialStepId,
  state: GameState,
): TutorialActionOutcome {
  if (step !== 4) {
    return { nextState: state, completed: false, feedback: null };
  }
  if (getTutorialStep4SubStage(state) !== 'toggle_break') {
    return { nextState: state, completed: false, feedback: null };
  }
  const next = toggleWallBreak(state);
  if (next === state) {
    return { nextState: state, completed: false, feedback: 'need_wall_break' };
  }
  return { nextState: next, completed: false, feedback: null };
}

export function applyTutorialCellClick(
  step: TutorialStepId,
  state: GameState,
  pos: CellPos,
): TutorialActionOutcome {
  const target = TUTORIAL_STEP_TARGETS[step];

  if (step === 1) {
    if (state.phase === 'select_piece') {
      const clickedPiece = state.pieces.find((p) => p.row === pos.row && p.col === pos.col);
      if (clickedPiece && clickedPiece.id === target.targetPieceId) {
        const next = selectPiece(state, clickedPiece.id);
        if (next !== state) {
          return { nextState: next, completed: false, feedback: null };
        }
      }
      return { nextState: state, completed: false, feedback: 'wrong_piece' };
    }

    if (state.phase === 'move_piece' && target.targetCell) {
      if (isSameCellPos(pos, target.targetCell)) {
        const next = movePiece(state, pos);
        if (next !== state) {
          return { nextState: next, completed: true, feedback: 'step_complete' };
        }
      }
      return { nextState: state, completed: false, feedback: 'wrong_cell' };
    }
    return { nextState: state, completed: false, feedback: 'wrong_cell' };
  }

  if (step === 2 || step === 3) {
    return { nextState: state, completed: false, feedback: 'wrong_wall' };
  }

  // Step 4
  const subStage = getTutorialStep4SubStage(state);
  if (subStage === 'toggle_break') {
    return { nextState: state, completed: false, feedback: 'need_wall_break' };
  }
  if (subStage === 'break_wall' || subStage === 'place_wall') {
    return { nextState: state, completed: false, feedback: 'wrong_wall' };
  }
  if (subStage === 'move_after_break' && target.targetCell) {
    if (isSameCellPos(pos, target.targetCell)) {
      const next = movePiece(state, pos);
      if (next !== state) {
        return { nextState: next, completed: false, feedback: null };
      }
    }
    return { nextState: state, completed: false, feedback: 'wrong_cell' };
  }
  return { nextState: state, completed: false, feedback: 'wrong_cell' };
}

export function applyTutorialWallClick(
  step: TutorialStepId,
  state: GameState,
  edge: WallEdge,
): TutorialActionOutcome {
  const target = TUTORIAL_STEP_TARGETS[step];

  if (step === 1) {
    return {
      nextState: state,
      completed: false,
      feedback: state.phase === 'select_piece' ? 'wrong_piece' : 'wrong_cell',
    };
  }

  if ((step === 2 || step === 3) && target.targetWall) {
    if (isSameWallEdge(edge, target.targetWall)) {
      const next = placeWall(state, edge);
      if (next !== state) {
        return { nextState: next, completed: true, feedback: 'step_complete' };
      }
    }
    return { nextState: state, completed: false, feedback: 'wrong_wall' };
  }

  // Step 4
  const subStage = getTutorialStep4SubStage(state);
  if (subStage === 'toggle_break') {
    return { nextState: state, completed: false, feedback: 'need_wall_break' };
  }
  if (subStage === 'break_wall' && target.targetBreakWall) {
    if (isSameWallEdge(edge, target.targetBreakWall)) {
      const next = breakWallAt(state, edge);
      if (next !== state) {
        return { nextState: next, completed: false, feedback: null };
      }
    }
    return { nextState: state, completed: false, feedback: 'wrong_wall' };
  }
  if (subStage === 'move_after_break') {
    return { nextState: state, completed: false, feedback: 'wrong_cell' };
  }
  if (subStage === 'place_wall' && target.targetWall) {
    if (isSameWallEdge(edge, target.targetWall)) {
      const next = placeWall(state, edge);
      if (next !== state) {
        return { nextState: next, completed: true, feedback: 'step_complete' };
      }
    }
    return { nextState: state, completed: false, feedback: 'wrong_wall' };
  }

  return { nextState: state, completed: false, feedback: 'wrong_wall' };
}
