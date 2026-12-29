# For researchers

**[Research](https://gauthamcodes.github.io/coco-labs/research/)** begins with seven questions and their answers. Each answer shows what two methods did on the same routes,
how often each one did better, how sure that is, and every run behind it. Below the questions are two tools: **Test your own method** and **Compare two methods**.
Everything else is linked from the answers, and **Help → All pages** lists it.

## Ask your own question

1. Press **change something and run your own version** under any answer, or open
   [Set up an experiment](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=experiments). Choose the kind (finding a route, following it, knowing where COCO is, the whole job, a fleet), the methods and
   the routes.
2. Press **Run the experiment**. Your browser does all the runs, on several of its processors at once.
3. Read the answer: how often each method succeeded with a 95 % interval, the median and the middle half, and whether the difference is more
   than luck. Every run is listed, the failed ones too, and **Replay** shows any of them.
4. **Copy link**. Whoever opens it runs the same experiment and is told whether every number is the same.

![An experiment's answer](img/experiment.jpg)

[More about experiments](experiments.md)

## The fixed sets of routes, and the leaderboard

- The **[leaderboard](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=leaderboard)** shows how every method did on the same fixed routes. An entry says how it is checked again: every run with each change, or
  some of them with each change and all of them every week.
- **See the routes on the map**, on the leaderboard, opens the fixed sets. Each has a datasheet: how hard it is, what it is for, where it comes
  from. A set never changes. More routes like them are drawn afresh when somebody sends in a method, so that nobody can practise on them.
- **[The browser model against ROS 2](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=gap)** puts the same routes side by side, in the model and in Gazebo.
- To send in a method, [write it](algorithm-api.md) and follow [CONTRIBUTING](../../leaderboard/CONTRIBUTING.md).

## Use the data

**[Download the data](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=datasets)** has every result and recording as a file, with a notebook that computes the summary again from the runs. How to cite COCO Lab is
[on the About page](https://gauthamcodes.github.io/coco-labs/about/#cite).
