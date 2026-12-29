// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what the reader can write in Python, ten pages of one kind (Write.tsx): what to do, when it is good enough, three
 * hints, and where the same thing is in ROS 2. The exercises, their tests and COCO's own answers are the course's
 * (coco_lab/course/); only the words are here.
 */
import type { ReactNode } from 'react';
import type { Family } from '../studio/sandbox';
import { Shown } from './Chapter';

/** How the page shows what the code does: a search on the floor, a drive, or one of four drawings of a function's answers. */
export type Drawing = 'floor' | 'drive' | 'costs' | 'arrived' | 'sure' | 'copies';
export interface Task {
  exercise: string; family: Family; drawing: Drawing;
  /** which of the exercise's own trips shows best what is wrong with the file as it stands */
  trip?: number;
  text: ReactNode;
  /** the tests, by their kind in the course, in words */
  tests: Readonly<Record<string, string>>;
  hints: readonly [ReactNode, ReactNode, ReactNode];
  ros2: ReactNode;
}

const TRIP = 'It finds a path on every trip';
export const TASKS: Readonly<Record<string, Task>> = {
  'write-the-heuristic': {
    exercise: 'm1-heuristic', family: 'planning', drawing: 'floor',
    text: <>
      <p>A* always checks next the square that seems cheapest overall: what it cost to get there, plus a guess at the rest. That guess is yours to write, in <code>heuristic()</code>. The rest of the file is given, and changing it changes nothing.</p>
      <p>In the file the guess is 0. So A* knows nothing about the goal and checks squares in every direction, just as Dijkstra does. Run it and see.</p>
      <p>A step straight on costs 1, a diagonal one about 1.41. If there were no walls at all, what would the path to the goal cost at the very least? Never guess more than that, or A* may miss the cheapest path.</p>
    </>,
    tests: { success_all: TRIP, ratio_max: 'No path is longer than it has to be', sum_ratio_max: 'It checks at most 70% of the squares that it checks with a guess of 0' },
    hints: ['dx and dy are how many squares it is to the goal, across and up. How would you walk there if nothing stood in the way?', 'Go diagonally as long as you can. That is min(dx, dy) steps. The rest goes straight.', <>All together: <code>max(dx, dy) + (math.sqrt(2) - 1) * min(dx, dy)</code>. It is called the octile distance.</>],
    ros2: <p>A file like this one also runs in ROS 2, as Nav2’s planner. We tried it with A* in Gazebo, on 20 routes. Six of them begin or end on the Depot’s raised floor, which ROS 2’s flat map leaves out. On <Shown by="r2-export-60">the other 14</Shown> it found a path. COCO drove three of those, and reached the goal each time.</p>,
  },
  'implement-dijkstra': {
    exercise: 'm1-dijkstra', family: 'planning', drawing: 'floor',
    text: <>
      <p>You need three things: a queue that always hands out the cheapest square, a list of the cheapest cost found so far for each square, and for each square the one you came from.</p>
      <p>Then it goes round and round. Take the cheapest square out of the queue. If you have been there before, leave it. If not, look at its neighbours: is it cheaper to get there by way of this square? Then write down the new cost and where you came from, and put the neighbour in the queue. Stop when you take out the goal.</p>
      <p>Everything around that loop is already there. A square near a wall costs more, so the queue has to go by cost, and not by who came first.</p>
    </>,
    tests: { success_all: TRIP, ratio_max: 'None of them could be cheaper' },
    hints: [<><code>heapq.heappop(heap)</code> hands you the cheapest entry, a cost and its square.</>, <>Skip a square that is already in <code>done</code>. Otherwise put it there, and for each neighbour work out <code>gc + step_cost(costmap, nxt, length)</code>. Keep it only if it is less than <code>best.get(nxt, math.inf)</code>.</>,
      <>Inside the loop for the neighbours: <code>best[nxt] = ng</code>, then <code>parent[nxt] = cell</code>, then <code>heapq.heappush(heap, (ng, nxt))</code>.</>],
    ros2: <p>Nav2’s usual planner, NavFn, <Shown by="navfn-default">does just this</Shown> unless you ask it for A*. We compared our own searches with another of Nav2’s planners on COCO’s real map, and both came to <Shown by="smac-agrees">exactly the same cost</Shown>.</p>,
  },
  'benchmark-a-planner': {
    exercise: 'm1-bench', family: 'planning', drawing: 'floor',
    text: <>
      <p>This file is nearly empty. Write whatever you like, as long as it finds a path: Dijkstra, A*, or something nobody has thought of yet. As it stands, it draws a straight line to the goal, through every wall.</p>
      <p>One good trip proves nothing. So your planner gets six trips that you can see, and six that you can’t. Those depend on your file: change one letter, and they are different ones. Nobody can learn them by heart.</p>
    </>,
    tests: { success_rate_min: TRIP, median_ratio_max: 'Its usual path is at most 5% longer than the one A* finds' },
    hints: ['A straight line hits something on most trips. You need a real search.', 'Any search over the squares will do. Keep out of every square that costs 253 or more.', <>The planner from “Dijkstra’s algorithm” in this chapter works here too. Paste it in, and then change one thing at a time.</>],
    ros2: <>
      <p>Is your planner good? Then put it <a href={`${import.meta.env.BASE_URL}?view=workbench&tab=leaderboard`}>on the leaderboard</a>. A program checks every entry on trips that nobody has seen.</p>
      <p>A short path is not everything, though. The first entry there finds shorter paths than A*. In Gazebo we let COCO <Shown by="theta-stack">drive five routes with it, and it finished none</Shown>. Two of those routes begin or end on a floor that ROS 2’s map leaves out. On the other three its paths led right past something, and that is probably why.</p>
    </>,
  },
  'write-inflation': {
    exercise: 'm2-inflation', family: 'planning', drawing: 'costs',
    text: <>
      <p>Nav2 gives every square near a wall a cost. It depends only on how far away the wall is, and there are four cases:</p>
      <dl className="write-cases"><dt>The wall itself</dt><dd>254</dd><dt>Not farther than COCO’s radius</dt><dd>253</dd><dt>Farther than the soft edge reaches</dt><dd>0</dd><dt>In between</dt><dd>252 · e<sup>−k · (distance − radius)</sup></dd></dl>
      <p>253 means: no wall, but COCO’s middle can’t be there, or its body would hit it. And one detail counts. Nav2 keeps the cost in a single byte and cuts off whatever comes after the point. 152.84 becomes 152, not 153.</p>
    </>,
    tests: { function_cases: 'Every cost is exactly Nav2’s' },
    hints: ['Go through the four cases one after another, the wall first.', <>e to the power of x is <code>math.exp(x)</code>, and <code>int(…)</code> cuts off what comes after the point.</>, <>The last case: <code>int(252 * math.exp(-cost_scaling_factor * (distance - robot_radius)))</code></>],
    ros2: <p>In Nav2 this is the function computeCost of the inflation layer. COCO’s model uses <Shown by="inflation-formula">the same formula</Shown>, cut off in the same way.</p>,
  },
  'keep-out': {
    exercise: 'm3-nogo', family: 'planning', drawing: 'floor',
    text: <>
      <p>Sometimes a part of the floor is closed, and nothing stands there. The laser can’t see that. Someone has to tell the planner.</p>
      <p>Here the zone is a rectangle: left, bottom, right, top, in metres. Before every step the planner already asks whether the square lies inside. You write the answer. As it stands, the answer is always no, and COCO drives straight through.</p>
      <p>The edge belongs to the zone.</p>
    </>,
    tests: { zone_avoid: 'No square of the path lies in the zone', ratio_max: 'The path round it is at most 5% longer than it has to be' },
    hints: ['A point is inside when it is inside both ways, from left to right and from bottom to top.', <>From left to right that is <code>zone[0] &lt;= x &lt;= zone[2]</code>.</>, <><code>return zone[0] &lt;= x &lt;= zone[2] and zone[1] &lt;= y &lt;= zone[3]</code></>],
    ros2: <p>Nav2 does this without touching any planner. You paint the closed areas on a map of their own, a keepout mask, and Nav2 <Shown by="keepout-source">adds them to the costmap</Shown>. Then every planner keeps out of them.</p>,
  },
  'choose-lookahead': {
    exercise: 'm4-lookahead', family: 'control', drawing: 'drive', trip: 1,
    text: <>
      <p>COCO aims at a point on its path, a fixed distance ahead. In the file that is 2 metres. Run it and watch the point when COCO comes to a corner.</p>
      <p>Change that one number, <code>LOOKAHEAD</code>, so that COCO reaches every goal and never touches anything.</p>
    </>,
    tests: { success_all: 'It reaches every goal', metric_max: 'It touches nothing', metric_min: 'Its body stays out of the walls' },
    hints: ['2 metres is longer than most of the straight pieces here. When COCO is still before the corner, the point is already round it.', 'The distance should be shorter than what is left between the corner and the next wall.', 'Something between 0.3 and 0.6 works.'],
    ros2: <p>Nav2’s Regulated Pure Pursuit aims <Shown by="rpp-lookahead">60 centimetres ahead</Shown> unless you change it. It can also look farther when it drives faster: from 30 to 90 centimetres.</p>,
  },
  'goal-tolerance': {
    exercise: 'm4-goal', family: 'planning', drawing: 'arrived',
    text: <>
      <p>No robot ever stops exactly on its goal. So Nav2 says that it has arrived when two things are true: it is no more than 25 centimetres away, and it faces the right way, give or take 0.25 radians. That is about 14 degrees.</p>
      <p>There are two traps. The edge counts: exactly 25 centimetres is close enough. And angles go round in a circle. 3.1 and −3.1 look far apart, but they are only 0.08 radians from each other. The function <code>angle_diff()</code> in the file knows that.</p>
    </>,
    tests: { function_cases: 'It says the same as Nav2, wherever COCO stands' },
    hints: ['Two tests, and both must hold: the distance and the direction.', <>How far away it is: <code>dx * dx + dy * dy</code>, compared with <code>xy_tolerance ** 2</code>. That saves you the square root.</>, <>The direction: <code>abs(angle_diff(pose[2], goal[2])) &lt;= yaw_tolerance</code></>],
    ros2: <p>In Nav2 this is the <Shown by="goal-checker">SimpleGoalChecker</Shown>, and both limits are 0.25 there too, unless you change them.</p>,
  },
  resampling: {
    exercise: 'm5-resample', family: 'localisation', drawing: 'copies',
    text: <>
      <p>After a scan, every guess has a weight: how well the scan fits there. Now make a new set of guesses, just as many, by copying the old ones. Out of 100, a guess with a weight of 0.3 gets about 30 copies. One with a weight of 0 gets none.</p>
      <p>You could draw lots 100 times. There is a neater way that needs a single random number. Lay the weights end to end on a line from 0 to 1, begin somewhere in the first hundredth, and walk along in steps of one hundredth. Wherever you step, copy that guess.</p>
      <p>Take your random numbers from <code>rng.random()</code>, so that the same run can be repeated.</p>
    </>,
    tests: { resample: 'As many guesses as before, each about as often as its weight says' },
    hints: [<>Lay the weights end to end: the first guess owns the piece from 0 to <code>weights[0]</code>, the second the piece after that, and so on.</>, <>With <code>n = len(particles)</code>, begin at <code>r = rng.random() / n</code>. The next places are <code>r + 1/n</code>, <code>r + 2/n</code> and so on.</>,
      <>Keep adding weights up while the sum is still smaller than your place: <code>while u &gt; c and i &lt; n - 1: i += 1; c += weights[i]</code>. Then copy <code>particles[i]</code>.</>],
    ros2: <p>AMCL copies its good guesses too, after some of its scans. But it draws lots for every copy, and it changes how many guesses there are. Our own filter, whose file you can open in Research, has also run in Gazebo in AMCL’s place. We tried both on 20 drives. Five of them begin or end on a floor that ROS 2’s map leaves out. On <Shown by="r3-loc-gap">the other 15</Shown> COCO reached the goal with either.</p>,
  },
  'log-odds': {
    exercise: 'm6-logodds', family: 'planning', drawing: 'sure',
    text: <>
      <p>For each square of its map, COCO keeps a number that says how sure it is. 0 means no idea. More than 0: probably a wall. Less: probably free floor.</p>
      <p>A beam that ends in the square adds 0.85. One that passes through takes away 0.4. And after every beam the number is held between −4 and 4. So even a wall that COCO has seen a thousand times can still turn out to have been moved.</p>
      <p>After every beam, not once at the end: that is not the same.</p>
    </>,
    tests: { function_cases: 'It ends with the same number as COCO’s own map' },
    hints: ['Go through the beams one by one.', <>True means that the beam ended here, so add <code>L_OCC</code>. False means that it passed through: add <code>L_FREE</code>, which is already negative.</>, <>Still inside the loop: <code>l = max(L_MIN, min(L_MAX, l))</code></>],
    ros2: <p>These are the numbers of <Shown by="occgrid-params">COCO’s map in the browser</Shown>. In ROS 2, COCO draws its map with slam_toolbox, which counts instead: how many of the beams that reached a square ended there. When Nav2 saves a finished map, it keeps only three kinds of squares: wall, free, and not known. Everything above 65% becomes a wall, and everything below 25% free floor.</p>,
  },
  'export-a-node': {
    exercise: 'm10-export', family: 'planning', drawing: 'floor',
    text: <>
      <p>The file you write here gets its map just as a planner in ROS 2 does: as a Costmap message. That is why it can run there too, without changing a letter.</p>
      <p>We put a ROS 2 program around it. That one listens to the real topics, calls your function, and sends out what it returns. Take A* as it stands here, or put in a planner of your own. When it passes, you can download the package.</p>
      <p>What changes is the world. In Gazebo there is physics and real time, and nothing waits for your function.</p>
    </>,
    tests: { success_all: 'It works here', exports: 'It becomes a ROS 2 package' },
    hints: ['A* passes just as it is.', 'A file that fails here will fail in ROS 2 as well. So make it work here first.', 'In the package there is a README. It says how to build it with colcon and how to start it with Nav2.'],
    ros2: <p>We let A* run like that in Gazebo, on 20 routes. Six of them begin or end on the Depot’s raised floor, which ROS 2’s flat map leaves out. On <Shown by="r2-export-60">the other 14</Shown> it found a path. COCO drove three of those, and reached the goal each time. In a later test the same program found a path on <Shown by="r3-planning-gap">all 62 routes</Shown> that the map has, here and in ROS 2.</p>,
  },
};
