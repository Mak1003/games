/*! four-in-a-row 1.0.1
MIT License

Copyright (c) 2024 Colin Kiama

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
/**
 * Constants and Variables used in Four-In-A-Row Game
 * @module constants
 */

/**
 * Represents the overall state of the game
 * @readonly
 * @enum {string}
 */
export const GameStatus = {
    IN_PROGRESS: "in-progress",
    START: "start",
    WIN: "win",
    DRAW: "draw",
};

/**
 * Represents the result of a move
 * @readonly
 * @enum {string}
 */
export const MoveStatus = {
    INVALID: "invalid",
    WIN: "win",
    SUCCESS: "success",
    DRAW: "draw",
};

/**
 * Represents the color of a player
 * @readonly
 * @enum {string}
 */
export const PlayerColor = {
    NONE: "none",
    YELLOW: "yellow",
    RED: "red",
};

/**
 * Contains dimensions of the game board
 * @type {{ROWS: number, COLUMNS: number, WIN_LINE_LENGTH: number}} BoardDimensions
 * @readonly
 */
export const BoardDimensions = {
    ROWS: 6,
    COLUMNS: 7,
    WIN_LINE_LENGTH: 4,
};

/**
 * Represents Board token on board
 * @readonly
 * @enum {number}
 */
export const BoardToken = {
    NONE: 0,
    YELLOW: 1,
    RED: 2,
};
