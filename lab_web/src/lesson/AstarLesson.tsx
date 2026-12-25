// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 5, "Two ways to find a path": two recorded searches, whose end answers the question, why one of them
 * checks less, an exercise in COCO's model, a room of the reader's own, and the same two searches in ROS 2.
 */
import { SearchRace } from '../design/SearchRace';
import { Bolder } from './Bolder';
import { ByHand, HAND } from './ByHand';
import { Band, Chapter, End, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { ANSWER, BETTER, GUESS, LESSON, OPTIONS, PICTURE, RACE, RUNS, SQUARES } from './content';
import { DrawWalls } from './DrawWalls';
import { NextFigure, WhyFigure } from './Floor';
import { experimentHref } from './research';

const N = (n: number) => n.toLocaleString('en-US');

function Watch() {
  const { end } = useChapter();
  return <Band id="watch" lead="Both searches start together and check one square per turn." foot={<>
    <Told before="The orange path appears when a search reaches the goal.">Two different paths, the same cost.</Told>
    <div>
      <p>Here A* took {RACE.seconds[0]} seconds and Dijkstra {RACE.seconds[1]}. COCO’s computer normally plans again every second while it drives, so a quick search matters.</p>
      <p className="lesson-source">Both are <Shown file={RUNS}>recorded runs</Shown> in the Gazebo simulator: COCO’s computer searched once, and COCO drove that path to the goal.</p>
    </div>
  </>}><SearchRace seconds={12} costs onEnd={end} /></Band>;
}

export default function AstarLesson({ at }: { at?: string | null }) {
  const [, wrongWay] = SQUARES;
  return <Chapter id={LESSON} at={at} on="Watch both"
    picture={{ alt: 'COCO on a floor divided into small squares. Those around it are blue and carry numbers, from 2 beside its wheels to 9 at the edge of the blue area.',
      caption: <>COCO at the start. Each number is what it costs to get to that square. Dijkstra checks the lowest first, and here it has checked everything up to {PICTURE.reach}.</> }}
    ask={{ title: 'Which of the two finds the cheaper path?', text: 'A path’s cost is its length in squares, plus extra for squares close to a wall.', options: OPTIONS, answer: ANSWER }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>Dijkstra’s algorithm gives each square one number, <i>g</i>: what it cost to get there from the start. It checks the square with the smallest <i>g</i> next, so the search spreads like a ripple, away from the goal as much as towards it.</p>
          <p>A* adds a second number, <i>h</i>: its guess of what is left. Here that is the straight line to the goal, as if nothing stood in the way. It checks the square with the smallest <i>g + h</i> next.</p>
          <WhyFigure />
          <p>So A* never comes to the lower square in the drawing, two metres from the start in the wrong direction. Any path through it costs at least {(wrongWay.g + wrongWay.h).toFixed(1)}, and the whole path to the goal costs {Math.round(RACE.cost)}. Dijkstra doesn’t know where the goal is, so it checks that square too.</p>
          <p>The guess is <Shown file={GUESS}>never too high</Shown>, because no path is shorter than the straight line. That is why A* can leave those squares out and still find the cheapest path.</p>
          <p className="lesson-source">We <Shown by="astar-equals-dijkstra">test this</Shown> on 1,000 random maps: the two costs are the same on every one.</p>
        </Part>

        <Part id="hand">
          <p>All of that is one small rule, and you can follow it yourself. Here is a room of {HAND.columns} by {HAND.rows} squares with a dead end in it, and what the A* of COCO’s browser model did there, square by square.</p>
          <p><b>Your task: do what A* does until you stand on the ring.</b> Always check the square with the smallest number.</p>
          <ByHand />
        </Part>

        <Part id="bolder">
          <p>What if A* trusted its guess more? Multiply the guess by a number <i>w</i>, and check the square with the smallest <i>g + w × h</i> next. With <i>w</i>&nbsp;=&nbsp;1 that is plain A*. A larger <i>w</i> heads for the goal harder and checks fewer squares, but its path can cost more. How much more? Never over <i>w</i> times the cheapest. That is proven, and it held in <Shown by="bounds">our tests</Shown> on random maps. This is called weighted A*.</p>
          <p>Here are three trips across the Depot, COCO’s warehouse.</p>
          <p><b>Your task: find a <i>w</i> that checks at most half the squares plain A* checks, with no path more than 10% longer.</b> Then test it on four more trips that you can’t see, to make sure it was not luck.</p>
          <Bolder />
        </Part>

        <Part id="draw">
          <p>A* and Dijkstra are not the only ones. Breadth-first search takes the fewest steps, and a diagonal step counts as one although it is longer. Theta* need not go from square to square: it may cut across them. RRT has no squares at all. It picks random points and grows a tree towards them, and its path is rarely the shortest.</p>
          <p>Build something that is hard for one and easy for another.</p>
          <DrawWalls />
          <p>One room says little. <a href={experimentHref('planners')} data-testid="in-research">Send six methods on five trips through the Depot</a>, in Research, and compare them there.</p>
        </Part>

        <Part id="ros2">
          <p>Many robots are built with ROS 2, free software that connects a robot’s sensors, motors and programs. One part of it, Nav2, plans the route and drives it. Going by <Shown by="navfn-default">its source code</Shown>, one of its planners runs Dijkstra unless you switch A* on. Another, the one COCO uses, runs A*.</p>
          <p>We gave our searches and COCO’s planner the same 50 trips, on a map recorded in Gazebo. <Shown by="real-stack-50">On all 50</Shown>, our A* and our Dijkstra cost the same. COCO’s planner ended on the goal square in 36 of them, and <Shown by="smac-agrees">every one of those</Shown> cost exactly what ours did. In the other 14 it stopped a square or two early.</p>
        </Part>

        <End>
          <h2 id="lesson-next">Next, write your own guess</h2>
          <p>The straight line is a safe guess, but not the best one. COCO’s path goes from square to square, straight or diagonally, so it is nearly always longer than the line. A guess that knows this checks {N(BETTER)} squares on the trip above instead of {N(RACE.astar)}, for a path that costs the same.</p>
          <p>You can write that guess in a few lines of Python, and try it on trips you can’t see.</p>
          <NextFigure />
        </End>
      </Parts>
    </>}>
    <p>Before COCO moves, its computer looks for a route. It lays a grid over the floor, in squares of 5&nbsp;cm, and checks one square after another until it reaches the goal.</p>
    <p>Dijkstra’s algorithm (say “dike-stra”) always picks the square that is cheapest to reach from the start. A* (say “A&nbsp;star”) also guesses how far each square still is from the goal, and picks the most promising one.</p>
  </Chapter>;
}
