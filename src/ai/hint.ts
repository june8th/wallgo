import {
  breakWallAt,
  canToggleWallBreak,
  confirmWallGo2BreakWall,
  deselectPiece,
  getLegalWallPlacements,
  getPieceValidMoves,
  getWallGo1BreakableWalls,
  movePiece,
  placeWall,
  selectWallGo2BreakDestination,
  setSelectedPlacementKind,
  toggleWallBreak,
} from '../engine/index.js';
import type {
  CellPos,
  GameState,
  WallEdge,
  WallGo2PieceKind,
} from '../engine/index.js';
import { chooseAiPlacement, chooseAiTurn } from './bot.js';
import { evaluatePosition } from './evaluate.js';

export type LocalHintKind =
  | 'placement'
  | 'select_piece'
  | 'move_piece'
  | 'place_wall'
  | 'break_wall';

export interface LocalHintResult {
  readonly kind: LocalHintKind;
  readonly pieceId?: string | null;
  readonly cell?: CellPos | null;
  readonly wall?: WallEdge | null;
  readonly pieceKind?: WallGo2PieceKind | null;
  readonly requiresWallBreakToggle?: boolean;
}

function bestPlaceWallScore(
  stateAfterMove: GameState,
  actorId: number,
): { wall: WallEdge | null; score: number } {
  const pieceId = stateAfterMove.turnSubState.selectedPieceId;
  const piece = stateAfterMove.pieces.find((p) => p.id === pieceId);
  if (!piece || stateAfterMove.phase !== 'place_wall') {
    return { wall: null, score: evaluatePosition(stateAfterMove, actorId) };
  }
  const legalWalls = getLegalWallPlacements(stateAfterMove, {
    row: piece.row,
    col: piece.col,
  });
  let bestWall: WallEdge | null = null;
  let bestScore = -Infinity;
  for (const edge of legalWalls) {
    const next = placeWall(stateAfterMove, edge);
    if (next === stateAfterMove) {
      continue;
    }
    const score = evaluatePosition(next, actorId);
    if (score > bestScore) {
      bestScore = score;
      bestWall = edge;
    }
  }
  if (!bestWall) {
    return { wall: null, score: evaluatePosition(stateAfterMove, actorId) };
  }
  return { wall: bestWall, score: bestScore };
}

function bestMoveDestinationScore(
  state: GameState,
  pieceId: string,
  actorId: number,
): { cell: CellPos | null; score: number } {
  const moves = getPieceValidMoves(state, pieceId);
  let bestCell: CellPos | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const dest: CellPos = { row: move.row, col: move.col };
    const afterMove = movePiece(state, dest);
    if (afterMove === state) {
      continue;
    }
    const { score } = bestPlaceWallScore(afterMove, actorId);
    if (score > bestScore) {
      bestScore = score;
      bestCell = dest;
    }
  }
  return { cell: bestCell, score: bestScore };
}

/**
 * Computes a phase-safe local AI hint for any active human game phase.
 * Never calls chooseAiTurn() when state.phase !== 'select_piece'.
 */
export function computeLocalHint(state: GameState): LocalHintResult | null {
  const actor = state.players[state.currentPlayerIndex];
  if (!actor || state.phase === 'game_over') {
    return null;
  }

  try {
    if (state.phase === 'placement') {
      const rec = chooseAiPlacement(state, 'normal');
      const pieceKind: WallGo2PieceKind | null =
        state.ruleVariant === 'wallgo2' && state.format === '3p' && rec.kind !== 'standard'
          ? rec.kind
          : null;
      return {
        kind: 'placement',
        cell: { row: rec.row, col: rec.col },
        pieceKind,
      };
    }

    if (state.phase === 'select_piece') {
      const action = chooseAiTurn(state, 'normal');
      return {
        kind: 'select_piece',
        pieceId: action.pieceId,
      };
    }

    if (state.phase === 'move_piece') {
      const selectedPieceId = state.turnSubState.selectedPieceId;
      if (!selectedPieceId) {
        return null;
      }

      // Sub-case 1: Wall Go II ambiguous 2-wall break choice
      const pendingChoice = state.turnSubState.pendingBreakChoice;
      if (pendingChoice !== null) {
        let bestWall: WallEdge | null = null;
        let bestScore = -Infinity;
        for (const candidate of pendingChoice.breakableWalls) {
          const afterConfirm = confirmWallGo2BreakWall(state, candidate);
          if (afterConfirm === state) {
            continue;
          }
          const { score } = bestPlaceWallScore(afterConfirm, actor.id);
          if (score > bestScore) {
            bestScore = score;
            bestWall = candidate;
          }
        }
        return bestWall ? { kind: 'break_wall', wall: bestWall } : null;
      }

      // Sub-case 2: Wall Go I post-break locked move
      if (state.turnSubState.brokenWallBeforeMove !== null) {
        const { cell } = bestMoveDestinationScore(state, selectedPieceId, actor.id);
        return cell ? { kind: 'move_piece', cell } : null;
      }

      // Sub-case 3: Wall break toggle is active (pre-break)
      if (state.turnSubState.wallBreakActive) {
        if (state.ruleVariant === 'wallgo1') {
          const breakables = getWallGo1BreakableWalls(state, selectedPieceId);
          let bestWall: WallEdge | null = null;
          let bestScore = -Infinity;
          for (const bw of breakables) {
            const afterBreak = breakWallAt(state, bw);
            if (afterBreak === state) {
              continue;
            }
            const { score } = bestMoveDestinationScore(afterBreak, selectedPieceId, actor.id);
            if (score > bestScore) {
              bestScore = score;
              bestWall = bw;
            }
          }
          return bestWall ? { kind: 'break_wall', wall: bestWall } : null;
        }

        // Wall Go II wall-break move targets
        const breakMoves = getPieceValidMoves(state, selectedPieceId);
        let bestCell: CellPos | null = null;
        let bestScore = -Infinity;
        for (const m of breakMoves) {
          const dest: CellPos = { row: m.row, col: m.col };
          const afterSelect = selectWallGo2BreakDestination(state, dest);
          if (afterSelect === state) {
            continue;
          }
          let score = -Infinity;
          if (afterSelect.turnSubState.pendingBreakChoice !== null) {
            for (const bw of afterSelect.turnSubState.pendingBreakChoice.breakableWalls) {
              const afterConfirm = confirmWallGo2BreakWall(afterSelect, bw);
              if (afterConfirm === afterSelect) {
                continue;
              }
              const res = bestPlaceWallScore(afterConfirm, actor.id);
              if (res.score > score) {
                score = res.score;
              }
            }
          } else {
            score = bestPlaceWallScore(afterSelect, actor.id).score;
          }
          if (score > bestScore) {
            bestScore = score;
            bestCell = dest;
          }
        }
        return bestCell ? { kind: 'move_piece', cell: bestCell } : null;
      }

      // Sub-case 4: Normal move_piece
      const normalMoves = getPieceValidMoves(state, selectedPieceId);
      if (normalMoves.length > 0) {
        const { cell } = bestMoveDestinationScore(state, selectedPieceId, actor.id);
        return cell ? { kind: 'move_piece', cell } : null;
      }

      // Boxed piece with 0 normal moves: consult chooseAiTurn from clean select_piece state
      const base = deselectPiece(state);
      if (base.phase === 'select_piece') {
        const action = chooseAiTurn(base, 'normal');
        if (action.pieceId !== selectedPieceId) {
          return { kind: 'select_piece', pieceId: action.pieceId };
        }
        if (state.ruleVariant === 'wallgo1' && action.breakWall) {
          return {
            kind: 'break_wall',
            wall: action.breakWall,
            requiresWallBreakToggle: true,
          };
        }
        return {
          kind: 'move_piece',
          cell: action.destination,
          requiresWallBreakToggle: action.useWallBreak,
        };
      }
      return null;
    }

    if (state.phase === 'place_wall') {
      const { wall } = bestPlaceWallScore(state, actor.id);
      return wall ? { kind: 'place_wall', wall } : null;
    }

    return null;
  } catch {
    return null;
  }
}

export interface PreparedLocalHint {
  readonly nextState: GameState;
  readonly stateChanged: boolean;
  readonly wallBreakToggleStillNeeded: boolean;
}

/**
 * Prepares transient local UI state (Wall Go II 3P placement piece kind or
 * 3P wall-break toggle) so that the hinted target is immediately legal and
 * clickable in one step.
 */
export function prepareLocalHintState(
  state: GameState,
  hint: LocalHintResult,
): PreparedLocalHint {
  if (
    hint.kind === 'placement' &&
    hint.pieceKind &&
    state.ruleVariant === 'wallgo2' &&
    state.format === '3p' &&
    hint.pieceKind !== state.turnSubState.selectedPlacementKind
  ) {
    const next = setSelectedPlacementKind(state, hint.pieceKind);
    return {
      nextState: next,
      stateChanged: next !== state,
      wallBreakToggleStillNeeded: false,
    };
  }

  if (hint.requiresWallBreakToggle) {
    if (canToggleWallBreak(state) && !state.turnSubState.wallBreakActive) {
      const next = toggleWallBreak(state);
      const changed = next !== state;
      return {
        nextState: next,
        stateChanged: changed,
        wallBreakToggleStillNeeded: !changed,
      };
    }
    return {
      nextState: state,
      stateChanged: false,
      wallBreakToggleStillNeeded: !state.turnSubState.wallBreakActive,
    };
  }

  return {
    nextState: state,
    stateChanged: false,
    wallBreakToggleStillNeeded: false,
  };
}
