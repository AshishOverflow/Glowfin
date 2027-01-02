// Run with npm test from frontend/ (Node 22+).
import assert from "node:assert/strict";
import test from "node:test";
import { copyText } from "../src/lib/utils.ts";

/** Stand in for the parts of a browser copyText uses, and record what happens to them. */
function fakeBrowser(t, { clipboard, execCommand }) {
  const seen = { copied: null, areas: 0, focused: "button" };
  const button = { focus: () => (seen.focused = "button") };
  const area = {
    style: {},
    select: () => (seen.focused = "area"),
    setSelectionRange: (start, end) => (seen.selected = [start, end]),
    remove: () => {
      seen.areas -= 1;
      seen.focused = "body";
    },
  };
  const fakes = {
    navigator: { clipboard },
    document: {
      activeElement: button,
      body: { append: () => (seen.areas += 1) },
      createElement: () => area,
      execCommand: (command) => {
        assert.equal(command, "copy");
        assert.equal(seen.focused, "area");
        const ok = execCommand();
        if (ok) seen.copied = area.value;
        return ok;
      },
    },
  };
  for (const [name, value] of Object.entries(fakes)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else delete globalThis[name];
    });
  }
  return seen;
}

const refuses = { writeText: () => Promise.reject(new Error("NotAllowedError")) };

test("the browser's clipboard is used when there is one", async (t) => {
  let written = null;
  const clipboard = { writeText: async (text) => void (written = text) };
  const seen = fakeBrowser(t, { clipboard, execCommand: () => assert.fail("not needed") });
  assert.equal(await copyText("graph TD"), true);
  assert.equal(written, "graph TD");
  assert.equal(seen.focused, "button");
});

test("a missing or refusing clipboard falls back to selecting the text", async (t) => {
  for (const clipboard of [undefined, refuses]) {
    const seen = fakeBrowser(t, { clipboard, execCommand: () => true });
    assert.equal(await copyText("graph TD"), true);
    assert.deepEqual(seen, {
      copied: "graph TD",
      areas: 0,
      focused: "button",
      selected: [0, 8],
    });
  }
});

test("when both ways fail it says so, and still cleans up and returns the focus", async (t) => {
  const throws = () => {
    throw new Error("not supported");
  };
  for (const execCommand of [() => false, throws]) {
    const seen = fakeBrowser(t, { clipboard: undefined, execCommand });
    assert.equal(await copyText("graph TD"), false);
    assert.deepEqual(seen, { copied: null, areas: 0, focused: "button", selected: [0, 8] });
  }
});

test("the fallback leaves the focus alone when the user has moved on", async (t) => {
  const execCommand = () => assert.fail("must not take the focus");
  const seen = fakeBrowser(t, { clipboard: undefined, execCommand });
  const pressedEarlier = {}; // the copy button; something else has the focus by now
  assert.equal(await copyText("graph TD", pressedEarlier), false);
  assert.deepEqual(seen, { copied: null, areas: 0, focused: "button" });
});

test("the browser's clipboard still works when the user has moved on", async (t) => {
  let written = null;
  const clipboard = { writeText: async (text) => void (written = text) };
  fakeBrowser(t, { clipboard, execCommand: () => assert.fail("not needed") });
  assert.equal(await copyText("graph TD", {}), true);
  assert.equal(written, "graph TD");
});
