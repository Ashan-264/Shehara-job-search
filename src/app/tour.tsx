"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  List,
  X,
  CalendarDays,
  ClipboardCheck,
  FileText,
  CheckCircle2,
  CircleHelp,
} from "lucide-react";
import { tourTopics, type TourState, type Topic } from "../lib/tour";
import "./tour.css";

function PlanningMap() {
  return (
    <svg
      className="tour-map"
      aria-hidden="true"
      viewBox="0 0 600 180"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern
          id="tour-blocks"
          width="130"
          height="92"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-18)"
        >
          <rect width="130" height="92" fill="#faf6e9" />
          <g fill="#eee5ce">
            <rect x="3" y="3" width="66" height="37" rx="3" />
            <rect x="75" y="3" width="52" height="37" rx="3" />
            <rect x="3" y="46" width="45" height="43" rx="3" />
            <rect x="53" y="46" width="74" height="43" rx="3" />
          </g>
          <path
            stroke="#e1d4b7"
            fill="none"
            strokeWidth="9"
            d="M13 30V13H29 M40 14H59V29H48 M85 16H116 M85 29H101 M13 55H23V80H13 M35 53V81 M64 57H74V77H117V57H89"
          />
        </pattern>
        <g id="tour-tree">
          <circle r="5" fill="#93af81" />
          <circle cy="-1.8" cx="-1.5" r="4.5" fill="#679777" />
          <circle cy="-3.5" cx="-3" r="2" fill="#82a47a" />
        </g>
      </defs>
      <rect width="600" height="180" fill="url(#tour-blocks)" />
      <path
        fill="#c9dcaf"
        d="M-5 34L122 -8L140 43L51 73L61 103L-5 123ZM444 188L413 90L566 41L609 130V192ZM206 177L195 145L285 115L310 185Z"
      />
      <path
        stroke="#fffaf0"
        strokeWidth="8"
        fill="none"
        d="M-8 40Q102 210 280 117T610 80M387 -10L450 190M55 190L114 -10"
      />
      <path
        fill="none"
        stroke="#98cecb"
        strokeWidth="36"
        d="M161 -20C249 12 178 98 264 90S354 117 398 202"
      />
      <path
        fill="none"
        stroke="#c0e2dd"
        strokeWidth="2"
        d="M160 -10C233 13 176 109 264 100S354 123 387 205"
      />
      <path
        fill="none"
        stroke="#fffaf0"
        strokeWidth="12"
        d="M-5 144L348 29L463 -8M325 193L388 90"
      />
      <g>
        {[
          [16, 45],
          [23, 53],
          [34, 44],
          [42, 58],
          [53, 47],
          [86, 34],
          [115, 22],
          [118, 32],
          [210, 159],
          [218, 164],
          [228, 154],
          [271, 143],
          [277, 157],
          [451, 148],
          [465, 140],
          [457, 143],
          [502, 121],
          [519, 127],
          [525, 106],
          [548, 85],
          [554, 95],
          [558, 86],
          [578, 124],
          [571, 140],
        ].map(([x, y]) => (
          <use key={x} x={x} y={y} href="#tour-tree" />
        ))}
      </g>
      <path
        fill="none"
        stroke="#235e50"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="4 7"
        d="M163 135L148 94L268 55L282 98L337 80L354 127L459 93"
      />
      <g fill="white" stroke="#235e50" strokeWidth="3">
        <circle cx="163" cy="135" r="7" />
        <circle cx="268" cy="55" r="5" />
        <circle cx="354" cy="127" r="5" />
      </g>
      <ellipse fill="#1a4b3b" opacity=".17" cx="459" cy="93" rx="19" ry="5" />
      <path
        fill="#d7623d"
        stroke="#fffaf0"
        strokeWidth="3"
        d="M459 93S432 63 432 47a27 27 0 1 1 54 0Q486 63 459 93Z"
      />
      <path
        fill="none"
        stroke="white"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M449 47L456 54L470 40"
      />
    </svg>
  );
}

// All examples are isolated from the workspace and its action API.
const examples = {
  feed: {
    icon: Bookmark,
    label: "Graduate Town Planner",
    hint: "“Visa sponsorship available”",
    action: "Bookmark",
    result: "Saved",
    feedback: "Find this role under Saved.",
  },
  draft: {
    icon: FileText,
    label: "Cover letter",
    hint: "“I have good research skills.”",
    action: "See revision",
    result: "Original",
    feedback: "“I mapped walking routes to identify gaps in access to parks.”",
  },
  track: {
    icon: ClipboardCheck,
    label: "Town Planner",
    hint: "Stage · Submitted",
    action: "Move to interview",
    result: "Undo",
    feedback: "Stage · Interview",
  },
  network: {
    icon: CalendarDays,
    label: "Planners’ breakfast",
    hint: "Melbourne · In person",
    action: "Save event",
    result: "Saved",
    feedback: "Saved. Register with the organiser next.",
  },
};

function Example({
  example,
}: {
  example: (typeof examples)[keyof typeof examples];
}) {
  const [tried, setTried] = useState(false);
  const Icon = example.icon;
  return (
    <div className="tour-example">
      <div>
        <small>Practice example</small>
        <strong>{example.label}</strong>
        <span aria-live="polite">
          {tried ? example.feedback : example.hint}
        </span>
      </div>
      <button onClick={() => setTried(!tried)}>
        {tried ? <Check /> : <Icon />}
        {tried ? example.result : example.action}
      </button>
    </div>
  );
}

export function WorkspaceTour({
  s,
  onClose,
}: {
  s: TourState;
  onClose: (destination?: Topic["destination"]) => void;
}) {
  const topics = tourTopics(s);
  // Identify topics by name so live permission updates cannot redirect an open step.
  const [current, select] = useState("");
  const [indexOpen, setIndexOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const index = topics.findIndex((t) => t.id === current);
  const topic = topics[index];
  const example = examples[topic?.id as keyof typeof examples];
  const last = index === topics.length - 1;

  function move(delta: number) {
    if (delta === 1 && last) return onClose();
    select(topics[index + delta]?.id ?? "");
  }

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    dialog.current?.querySelector(".tour-content")?.scrollTo(0, 0);
  }, [indexOpen, index]);

  return (
    <dialog
      className="tour"
      ref={dialog}
      aria-labelledby="tour-title"
      onCancel={(e) => {
        e.preventDefault();
        if (indexOpen) setIndexOpen(false);
        else onClose();
      }}
      onKeyDown={(e) => {
        if (indexOpen || e.metaKey || e.altKey || e.ctrlKey) return;
        if (e.key === "ArrowLeft" && topic) move(-1);
        if (e.key === "ArrowRight" && !last) move(1);
      }}
    >
      <div className="tour-bar">
        <strong>
          <BookOpen />
          Workspace tour
        </strong>
        <button
          className="tour-topics"
          aria-expanded={indexOpen}
          onClick={() => setIndexOpen(!indexOpen)}
        >
          {indexOpen ? <ArrowLeft /> : <List />}
          {indexOpen ? "Return" : "Topics"}
        </button>
        <button
          className="icon"
          aria-label="Close tour"
          onClick={() => onClose()}
        >
          <X />
        </button>
      </div>
      <div className="tour-content">
        {indexOpen ? (
          <div className="tour-copy">
            <h2 tabIndex={-1} ref={heading} id="tour-title">
              Choose a topic
            </h2>
            <div className="tour-index">
              {topics.map((t, i) => (
                <button
                  key={t.id}
                  aria-current={current === t.id ? "step" : undefined}
                  onClick={() => {
                    select(t.id);
                    setIndexOpen(false);
                  }}
                >
                  <span>{i + 1}</span>
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        ) : !topic ? (
          <>
            <PlanningMap />
            <div className="tour-copy">
              <small>{topics.length} topics · Self-paced</small>
              <h2 tabIndex={-1} ref={heading} id="tour-title">
                Welcome to Fieldwork
              </h2>
              <p>
                Find Australian town planning jobs, check sponsorship, tailor
                each application and track interviews.
              </p>
              <p>
                Try the examples safely here. They won’t change your workspace
                or send anything. Use the <CircleHelp aria-label="help" />{" "}
                button to replay the tour anytime.
              </p>
            </div>
          </>
        ) : (
          <div className="tour-copy">
            <div className="tour-progress">
              <small>
                {index + 1} of {topics.length} · {topic.name}
              </small>
              <progress
                aria-label="Tour progress"
                value={index + 1}
                max={topics.length}
              />
            </div>
            <h2 ref={heading} tabIndex={-1} id="tour-title">
              {topic.title}
            </h2>
            <ol>
              {topic.steps.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
            {example && <Example key={topic.id} example={example} />}
            <button className="link" onClick={() => onClose(topic.destination)}>
              Open {topic.id === "submit" ? "Review queue" : topic.name}{" "}
              <ArrowUpRight />
            </button>
          </div>
        )}
      </div>
      <div className="tour-footer">
        {indexOpen ? (
          <>
            <button
              className="subtle"
              onClick={() => {
                select("");
                setIndexOpen(false);
              }}
            >
              Start over
            </button>
            <button onClick={() => setIndexOpen(false)}>Return to tour</button>
          </>
        ) : (
          <>
            {topic ? (
              <button className="subtle" onClick={() => move(-1)}>
                <ArrowLeft />
                Back
              </button>
            ) : (
              <button className="subtle" onClick={() => onClose()}>
                Skip tour
              </button>
            )}
            <button className="primary" onClick={() => move(1)}>
              {last ? "Finish tour" : topic ? "Next" : "Start tour"}
              {last ? <CheckCircle2 /> : <ArrowRight />}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
