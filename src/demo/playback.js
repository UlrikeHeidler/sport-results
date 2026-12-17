/**
 * Moves the demo clock. The app keeps finished games cached, so going back in time from a finished
 * game needs a fresh page load (the clock position is saved first, so the reload resumes there).
 * Otherwise a visibility event nudges the app to poll right away instead of at its next interval.
 */
export const seekDemo = (clock, ms) => {
  const wasFinished = clock.isFinished();
  clock.seek(ms);
  if (wasFinished && !clock.isFinished()) {
    location.reload();
    return;
  }
  document.dispatchEvent(new Event('visibilitychange'));
};
