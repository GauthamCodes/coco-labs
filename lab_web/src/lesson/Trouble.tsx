// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: where a picture is missing, the page says so in its place and offers to try again. */
export function Trouble({ says, again, shape }: { says: string; again?: () => void; shape: string }) {
  return <div className="lesson-lost cl-live" role="alert" style={{ aspectRatio: shape }}><p>{says}</p>{again && <button type="button" className="cl-btn cl-btn--line" onClick={again}>Try again</button>}</div>;
}
