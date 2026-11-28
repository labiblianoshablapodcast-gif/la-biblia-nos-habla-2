import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Exercise component callbacks without a browser or real audio/network requests.
function mount(path, props, speech = {}) {
  const slots = [], effects = [], cleanups = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const slot = cursor++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], value => { slots[slot] = value; }];
    },
    useRef(initial) {
      const slot = cursor++;
      return slots[slot] ??= {current: initial};
    },
    useEffect(callback, deps) {
      const slot = cursor++, previous = slots[slot];
      if (!previous || deps.some((dep, i) => dep !== previous[i])) effects.push(callback);
      slots[slot] = deps;
    },
  };
  const jsx = (type, props) => ({type, props});
  const exports = {};
  const source = ts.transpileModule(read(path), {
    compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS},
  }).outputText;
  vm.runInNewContext(source, {
    exports,
    require(name) {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return {jsx, jsxs: jsx, Fragment: 'fragment'};
      if (name === '@/lib/rvr60-audio') return {getRvr60Audio: () => '/chapter.mp3'};
      throw Error(`Unexpected import: ${name}`);
    },
    window: {
      addEventListener() {}, removeEventListener() {},
      dispatchEvent() { throw Error('Audio must not publish verse events'); },
      speechSynthesis: speech,
      SpeechSynthesisUtterance: class {},
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    fetch() { throw Error('Audio must not request synchronization timings'); },
  });
  return {
    render() {
      cursor = 0;
      const tree = exports.default(props);
      for (const effect of effects.splice(0)) {
        const cleanup = effect();
        if (cleanup) cleanups.push(cleanup);
      }
      return tree;
    },
    unmount() { for (const cleanup of cleanups) cleanup(); },
  };
}

function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return;
  if (Array.isArray(tree)) {
    for (const child of tree) { const found = find(child, predicate); if (found) return found; }
  } else {
    if (predicate(tree)) return tree;
    return find(tree.props?.children, predicate);
  }
}

for (const [name, path, props] of [
  ['Spanish', 'components/BibleAudioControls.tsx', {language: 'rvr60', bookCode: 'GEN', chapter: 1}],
  ['Qeqchi', 'components/QeqchiChapterAudio.tsx', {src: '/chapter.mp3', bookName: 'Genesis', chapter: 1}],
]) {
  test(`${name} audio preserves playback, progress, skip and speed without verse events`, () => {
    const app = mount(path, props);
    app.render();
    let tree = app.render();
    const audio = find(tree, node => node.type === 'audio');
    assert.ok(audio);
    const player = {currentTime: 45, duration: 120, paused: true, playbackRate: 1,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }};
    audio.props.ref.current = player;
    find(tree, node => node.props?.className === 'audioPlay').props.onClick();
    assert.equal(player.paused, false);
    audio.props.onPlay();
    audio.props.onTimeUpdate();
    tree = app.render();
    const progress = find(tree, node => node.props?.className === 'audioProgress');
    assert.notEqual(progress.props.children.props.style.width, '0%');
    find(tree, node => node.props?.className === 'audioSkip').props.onClick();
    assert.equal(player.currentTime, 35);
    find(tree, node => node.props?.className === 'audioSpeed').props.onClick();
    assert.equal(player.playbackRate, 1.25);
    find(tree, node => node.props?.className === 'audioPlay').props.onClick();
    assert.equal(player.paused, true);
    audio.props.onEnded();
    app.unmount();
  });
}

test('English narration still advances through all verses without highlighting', () => {
  const spoken = [];
  const app = mount('components/AsvReadAloud.tsx', {
    bookName: 'Genesis', chapter: 1,
    verses: [{number: 1, text: 'First verse.'}, {number: 2, text: 'Second verse.'}],
  }, {cancel() {}, resume() {}, getVoices: () => [], speak: utterance => spoken.push(utterance)});
  app.render();
  const tree = app.render();
  find(tree, node => node.props?.className === 'audioPlay').props.onClick();
  assert.equal(spoken[0].text, 'First verse.');
  spoken[0].onend();
  assert.equal(spoken[1].text, 'Second verse.');
  spoken[1].onend();
  app.unmount();
});

test('reader retains manual tools but never follows audio or scrolls to a verse', () => {
  const reader = read('components/BibleReaderTools.tsx');
  assert.doesNotMatch(reader, /bible-audio-verse|audioActiveVerse|scrollIntoView|audioVerse/);
  assert.match(reader, /toggleFavorite/);
  assert.match(reader, /saveNote/);
  assert.match(reader, /shareVerse/);
  for (const file of ['BibleAudioControls', 'QeqchiChapterAudio', 'AsvReadAloud']) {
    assert.doesNotMatch(read(`components/${file}.tsx`), /bible-audio-verse|siguiendo cada versículo|Siguiendo versículo|seguimiento/);
  }
});
