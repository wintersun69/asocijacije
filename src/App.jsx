import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import DATA from './data.json';
import * as snd from './audio.js';

/* ------------------------------------------------------------------ */
/* Podaci i konstante                                                  */
/* ------------------------------------------------------------------ */
const CAT_NAMES = Object.keys(DATA);
const TOTAL_TERMS = CAT_NAMES.reduce((a, k) => a + DATA[k].length, 0);
const TEAM_COLORS = ['#ff4d6d', '#3a86ff', '#2ec4b6', '#ffb703'];
const TEAM_LETTERS = 'ABCD';
const CUSTOM_CAT = 'Moji pojmovi';
const KEY_SET = 'asoc.v1.settings';
const KEY_GAME = 'asoc.v1.game';
const KEY_HIST = 'asoc.v1.history';

const catColor = (name) => {
  if (name === CUSTOM_CAT) return 'hsl(45 95% 55%)';
  const i = CAT_NAMES.indexOf(name);
  return `hsl(${Math.round((Math.max(i, 0) * 360) / CAT_NAMES.length)} 80% 52%)`;
};

const DEFAULT_SETTINGS = {
  teams: ['Tim A', 'Tim B'],
  duration: 120,
  mode: 'terms', // 'terms' | 'rounds'
  termCount: 50,
  rounds: 3,
  skipMode: 'unlimited', // 'unlimited' | 'max3'
  cats: CAT_NAMES,
  custom: '',
  sound: true,
};

/* ------------------------------------------------------------------ */
/* localStorage                                                        */
/* ------------------------------------------------------------------ */
const LS = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {
      /* ignore */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch (e) {
      /* ignore */
    }
  },
};

function loadSettings() {
  const s = { ...DEFAULT_SETTINGS, ...LS.get(KEY_SET, {}) };
  if (!Array.isArray(s.teams) || s.teams.length < 2 || s.teams.length > 4) s.teams = DEFAULT_SETTINGS.teams;
  s.teams = s.teams.map((t) => String(t));
  s.cats = Array.isArray(s.cats) ? s.cats.filter((c) => CAT_NAMES.includes(c)) : CAT_NAMES;
  if (![60, 120, 180].includes(s.duration)) s.duration = 120;
  if (!['terms', 'rounds'].includes(s.mode)) s.mode = 'terms';
  if (typeof s.custom !== 'string') s.custom = '';
  return s;
}

function loadGame() {
  const g = LS.get(KEY_GAME, null);
  if (!g || !Array.isArray(g.deck) || !Array.isArray(g.teams) || !g.turn) return null;
  // ako je aplikacija zatvorena usred poteza, prikaži međuekran
  if (g.screen === 'turn') return { ...g, screen: 'between' };
  return g;
}

/* ------------------------------------------------------------------ */
/* Pomoćne funkcije                                                    */
/* ------------------------------------------------------------------ */
function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function parseCustom(text) {
  const seen = new Set();
  const out = [];
  for (const raw of String(text || '').split(/[\n;,]+/)) {
    const t = raw.trim().replace(/\s+/g, ' ');
    if (!t) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

function buildGame(s) {
  const custom = parseCustom(s.custom).map((t) => [t, CUSTOM_CAT]);
  const seen = new Set(custom.map((x) => x[0].toLowerCase()));
  const pool = [];
  for (const c of s.cats) for (const t of DATA[c]) pool.push([t, c]);
  const uniq = [];
  for (const p of shuffle(pool)) {
    const k = p[0].toLowerCase();
    if (seen.has(k)) continue; // isti pojam u dve kategorije -> samo jednom u špilu
    seen.add(k);
    uniq.push(p);
  }
  let deck;
  if (s.mode === 'terms') {
    const take = Math.max(0, s.termCount - custom.length);
    deck = shuffle([...custom, ...uniq.slice(0, take)]);
  } else {
    deck = shuffle([...custom, ...uniq.slice(0, 1000)]);
  }
  return {
    id: Date.now(),
    teams: s.teams.map((n, i) => ({
      name: n.trim() || `Tim ${TEAM_LETTERS[i]}`,
      color: TEAM_COLORS[i],
      score: 0,
    })),
    deck,
    total: deck.length,
    turnIndex: 0,
    duration: s.duration,
    mode: s.mode,
    rounds: s.rounds,
    skipMode: s.skipMode,
    turn: { guessed: [], skips: 0 },
    screen: 'turn',
    saved: false,
    created: Date.now(),
  };
}

const isOver = (g) =>
  g.deck.length === 0 || (g.mode === 'rounds' && g.turnIndex + 1 >= g.rounds * g.teams.length);

const fmtTime = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const bodova = (n) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'bod';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'boda';
  return 'bodova';
};

const fmtDur = (s) => (s >= 60 ? `${s / 60} min` : `${s}s`);

function insertRandom(deck, item, minPos = 0) {
  const lo = Math.min(minPos, deck.length);
  const pos = lo + Math.floor(Math.random() * (deck.length - lo + 1));
  return [...deck.slice(0, pos), item, ...deck.slice(pos)];
}

/* ------------------------------------------------------------------ */
/* Male komponente                                                     */
/* ------------------------------------------------------------------ */
function Seg({ options, value, onChange }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          className={value === o.v ? 'on' : ''}
          onClick={() => onChange(o.v)}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

function BackBar({ title, onBack }) {
  return (
    <div className="topbar">
      <button className="icon-btn" onClick={onBack} aria-label="Nazad">
        ‹
      </button>
      <h2>{title}</h2>
      <span className="spacer" />
    </div>
  );
}

function Scoreboard({ teams, highlight }) {
  const max = Math.max(1, ...teams.map((t) => t.score));
  return (
    <div className="scoreboard">
      {teams.map((t, i) => (
        <div className={'score-row' + (i === highlight ? ' hl' : '')} key={i} style={{ '--tc': t.color }}>
          <span className="score-name">{t.name}</span>
          <div className="bar">
            <i style={{ width: `${(t.score / max) * 100}%` }} />
          </div>
          <b className="score-val">{t.score}</b>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Početni ekran                                                       */
/* ------------------------------------------------------------------ */
const TITLE = 'ASOCIJACIJE'.split('');
const TILE_COLORS = ['#ff4d6d', '#ffb703', '#2ec4b6', '#3a86ff', '#b388ff', '#ff8a1f', '#22d36b'];

function Home({ game, soundOn, onToggleSound, onNew, onContinue, onHistory }) {
  let sub = '';
  if (game) {
    if (game.screen === 'end') sub = 'Završena partija — pogledaj rezultate';
    else {
      const n = game.teams.length;
      const idx = game.screen === 'between' ? game.turnIndex + 1 : game.turnIndex;
      sub = `Na potezu: ${game.teams[idx % n].name}`;
    }
  }
  return (
    <div className="screen home">
      <div className="home-top">
        <button className="icon-btn" onClick={onToggleSound} aria-label="Zvuk">
          {soundOn ? '🔊' : '🔇'}
        </button>
      </div>
      <div className="home-hero">
        <div className="floaters" aria-hidden="true">
          <span>?</span>
          <span>!</span>
          <span>?</span>
        </div>
        <h1 aria-label="Asocijacije" className="title">
          {TITLE.map((l, i) => (
            <span key={i} style={{ background: TILE_COLORS[i % TILE_COLORS.length], animationDelay: `${i * 0.08}s` }}>
              {l}
            </span>
          ))}
        </h1>
        <p className="tag">Brzo pogađanje pojmova za društvo</p>
      </div>
      <div className="home-actions">
        <button className="btn yellow xl" onClick={onNew}>
          Nova igra
        </button>
        {game && (
          <button className="btn cyan" onClick={onContinue}>
            <span>Nastavi igru</span>
            <small>{sub}</small>
          </button>
        )}
        <button className="btn ghost" onClick={onHistory}>
          Prethodne partije
        </button>
      </div>
      <p className="foot">
        {CAT_NAMES.length} kategorija · {TOTAL_TERMS.toLocaleString('sr-Latn-RS')} pojmova · radi bez interneta
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Podešavanja                                                         */
/* ------------------------------------------------------------------ */
function Setup({ settings, setSettings, onBack, onNext }) {
  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));

  const info = useMemo(() => {
    const seen = new Set();
    let n = 0;
    for (const c of settings.cats)
      for (const t of DATA[c]) {
        const k = t.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          n++;
        }
      }
    const cu = parseCustom(settings.custom);
    let cn = 0;
    for (const t of cu) {
      const k = t.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        n++;
      }
      cn++;
    }
    return { n, custom: cn };
  }, [settings.cats, settings.custom]);

  const toggleCat = (c) =>
    setSettings((s) => ({
      ...s,
      cats: s.cats.includes(c) ? s.cats.filter((x) => x !== c) : CAT_NAMES.filter((x) => x === c || s.cats.includes(x)),
    }));

  const setTeam = (i, v) =>
    setSettings((s) => ({ ...s, teams: s.teams.map((t, j) => (j === i ? v : t)) }));
  const addTeam = () =>
    setSettings((s) =>
      s.teams.length >= 4 ? s : { ...s, teams: [...s.teams, `Tim ${TEAM_LETTERS[s.teams.length]}`] }
    );
  const delTeam = (i) =>
    setSettings((s) => (s.teams.length <= 2 ? s : { ...s, teams: s.teams.filter((_, j) => j !== i) }));

  const noCats = settings.cats.length === 0;
  const termTotal = Math.min(Math.max(settings.termCount, info.custom), info.n);

  return (
    <div className="screen setup">
      <BackBar title="Podešavanja" onBack={onBack} />

      <section className="card">
        <h3>Timovi</h3>
        {settings.teams.map((n, i) => (
          <div className="team-row" key={i} style={{ '--tc': TEAM_COLORS[i] }}>
            <span className="team-dot">{i + 1}</span>
            <input
              value={n}
              maxLength={16}
              placeholder={`Tim ${TEAM_LETTERS[i]}`}
              aria-label={`Ime tima ${i + 1}`}
              onChange={(e) => setTeam(i, e.target.value)}
            />
            {i >= 2 && (
              <button className="x" onClick={() => delTeam(i)} aria-label="Ukloni tim">
                ✕
              </button>
            )}
          </div>
        ))}
        {settings.teams.length < 4 && (
          <button className="btn ghost small" onClick={addTeam}>
            + Dodaj tim
          </button>
        )}
      </section>

      <section className="card">
        <h3>Trajanje poteza</h3>
        <Seg
          value={settings.duration}
          onChange={(v) => set('duration', v)}
          options={[
            { v: 60, l: '60s' },
            { v: 120, l: '120s' },
            { v: 180, l: '180s' },
          ]}
        />
      </section>

      <section className="card">
        <h3>Preskakanje</h3>
        <Seg
          value={settings.skipMode}
          onChange={(v) => set('skipMode', v)}
          options={[
            { v: 'unlimited', l: 'Neograničeno' },
            { v: 'max3', l: 'Maks. 3 po potezu' },
          ]}
        />
      </section>

      <section className="card">
        <h3>Dužina igre</h3>
        <Seg
          value={settings.mode}
          onChange={(v) => set('mode', v)}
          options={[
            { v: 'terms', l: 'Do pogođenih pojmova' },
            { v: 'rounds', l: 'Broj krugova' },
          ]}
        />
        {settings.mode === 'terms' ? (
          <>
            <div className="chips-row">
              {[30, 50, 80, 120].map((n) => (
                <button
                  key={n}
                  className={'pill' + (settings.termCount === n ? ' on' : '')}
                  onClick={() => set('termCount', n)}
                >
                  {n} pojmova
                </button>
              ))}
            </div>
            <p className="hint">Igra se dok timovi ne pogode svih {termTotal || 0} izvučenih pojmova.</p>
          </>
        ) : (
          <>
            <div className="chips-row">
              {[2, 3, 5, 7].map((n) => (
                <button
                  key={n}
                  className={'pill' + (settings.rounds === n ? ' on' : '')}
                  onClick={() => set('rounds', n)}
                >
                  {n} kruga
                </button>
              ))}
            </div>
            <p className="hint">Svaki tim igra {settings.rounds} puta.</p>
          </>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h3>Kategorije</h3>
          <span className="count">
            {settings.cats.length}/{CAT_NAMES.length}
          </span>
        </div>
        <div className="chips-row">
          <button className="pill" onClick={() => set('cats', CAT_NAMES)}>
            Izaberi sve
          </button>
          <button className="pill" onClick={() => set('cats', [])}>
            Poništi sve
          </button>
        </div>
        <div className="cats">
          {CAT_NAMES.map((c) => {
            const on = settings.cats.includes(c);
            return (
              <button
                key={c}
                className={'cat' + (on ? ' on' : '')}
                style={{ '--cc': catColor(c) }}
                aria-pressed={on}
                onClick={() => toggleCat(c)}
              >
                <span>{c}</span>
                <small>{DATA[c].length}</small>
              </button>
            );
          })}
        </div>
        {noCats && <p className="hint warn">Izaberi bar jednu kategoriju da bi nastavio.</p>}
      </section>

      <section className="card">
        <h3>Dodaj svoje pojmove</h3>
        <textarea
          rows={4}
          value={settings.custom}
          placeholder={'Svaki pojam u novi red (ili odvojen zarezom)\nnpr. Moja baka\nKafić kod Mikija'}
          onChange={(e) => set('custom', e.target.value)}
        />
        <p className="hint">
          {info.custom > 0 ? `Dodato svojih pojmova: ${info.custom}. Svi ulaze u špil.` : 'Nije obavezno.'}
        </p>
      </section>

      <div className="dock">
        <p className="dock-info">
          U špilu: <b>{info.n.toLocaleString('sr-Latn-RS')}</b> pojmova
        </p>
        <button className="btn yellow" disabled={noCats} onClick={onNext}>
          Dalje
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pravila                                                             */
/* ------------------------------------------------------------------ */
function Rules({ settings, onBack, onStart }) {
  return (
    <div className="screen rules">
      <BackBar title="Pravila" onBack={onBack} />
      <section className="card rule-card">
        <div className="rule-icon" aria-hidden="true">
          🗣️
        </div>
        <h3>Samo objašnjavanje rečima</h3>
        <p>
          Objašnjavaj pojam naglas svojim saigračima, slobodnim rečima. <b>Ne smeš</b> izgovoriti sam pojam niti koren
          reči. Bez pantomime i bez pokazivanja.
        </p>
        <p>Šta pogodite — „POGOĐENO", šta ne ide — „PRESKOČI".</p>
      </section>
      <section className="card summary">
        <div>
          <span>Timovi</span>
          <b>{settings.teams.map((t, i) => t.trim() || `Tim ${TEAM_LETTERS[i]}`).join(' · ')}</b>
        </div>
        <div>
          <span>Potez</span>
          <b>{fmtDur(settings.duration)}</b>
        </div>
        <div>
          <span>Kraj igre</span>
          <b>{settings.mode === 'terms' ? `${settings.termCount} pojmova` : `${settings.rounds} kruga po timu`}</b>
        </div>
        <div>
          <span>Preskakanje</span>
          <b>{settings.skipMode === 'unlimited' ? 'Neograničeno' : 'Maks. 3 po potezu'}</b>
        </div>
      </section>
      <div className="dock">
        <button className="btn green xl" onClick={onStart}>
          Započni igru
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Potez tima                                                          */
/* ------------------------------------------------------------------ */
function Turn({ game, onGuess, onSkip, onTimeUp, onQuit }) {
  const cur = game.turnIndex % game.teams.length;
  const team = game.teams[cur];
  const total = game.duration * 1000;
  const [phase, setPhase] = useState('ready'); // ready | running | paused | done
  const [left, setLeft] = useState(total);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [ghost, setGhost] = useState(null);
  const [step, setStep] = useState(0);
  const [lastDir, setLastDir] = useState('ok');
  const endRef = useRef(0);
  const timeUpRef = useRef(onTimeUp);
  timeUpRef.current = onTimeUp;
  const ghostTimer = useRef(null);

  const term = game.deck[0];
  const skipsLeft = game.skipMode === 'max3' ? Math.max(0, 3 - game.turn.skips) : Infinity;
  const canSkip = phase === 'running' && game.deck.length > 1 && skipsLeft > 0;
  const secs = Math.ceil(left / 1000);
  const urgent = phase !== 'ready' && secs <= 10;

  // odbrojavanje (po zidnom satu, da radi tačno i kad se ekran zaključa)
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const iv = setInterval(() => {
      const l = Math.max(0, endRef.current - Date.now());
      setLeft(l);
      if (l <= 0) {
        clearInterval(iv);
        setPhase('done');
        timeUpRef.current();
      }
    }, 100);
    return () => clearInterval(iv);
  }, [phase]);

  // otkucavanje u poslednjih 10 sekundi
  useEffect(() => {
    if (phase === 'running' && secs <= 10 && secs > 0) snd.sTick(secs <= 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secs]);

  // ekran ostaje upaljen dok traje potez
  useEffect(() => {
    if (phase !== 'running') return undefined;
    let lock = null;
    try {
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => (lock = l)).catch(() => {});
    } catch (e) {
      /* ignore */
    }
    return () => {
      try {
        if (lock) lock.release();
      } catch (e) {
        /* ignore */
      }
    };
  }, [phase]);

  useEffect(() => () => clearTimeout(ghostTimer.current), []);

  const start = () => {
    snd.unlock();
    snd.sStart();
    endRef.current = Date.now() + total;
    setLeft(total);
    setPhase('running');
  };
  const pause = () => {
    setLeft(Math.max(0, endRef.current - Date.now()));
    setPhase('paused');
  };
  const resume = () => {
    snd.unlock();
    endRef.current = Date.now() + left;
    setPhase('running');
  };

  const showGhost = (dir) => {
    setGhost({ term, dir, k: step });
    setLastDir(dir);
    setStep((n) => n + 1);
    clearTimeout(ghostTimer.current);
    ghostTimer.current = setTimeout(() => setGhost(null), 340);
  };

  const guess = () => {
    if (phase !== 'running' || !term) return;
    snd.unlock();
    snd.sCorrect();
    snd.vibrate(15);
    showGhost('ok');
    onGuess();
    if (game.deck.length <= 1) {
      // nestalo pojmova -> kraj poteza
      setPhase('done');
      setTimeout(() => timeUpRef.current(), 450);
    }
  };

  const skip = () => {
    if (!canSkip) return;
    snd.unlock();
    snd.sSkip();
    snd.vibrate(8);
    showGhost('skip');
    onSkip();
  };

  const len = term ? term[0].length : 0;
  const sizeCls = len > 24 ? ' l' : len > 14 ? ' m' : '';
  const R = 44;
  const C = 2 * Math.PI * R;
  const frac = Math.min(1, Math.max(0, left / total));

  return (
    <div className="turn" style={{ '--tc': team.color }}>
      <header className="turn-head">
        <div className="who">
          <span className="who-dot" />
          <div>
            <b>{team.name}</b>
            <small>je na potezu</small>
          </div>
        </div>
        <div className="pts">
          <small>Bodovi u potezu</small>
          <strong>{game.turn.guessed.length}</strong>
        </div>
        <button
          className="icon-btn"
          onClick={pause}
          disabled={phase !== 'running'}
          aria-label="Pauza"
          style={{ visibility: phase === 'running' ? 'visible' : 'hidden' }}
        >
          ⏸
        </button>
      </header>

      <div className={'timer' + (urgent ? ' urgent' : '')}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="ring-bg" cx="50" cy="50" r={R} />
          <circle
            className="ring"
            cx="50"
            cy="50"
            r={R}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            transform="rotate(-90 50 50)"
          />
        </svg>
        <div className="digits" key={urgent ? secs : 'n'} aria-live="off">
          {fmtTime(left)}
        </div>
      </div>

      <div className="meta">
        <span>Preostalo: {game.deck.length}</span>
        <span>Preskoka: {skipsLeft === Infinity ? '∞' : skipsLeft}</span>
      </div>

      <div className="stage">
        {phase === 'running' && term && (
          <div
            key={step}
            className={`card-term enter-${lastDir}${sizeCls}`}
            style={{ '--cc': catColor(term[1]) }}
          >
            <span className="badge">{term[1]}</span>
            <div className="word">{term[0]}</div>
          </div>
        )}
        {ghost && (
          <div className={`card-term flyer out-${ghost.dir}${ghost.term[0].length > 24 ? ' l' : ghost.term[0].length > 14 ? ' m' : ''}`} style={{ '--cc': catColor(ghost.term[1]) }} aria-hidden="true">
            <span className="badge">{ghost.term[1]}</span>
            <div className="word">{ghost.term[0]}</div>
          </div>
        )}

        {phase === 'ready' && (
          <div className="overlay">
            <div className="ov-emoji" aria-hidden="true">
              🎯
            </div>
            <h3>{team.name}, spremni?</h3>
            <p>
              Jedan objašnjava, ostali pogađaju. Ne smeš reći sam pojam ni koren reči.
              <br />
              Potez traje {fmtDur(game.duration)}.
            </p>
            <button className="btn yellow xl" onClick={start}>
              Start
            </button>
          </div>
        )}

        {phase === 'paused' && !confirmQuit && (
          <div className="overlay">
            <div className="ov-emoji" aria-hidden="true">
              ⏸
            </div>
            <h3>Pauza</h3>
            <button className="btn green xl" onClick={resume}>
              Nastavi
            </button>
            <button className="btn ghost" onClick={() => { setPhase('done'); onTimeUp(); }}>
              Završi potez
            </button>
            <button className="btn ghost" onClick={() => setConfirmQuit(true)}>
              Prekini igru
            </button>
          </div>
        )}

        {confirmQuit && (
          <div className="overlay">
            <h3>Prekinuti igru?</h3>
            <p>Rezultati ove partije biće izgubljeni.</p>
            <button className="btn orange" onClick={onQuit}>
              Da, prekini
            </button>
            <button className="btn ghost" onClick={() => setConfirmQuit(false)}>
              Ne, nazad
            </button>
          </div>
        )}
      </div>

      <div className="actions">
        <button className="btn orange act" onClick={skip} disabled={!canSkip}>
          <span>Preskoči</span>
        </button>
        <button className="btn green act" onClick={guess} disabled={phase !== 'running'}>
          <span>Pogođeno</span>
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Međuekran                                                           */
/* ------------------------------------------------------------------ */
function Between({ game, onNext, onUndo }) {
  const n = game.teams.length;
  const cur = game.turnIndex % n;
  const team = game.teams[cur];
  const over = isOver(game);
  const next = game.teams[(game.turnIndex + 1) % n];
  const guessed = game.turn.guessed;

  return (
    <div className="screen between" style={{ '--tc': team.color }}>
      <div className="b-head">
        <small>
          {game.mode === 'rounds'
            ? `Krug ${Math.floor(game.turnIndex / n) + 1} od ${game.rounds}`
            : `Pogođeno ${game.total - game.deck.length} od ${game.total}`}
        </small>
        <h2>Kraj poteza!</h2>
        <p>
          <b>{team.name}</b> je osvojio <b>{guessed.length}</b> {bodova(guessed.length)}
        </p>
      </div>

      <section className="card">
        <h3>Pogođeni pojmovi</h3>
        {guessed.length === 0 ? (
          <p className="hint">Ovog puta ništa nije pogođeno.</p>
        ) : (
          <ul className="guessed">
            {guessed.map((g, i) => (
              <li key={i} style={{ '--cc': catColor(g[1]) }}>
                <span className="g-word">{g[0]}</span>
                <small>{g[1]}</small>
                <button className="x" aria-label={`Poništi pojam ${g[0]}`} onClick={() => onUndo(i)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {guessed.length > 0 && <p className="hint">Dodirni ✕ ako pojam ipak nije pogođen.</p>}
      </section>

      <section className="card">
        <h3>Rezultat</h3>
        <Scoreboard teams={game.teams} highlight={cur} />
      </section>

      <div className="dock">
        {over ? (
          <button className="btn yellow xl" onClick={onNext}>
            Prikaži pobednika
          </button>
        ) : (
          <button className="btn green xl" onClick={onNext}>
            <span>Sledeći na potezu: {next.name}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kraj igre                                                           */
/* ------------------------------------------------------------------ */
function End({ game, onAgain, onSettings, onHome }) {
  const ranked = useMemo(() => {
    const s = game.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score);
    let rank = 0;
    return s.map((t, k) => {
      if (k === 0 || t.score !== s[k - 1].score) rank = k + 1;
      return { ...t, rank };
    });
  }, [game]);
  const winners = ranked.filter((t) => t.rank === 1);
  const confetti = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 2.5,
        dur: 2.8 + Math.random() * 2.4,
        color: ['#ffd23f', '#ff4d6d', '#3a86ff', '#2ec4b6', '#b388ff', '#ff8a1f'][i % 6],
        rot: Math.random() * 360,
      })),
    []
  );

  useEffect(() => {
    snd.unlock();
    snd.sWin();
    snd.vibrate([80, 60, 80, 60, 200]);
  }, []);

  const medals = ['🥇', '🥈', '🥉'];
  return (
    <div className="screen end">
      <div className="confetti" aria-hidden="true">
        {confetti.map((c, i) => (
          <i
            key={i}
            style={{
              left: `${c.left}%`,
              background: c.color,
              animationDelay: `${c.delay}s`,
              animationDuration: `${c.dur}s`,
              transform: `rotate(${c.rot}deg)`,
            }}
          />
        ))}
      </div>
      <div className="trophy" aria-hidden="true">
        🏆
      </div>
      <h2 className="win-title">{winners.length === 1 ? 'Pobednik je' : 'Nerešeno!'}</h2>
      <div className="win-name" style={{ '--tc': winners[0].color }}>
        {winners.map((w) => w.name).join(' & ')}
      </div>
      <p className="win-score">
        {winners[0].score} {bodova(winners[0].score)}
      </p>

      <section className="card ranking">
        <h3>Konačno rangiranje</h3>
        {ranked.map((t) => (
          <div className="rank-row" key={t.i} style={{ '--tc': t.color }}>
            <span className="medal">{medals[t.rank - 1] || `${t.rank}.`}</span>
            <span className="r-name">{t.name}</span>
            <b>{t.score}</b>
          </div>
        ))}
      </section>

      <div className="dock">
        <button className="btn yellow xl" onClick={onAgain}>
          Igraj ponovo
        </button>
        <div className="two">
          <button className="btn ghost" onClick={onSettings}>
            Podešavanja
          </button>
          <button className="btn ghost" onClick={onHome}>
            Početna
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Istorija                                                            */
/* ------------------------------------------------------------------ */
function History({ history, onBack, onClear }) {
  return (
    <div className="screen history">
      <BackBar title="Prethodne partije" onBack={onBack} />
      {history.length === 0 ? (
        <p className="empty">Još nema završenih partija.</p>
      ) : (
        <>
          {history.map((h) => {
            const max = Math.max(...h.teams.map((t) => t.score));
            return (
              <section className="card hist" key={h.id}>
                <small>
                  {new Date(h.date).toLocaleString('sr-Latn-RS', {
                    day: 'numeric',
                    month: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </small>
                {h.teams.map((t, i) => (
                  <div className={'rank-row' + (t.score === max ? ' win' : '')} key={i} style={{ '--tc': TEAM_COLORS[i] }}>
                    <span className="medal">{t.score === max ? '🏆' : ''}</span>
                    <span className="r-name">{t.name}</span>
                    <b>{t.score}</b>
                  </div>
                ))}
              </section>
            );
          })}
          <button className="btn ghost" onClick={onClear}>
            Obriši istoriju
          </button>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aplikacija                                                          */
/* ------------------------------------------------------------------ */
export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [game, setGame] = useState(loadGame);
  const [history, setHistory] = useState(() => LS.get(KEY_HIST, []));
  const [view, setView] = useState('home'); // home | setup | rules | history | game

  useEffect(() => {
    LS.set(KEY_SET, settings);
    snd.setSoundEnabled(settings.sound);
  }, [settings]);

  useEffect(() => {
    if (game) LS.set(KEY_GAME, game);
    else LS.del(KEY_GAME);
  }, [game]);

  useEffect(() => {
    LS.set(KEY_HIST, history);
  }, [history]);

  // upis završene partije u istoriju (jednom)
  useEffect(() => {
    if (game && game.screen === 'end' && !game.saved) {
      setHistory((h) =>
        [
          { id: game.id, date: Date.now(), teams: game.teams.map((t) => ({ name: t.name, score: t.score })) },
          ...h,
        ].slice(0, 20)
      );
      setGame((g) => (g ? { ...g, saved: true } : g));
    }
  }, [game]);

  const startGame = () => {
    snd.unlock();
    setGame(buildGame(settings));
    setView('game');
  };

  const guess = useCallback(() => {
    setGame((g) => {
      if (!g || g.screen !== 'turn' || g.deck.length === 0) return g;
      const cur = g.turnIndex % g.teams.length;
      return {
        ...g,
        deck: g.deck.slice(1),
        teams: g.teams.map((t, i) => (i === cur ? { ...t, score: t.score + 1 } : t)),
        turn: { ...g.turn, guessed: [...g.turn.guessed, g.deck[0]] },
      };
    });
  }, []);

  const skip = useCallback(() => {
    setGame((g) => {
      if (!g || g.screen !== 'turn' || g.deck.length < 2) return g;
      if (g.skipMode === 'max3' && g.turn.skips >= 3) return g;
      const rest = g.deck.slice(1);
      return {
        ...g,
        deck: insertRandom(rest, g.deck[0], 3),
        turn: { ...g.turn, skips: g.turn.skips + 1 },
      };
    });
  }, []);

  const timeUp = useCallback(() => {
    snd.sTimeUp();
    snd.vibrate([200, 100, 200]);
    setGame((g) => (g && g.screen === 'turn' ? { ...g, screen: 'between' } : g));
  }, []);

  const undo = (i) =>
    setGame((g) => {
      if (!g || g.screen !== 'between') return g;
      const item = g.turn.guessed[i];
      if (!item) return g;
      const cur = g.turnIndex % g.teams.length;
      return {
        ...g,
        deck: insertRandom(g.deck, item, 0),
        teams: g.teams.map((t, k) => (k === cur ? { ...t, score: Math.max(0, t.score - 1) } : t)),
        turn: { ...g.turn, guessed: g.turn.guessed.filter((_, k) => k !== i) },
      };
    });

  const next = () => {
    snd.unlock();
    setGame((g) => {
      if (!g || g.screen !== 'between') return g;
      if (isOver(g)) return { ...g, screen: 'end' };
      return { ...g, turnIndex: g.turnIndex + 1, turn: { guessed: [], skips: 0 }, screen: 'turn' };
    });
  };

  const quit = () => {
    setGame(null);
    setView('home');
  };

  /* --- ekrani --- */
  let body;
  if (view === 'game' && game) {
    if (game.screen === 'turn')
      body = (
        <Turn
          key={`${game.id}-${game.turnIndex}`}
          game={game}
          onGuess={guess}
          onSkip={skip}
          onTimeUp={timeUp}
          onQuit={quit}
        />
      );
    else if (game.screen === 'between') body = <Between game={game} onNext={next} onUndo={undo} />;
    else
      body = (
        <End
          game={game}
          onAgain={() => {
            snd.unlock();
            setGame(null);
            setView('rules');
          }}
          onSettings={() => {
            setGame(null);
            setView('setup');
          }}
          onHome={() => {
            setGame(null);
            setView('home');
          }}
        />
      );
  } else if (view === 'setup') {
    body = <Setup settings={settings} setSettings={setSettings} onBack={() => setView('home')} onNext={() => setView('rules')} />;
  } else if (view === 'rules') {
    body = <Rules settings={settings} onBack={() => setView('setup')} onStart={startGame} />;
  } else if (view === 'history') {
    body = <History history={history} onBack={() => setView('home')} onClear={() => setHistory([])} />;
  } else {
    body = (
      <Home
        game={game}
        soundOn={settings.sound}
        onToggleSound={() => setSettings((s) => ({ ...s, sound: !s.sound }))}
        onNew={() => setView('setup')}
        onContinue={() => setView('game')}
        onHistory={() => setView('history')}
      />
    );
  }

  return <div className="app">{body}</div>;
}
