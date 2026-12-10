// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { entryRoute } from '../publicPages';
import { ModeNav } from '../ui/ModeNav';
import { ConceptFeedback } from './ConceptFeedback';
import { CONCEPTS } from './content';
import type { Concept } from './model';
import { LocalisationPlayground, MotionPlayground, PlanningPlayground, SensingPlayground } from './Playground';
import { ControlPlayground, MapsPlayground } from './MorePlaygrounds';
import { DynamicPlayground, ExplorationPlayground, GraspingPlayground, MultirobotPlayground } from './AppliedPlaygrounds';
import { RosGuide } from './RosGuide';
import '../workbench/workbench.css';
import './concepts.css';

const BASE = import.meta.env.BASE_URL;
const PLAYGROUNDS = {
  motion: MotionPlayground, sensing: SensingPlayground, planning: PlanningPlayground, localisation: LocalisationPlayground,
  maps: MapsPlayground, control: ControlPlayground, exploration: ExplorationPlayground,
  grasping: GraspingPlayground, dynamic: DynamicPlayground, multirobot: MultirobotPlayground,
};

export function ConceptsApp() {
  const topic = entryRoute(window.location).get('topic') ?? '';
  const Playground = Object.hasOwn(PLAYGROUNDS, topic) ? PLAYGROUNDS[topic as Concept] : null;
  return <main className="wb concepts">
    <ModeNav current="concepts" evidence="MODEL" />
    {Playground ? <Playground /> : topic === 'ros2' ? <RosGuide /> : <>
      <header className="concepts-lead">
        <h1>Explore robotics concepts</h1>
        <p>Pick a question, change one thing and see what the robot does.</p>
      </header>
      {topic && <p role="status">That playground is unavailable. Pick a question below.</p>}
      <ul className="concept-grid">{Object.entries(CONCEPTS).map(([id, concept]) => <li key={id}>
        <a href={`${BASE}?view=concepts&topic=${id}`}>
          <span>{concept.area}</span><strong>{concept.title}</strong>
        </a>
      </li>)}</ul>
    </>}
    {(Playground || topic === 'ros2') && <ConceptFeedback topic={topic} />}
  </main>;
}
