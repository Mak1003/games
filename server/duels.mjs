// Only public squares and scores leave the server. Solo play uses its own rules.
import {randomInt} from 'node:crypto';
import {generate,solve} from '../site/vendor/sudoku-core/index.js';

export function newPuzzle(game) {
  if (game==='sudoku') {
    const cells=generate('L2');
    const solution=solve(cells);
    if (!solution.solved || solution.error) throw Error('Could not generate a unique board');
    return {cells,solution:solution.board,scores:[0,0]};
  }
  if (game==='minesweeper') return {cells:Array(81).fill(null),scores:[0,0]};
  return null;
}

function neighbors(i) {
  const result=[];
  for (const d of [-10,-9,-8,-1,1,8,9,10]) {
    const j=i+d;
    if (j>=0 && j<81 && Math.abs(i%9-j%9)<=1) result.push(j);
  }
  return result;
}

export function playPuzzle(room,move) {
  const puzzle=room.puzzle;
  const {cells,scores}=puzzle;
  const i=move?.cell, seat=room.moves.length%2;
  if (!Number.isInteger(i) || i<0 || i>=81 || cells[i]!==null) return false;
  const event={cell:i,points:0};
  if (room.game==='sudoku') {
    const n=move.digit;
    if (!Number.isInteger(n) || n<1 || n>9) return false;
    if (n===puzzle.solution[i]) {
      cells[i]=n;
      event.points=1;
    }
    room.done=!cells.includes(null);
  } else {
    if (!puzzle.mines) {
      const mines=new Set();
      while (mines.size<10) {
        const cell=randomInt(81);
        if (cell!==i) mines.add(cell);
      }
      puzzle.mines=[...mines];
    }
    const mined=j=>puzzle.mines.includes(j);
    if (mined(i)) {
      for (const j of puzzle.mines) cells[j]=-1;
      event.mine=true;
      room.done=true;
      puzzle.winner=1-seat;
    } else {
      const spread=new Set([i]);
      for (const j of spread) {
        if (cells[j]!==null) continue;
        const around=neighbors(j);
        cells[j]=around.filter(mined).length;
        event.points++;
        if (!cells[j]) for (const next of around) spread.add(next);
      }
      room.done=cells.filter(v=>v===null).length===10;
    }
  }
  scores[seat]+=event.points;
  if (room.done && !event.mine) puzzle.winner=scores[0]===scores[1] ? -1 : Number(scores[1]>scores[0]);
  room.moves.push(event);
  return true;
}
