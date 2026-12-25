// named examples for "Show me" buttons in the guide tabs. none exist yet.
//
// an example is a function of the app controls that main.js passes in:
//   EXAMPLES['deep-propofol'] = ({ sim, waves, casePanel, chooseState, setMode }) => { ... }
// and any button with data-example="deep-propofol" runs it.
export const EXAMPLES = {};

/**
 * build the function a "Show me" button calls.
 * an unknown name returns false and leaves the current tab alone.
 * @param {() => void} openSimulator  switch to the Simulator tab
 * @param {object} controls           handed to the example
 */
export function createShowExample(openSimulator, controls, examples = EXAMPLES) {
  return (name) => {
    if (!Object.hasOwn(examples, name)) {
      console.warn(`no example named "${name}"`);
      return false;
    }
    openSimulator();
    examples[name](controls);
    return true;
  };
}
