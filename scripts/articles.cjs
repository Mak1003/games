'use strict';

const {library} = require('../site/catalog');
const games = Object.fromEntries(library.map(game => [game.id, game]));
const play = id => `<a href="${games[id].url}">${games[id].name}</a>`;
const shot = (id,alt,caption) => `<figure><img src="/assets/guides/${id}.jpg" alt="${alt}" loading="lazy"
  width="${id==='ludo'?1140:960}" height="${id==='ludo'?724:534}"><figcaption>${caption}</figcaption></figure>`;
const reveal = (label,answer) => `<details class="answer"><summary>${label}</summary><p>${answer}</p></details>`;

// Only four cells are missing from this example. Keep the board readable without JS.
const sudoku = ['53.67891.', '672195348', '198342567', '859761423', '426853791',
  '713924856', '961537284', '287419635', '34.28617.'];
function diagram(rows, label) {
  return `<table class="numberBoard" aria-label="${label}"><tbody>${rows.map(row=>
    `<tr>${[...row].map(n=>n==='.'?'<td class="gap" aria-label="Empty">?</td>':`<td>${n}</td>`).join('')}</tr>`
  ).join('')}</tbody></table>`;
}

const articles = [
  {
    slug:'ludo-strategy', game:'ludo', section:'Board games',
    title:'Ludo strategy for a crowded board',
    summary:'Decide when to leave the yard, take a capture or bring a pawn home. Play through three rolls with the rules used on PlayingMonkey.',
    body:`<h2>Read the landing square first</h2>
    <p>Suppose you roll a six. You have one pawn out on the track and three in the yard. Before touching a pawn, count six spaces ahead of the runner. If the destination is an ordinary square occupied by a rival close to home, a capture might undo half a lap of their work. If it is an empty square in front of two rivals, bring a second pawn out instead.</p>
    ${shot('ludo','Four coloured yards surround a cross-shaped track with stars and lanes leading to the centre.','Find the two stars in the red corner. The red starting square and the white square with a star both shelter pawns. The red strip leading to the crown is the home lane.')}
    <h2>Roll one · A six with an open yard</h2>
    <p>Moving a pawn out of the yard puts it on the start. It does not travel another six spaces. You get another roll either way. With two pawns active, a short follow-up roll can move the new one without pushing your leading pawn off a safe square.</p>
    <p>Count the exposed squares behind each possible landing. An opponent four spaces behind can catch you on a four. A second opponent a different distance behind creates another way to get caught. Pay most attention to rivals who move before you get the dice back.</p>
    <h2>Roll two · A choice between two bonuses</h2>
    <p>You roll a four. Pawn A needs four to finish. Pawn B is four behind a rival on an ordinary square just outside their home lane. You have two other pawns in the yard. Which move would you make?</p>
    ${reveal('Compare the two moves','Both moves earn one extra roll. Capturing sends a nearly finished rival back to the yard and leaves two pawns in play. Try that if the landing is safe from immediate retaliation. If the rival is on a star, no capture is possible and finishing A is the better bonus.')}
    <h2>Roll three · The last few steps</h2>
    <p>A pawn needs two. You roll five. It cannot bounce back from the centre or use only part of the roll. If a second pawn has the only legal move, PlayingMonkey moves it for you. This also explains why some rolls never show a choice.</p>
    <p>Bringing the fourth pawn home wins immediately. Earlier finishes give you another roll. A six that also brings a pawn home gives a single bonus roll. Count the available destinations again after each throw.</p>
    <h2>Try a two-player drill</h2><p>Choose Pass &amp; play with two players. On every six, each player names the destination of their leading pawn before choosing a move. After the game, compare how often a safe square changed the decision. Then repeat with four players and watch how many more pieces can reach the same section of track.</p>`
  },
  {
    slug:'shadow-dash-jump-timing', game:'shadow-dash', section:'Arcade',
    title:'How to clear all five Shadow Dash stages',
    summary:'Practise three jump rhythms for low gates, high gates and close pairs. Learn which press to change when a run ends early.',
    body:`<h2>Start with one jump</h2>
    <p>In Ignition you need eight clean gates. Tap once for each low obstacle. Watch the front edge of the gate and use the runner’s feet as your reference. If the front face catches you, you needed more time to rise. If you land on the far edge, you left the ground too early.</p>
    ${shot('shadow-dash','The runner has just landed. A yellow Close one! +20 and green +40 are visible before the next low gate.','This clearance paid 40 base points and a 20-point skim bonus. That tiny margin is worth risking only after you can consistently clear a gate.')}
    <h2>Overdrive · Wait on the second press</h2>
    <p>Every third incoming group is a close pair starting in stage two. Two low gates arrive roughly half a second apart. Start as if the first were a single. As the runner begins to fall, jump again. You want the second arc to carry you over the second gate. Two immediate taps waste most of the first arc.</p>
    <h2>Chaos · Press sooner for height</h2>
    <p>High gates appear in stage three. Begin farther away, then press again while still moving up. The difference between a pair and a tall gate is where to spend that second jump. For a pair you want more time in the air. For a tall gate you need height before reaching its front edge.</p>
    <h2>Brutal and Rage Mode · Give yourself a landing</h2>
    <p>Stages four and five require 21 and 26 clearances. The last starts with a single heart. Look beyond the current obstacle as soon as its top is below you. If a low single comes next, let yourself land. A fresh landing restores both jumps. Chasing a scroll with the spare jump can leave you airborne as the next obstacle arrives.</p>
    <h2>Timing from our collision tests</h2>
    <p>Our automated runner cleared five stages on ten seeded courses using these reference timings. The first column measures time until the gate reaches the runner. The second measures time after takeoff. Use the rhythm as a starting point. You do not need a stopwatch.</p>
    <table class="reference"><thead><tr><th>Obstacle</th><th>Take off</th><th>Jump again</th></tr></thead><tbody>
    <tr><th>Low</th><td>0.35 s before</td><td>Skip</td></tr>
    <tr><th>Pair</th><td>0.35 s before</td><td>0.42 s later</td></tr>
    <tr><th>High</th><td>0.47 s before</td><td>0.18 s later</td></tr></tbody></table>
    <p>The faster the gates move, the farther away a gate looks at the same time before impact. If an old visual cue stops working after a stage change, start your jump slightly farther from the gate and keep the spacing between presses familiar.</p>`
  },
  {
    slug:'sudoku-first-moves', game:'sudoku', section:'Number puzzles',
    title:'Sudoku for beginners, one square at a time',
    summary:'Solve the four missing digits on a practice board. Use rows, boxes and columns to prove each choice before entering it.',
    body:`<h2>Find the row with the least work</h2>
    <p>On a fresh puzzle, choose a row, column or box that is nearly complete. Say its missing numbers aloud. The row across the top of this example is missing two digits. Try to place them before opening the answer.</p>
    ${diagram(sudoku,'Practice Sudoku with empty cells in columns three and nine of the first and last rows')}
    <h2>First move · Compare the boxes</h2>
    <p>The top row lacks 2 and 4. You could check a column, but first scan the three-by-three box at the top left. One of those digits already appears inside it.</p>
    ${reveal('Check the first two squares','The box already contains a 2 in its second row. The question mark in column three must be 4. That leaves 2 for the top-right corner. The 4 in the second row of the top-right box confirms that choice.')}
    <h2>Second move · Change direction</h2>
    <p>Now use the columns you just changed. With the top row complete, column three has one vacancy. Column nine has one as well. Work down each column independently and then read across the last row to check the two answers.</p>
    ${reveal('Check the bottom row','Column three still needs 5. Column nine needs 9. Read the last row as 3, 4, 5, 2, 8, 6, 1, 7, 9. Each digit occurs exactly once.')}
    <h2>What to do when two choices survive</h2>
    <p>On a harder grid, switch from asking which number belongs here to asking where a particular number could go. Suppose a box has three spaces. If two run through rows already containing a 6, the third is the only home for 6, even when other numbers could fit that square in isolation.</p>
    <p>In solo play, try explaining the reason for one placement before entering it. In an online duel, a mistake passes your turn and the cell stays empty. Look for a second deduction while your opponent plays, then check whether their move changed it.</p>`
  },
  {
    slug:'gem-rush-scoring', game:'gem-rush', section:'Arcade',
    title:'Gem Rush scoring and the last-move problem',
    summary:'Read a real opening board, compare groups with bombs and colour stars, and work out which tap will clear the level.',
    body:`<h2>Find a group on the opening board</h2>
    <p>You can join gems of the same colour across an edge. Diagonals do not connect. Look at the purple gem in the top-left corner below. How many gems would a tap there remove?</p>
    ${shot('gem-rush','An eight-column board with a purple L in the upper left, a vertical blue group in column five and two red gems in row two.','Count columns from the left. Look for the yellow star between the purple groups in the top row.')}
    ${reveal('Trace the purple group','Three. Start at the corner, go down one, then right one. The next purple gem on the top row touches that group only at a corner. The top-left group earns 45 points. The three blue gems running down column five earn the same.')}
    <h2>Know what a tap is worth</h2>
    <p>Square the number of connected gems and multiply by five. A pair earns 20. A group of four earns 80. If two pairs can fall together without using an extra setup move, waiting doubles their combined score and saves a tap.</p>
    <table class="reference"><thead><tr><th>Group</th><th>Points</th><th>Created</th></tr></thead><tbody>
    <tr><th>5</th><td>125</td><td>Bomb</td></tr><tr><th>6</th><td>180</td><td>Bomb</td></tr><tr><th>7</th><td>245</td><td>Colour star</td></tr></tbody></table>
    <p>A power-up costs another move to fire. A bomb clears its own square and its immediate neighbours, including diagonals. At 20 points per square, a corner bomb earns 80, a straight-edge bomb 120 and an interior bomb 180 on a full board.</p>
    <h2>Recognise a colour star</h2>
    <p>The yellow star-shaped gems in the opening picture are ordinary gems. Clear seven or more connected gems to make a special colour star. When activated, it takes the most common ordinary colour on the board at that moment. Count again after a big refill. The colour that made the star does not determine what it clears.</p>
    <h2>Work backwards from the target</h2>
    <p>On level five you need 2,450 points in 23 moves and 37 seconds. Suppose you have 2,250 and one move left. Choose between an interior bomb, six linked gems or a colour star with ten gems of the leading colour.</p>
    ${reveal('Which tap earns the last 200 points?','The colour star clears ten gems plus itself, worth 220. The bomb and the six-gem group each earn 180. Making another bomb with the six would leave you 20 points short with no moves left.')}`
  },
  {
    slug:'games-with-friends', game:'crazy-eights', section:'Multiplayer',
    title:'Which game fits your group?',
    summary:'Compare all 24 multiplayer games by group size, shared screens and how much you want to plan between turns.',
    body:`<h2>Three or four friends</h2>
    <p>Eight games have more than two seats. For one device, pick Pass &amp; play. For separate devices, choose Online and create a private room. Set the group size before sharing the invite. Treat the link like a spare seat ticket. Anyone with it could take a spot.</p>
    <p><strong>For a first round, try ${play('snakes-and-ladders')}.</strong> Everyone rolls once per turn. You need the exact distance to 100, so even the last player has a reason to watch. Ask each player which number would be worst before rolling. A snake can punish a small roll more than an overshoot.</p>
    <p><strong>For a table that likes a comeback, choose ${play('memory-match')}.</strong> A match buys another turn. The board has only eight pairs, so remembering other players’ misses can turn the last few cards into a long scoring run. Everyone can watch a shared screen.</p>
    <p><strong>For players who like a choice after a roll, play ${play('ludo')}.</strong> Opening several pawns makes more rolls useful. Captures can undo a long journey. Give this one more time if everyone wants to finish all four pawns.</p>
    <p><strong>For separate screens, pick ${play('crazy-eights')}.</strong> Each player has a private hand. With one phone, pass it before revealing the next hand. With separate devices each player can plan their next suit while the others play.</p>
    <p>For short turns, try ${play('coconut-bank')}. After each successful roll, everyone can argue over whether to keep going. For a quieter table, choose ${play('market-mix')}. Keep an eye on who needs a third matching fruit before you pass up a low-priced one.</p>
    <p>In ${play('island-rush')}, compare the value of an island with the routes it opens up. In ${play('last-lantern')}, try leaving four lanterns in a single row for the next person. In a duel you can force a win from there. With more players, someone else might get the final light.</p>
    <h2>Two players on one screen</h2>
    <p>If you like spotting patterns, connect two edges in ${play('hex-current')}, complete a square in ${play('pocket-squares')} or score several lines at once in ${play('gravity-trios')}. For a twist, switch to ${play('poison-line')}, where your own triple costs you the round.</p>
    <p>Try cutting off an escape in ${play('circuit-clash')} or ${play('knight-lock')}. For a close finish, compare the points you take with the options you leave in ${play('row-raiders')}, or keep the final move in mind as you flip tiles in ${play('crossfire')}.</p>
    <p>Try ${play('four-in-a-row')} if you want gravity to limit the choices. Switch to ${play('gomoku')} for a bigger search. You can place a stone on an open point without building a column underneath it. Both reward spotting threats that can win at either end.</p>
    <p>For a more tactical rematch, try ${play('checkers')} and look for forced jumps, or ${play('chess')} and compare which pieces defend a square before trading. If you prefer counting, choose ${play('reversi')} for corner control or ${play('dots-and-boxes')} to time a run of extra turns.</p>
    <h2>Two players who usually solve alone</h2>
    <p>For these two, use separate browsers and choose Online. In ${play('sudoku')} you share the puzzle and score for correct entries. A mistake costs the turn. In ${play('minesweeper')} you score for every safe square you uncover, including a whole opening from one pick. Hitting a mine ends the round.</p>
    <h2>When your friend cannot join right now</h2>
    <p>Try a <a href="/daily-run/">Daily Run</a> and send the challenge after you finish. Your friend can attempt the same lineup later. In a live room, keep the original tab open for reconnecting. Rooms last three hours. Quick chat works without sharing contact details.</p>`
  },
  {
    slug:'logic-puzzle-starters', game:'pattern', section:'Logic puzzles',
    title:'Three ways to start a blank logic puzzle',
    summary:'Learn overlap, counting and elimination in Pattern, Bridges and Light Up, then transfer each trick to another puzzle.',
    body:`<h2>Pattern · Compare the extremes</h2>
    <p>A row has eight cells and one run of six. Push the run all the way left, then all the way right. Any cell painted in both versions must belong to the run, even if you have no idea where it starts.</p>
    <figure class="overlap">${['11111100','00111111','00111100'].map((bits,i)=>
      `<div>${[...bits].map(bit=>`<span class="bit${bit}"></span>`).join('')}</div>`).join('')}
      <figcaption>Leftmost, rightmost, then the guaranteed overlap in lime. Cells 3 to 6 must be filled. The four outer cells are still undecided.</figcaption></figure>
    <p>In ${play('pattern')}, look down those four columns before returning to the row. A column can rule out one of the outer cells. The same idea works in ${play('rect')} if every possible rectangle for one clue covers a particular edge.</p>
    <h2>Bridges · Count capacity</h2>
    <p>Find a 6 with only three visible islands. Each direction can take two bridges and you need six. All three routes must be doubles. With a 5 in the same position, every route still needs one bridge but you can wait to decide which route gets only one.</p>
    <p>Look for that difference of one when you play ${play('bridges')}. In ${play('tracks')}, compare the row total with the number of cells still available. When both numbers agree you can mark every one of those cells as required before you know the shape of the track.</p>
    <h2>Light Up · Look for a missing source</h2>
    <p>In ${play('lightup')}, pinpoint a dark square near several walls. Follow each open direction until the next wall. Include the square itself. Cross off positions that would shine on an existing bulb or break a numbered clue. A single remaining position must contain a bulb.</p>
    <p>Now try ${play('tents')}. Instead of hunting empty spaces at random, pick a tree on the boundary and count its available neighbours. If only one is possible, you have found a tent.</p>
    <h2>A short practice run</h2>
    <p>Play one puzzle from each section. Stop after your first certain move. Before placing it, describe which alternative would break the rules. If you can only say that a move looks right, test the opposite choice on paper. Finding a contradiction gives you a reason you can use again.</p>`
  },
  {
    slug:'inside-daily-run', game:'sky-hop', section:'Behind PlayingMonkey',
    title:'How PlayingMonkey builds a one-minute challenge',
    summary:'Follow a Daily Run from the midnight game draw to a replay link, and learn why two friends can see different lineups.',
    body:`<h2>A race that does not need a lobby</h2>
    <p>A friend can play at breakfast and you can take a turn that evening. Both of you need a way to get the same three games without one player waiting in a room. Daily Run uses the date to make that work.</p>
    <p>When you open the page, the browser counts the days since the start of 1970 in UTC. It mixes that number into a starting value for a repeatable sequence of draws. Each draw removes a game from the pool of twelve. The second draw has eleven choices and the third has ten. You will never get a lineup with three copies of the same game.</p>
    <h2>What changes at midnight?</h2>
    <p>A fresh visit after midnight UTC uses the new day. In India that change happens at 5:30 in the morning. If you left the tab open overnight and a friend just opened the page, you may be looking at different draws. Reload to start from today’s lineup or use the same challenge link to keep yesterday’s.</p>
    <h2>Where the minute goes</h2>
    <p>Each round has a budget of twenty seconds. Lose your last heart eight seconds into the first game and the second begins early. You cannot spend those unused twelve seconds in the last round. Your score carries over, so staying alive gives you more chances to score.</p>
    <p>Imagine ${play('shadow-dash')} leads off. A low skim can add twenty points but a collision can cut the whole round short. On the first attempt, ignore risky scrolls and see how many gates you reach. On a replay, choose one gate to attack more aggressively and compare the result.</p>
    <h2>Make a challenge for two different strengths</h2>
    <p>Choose Build your own. Pick a game each, then agree on a third that neither of you plays much. Try ${play('gem-rush')} for planning, ${play('rooftop-hoops')} for timing and ${play('ramen-rush')} for reading a moving task. Send the finished challenge link so both players start with the same order.</p>
    <p>The shared pace is a friendly comparison. The browser records the score and it can be changed outside the game, so it is unsuitable for prizes or verified standings. For a live match with shared turns, choose a <a href="/guides/games-with-friends/">multiplayer game</a>.</p>`
  }
].map(a=>({...a,url:'/guides/'+a.slug+'/'}));

module.exports = {articles,sudoku};
