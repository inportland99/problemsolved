// CACHE-BUSTING: GitHub Pages serves these files with Cache-Control:
// max-age=600 and this project has no bundler/hashed filenames. Static
// `import` specifiers must be string literals, so bumping a shared constant
// isn't possible — whenever ANY file under assets/js/wavelength/ changes,
// bump this "?v=N" suffix on EVERY import below, in clue.js, in round.js,
// and on the <script type="module" src="..."> tags in wavelength.njk and
// wavelength-clue.njk. Otherwise phones that already cached the old module
// keep running stale code after a deploy (this bit us once: a decoder fix
// shipped, but a phone's cached copy of round.js still ran the old logic).
import { GAUGE, bandArcPath, bandLabelPoint, pointOnArc, positionToAngle } from './gauge.js?v=11';
import { newRound, rerollTarget, rerollCategory, clueUrlForRound } from './round.js?v=11';
import { bandRanges, calculateScore, clampPosition, stealCorrect } from './scoring.js?v=11';
import { renderQr } from './qr.js?v=11';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** How far a single tap of an arrow key moves the needle. */
const STEP = 0.01;
const FINE_STEP = 0.002;

/** Held-key glide: how long before it kicks in, and how fast it runs. */
const HOLD_DELAY_MS = 220;
const GLIDE_PER_SECOND = 0.42;
const FINE_GLIDE_PER_SECOND = 0.1;

/** Higher = the rendered needle catches up to its true position faster. */
const SMOOTHING = 18;

export function initBoard(root) {
  const el = {
    round: root.querySelector('#wl-round'),
    leftLabel: root.querySelector('#wl-left-label'),
    rightLabel: root.querySelector('#wl-right-label'),
    gauge: root.querySelector('#wl-gauge'),
    track: root.querySelector('#wl-track'),
    ticks: root.querySelector('#wl-ticks'),
    bands: root.querySelector('#wl-bands'),
    bandsContent: root.querySelector('#wl-bands-content'),
    screen: root.querySelector('#wl-screen'),
    screenRotor: root.querySelector('#wl-screen-rotor'),
    targetLine: root.querySelector('#wl-target-line'),
    needle: root.querySelector('#wl-needle'),
    score: root.querySelector('#wl-score'),
    scoreText: root.querySelector('#wl-score-text'),
    scoreBreakdown: root.querySelector('#wl-score-breakdown'),
    scoreBg: root.querySelector('#wl-score-bg'),
    qr: root.querySelector('#wl-qr'),
    qrPanel: root.querySelector('#wl-qr-panel'),
    teamEls: [
      {
        root: root.querySelector('#wl-team-0'),
        name: root.querySelector('#wl-team-0-name'),
        score: root.querySelector('#wl-team-0-score'),
        delta: root.querySelector('#wl-team-0-delta'),
      },
      {
        root: root.querySelector('#wl-team-1'),
        name: root.querySelector('#wl-team-1-name'),
        score: root.querySelector('#wl-team-1-score'),
        delta: root.querySelector('#wl-team-1-delta'),
      },
    ],
    revealBtn: root.querySelector('#wl-btn-reveal'),
    nextBtn: root.querySelector('#wl-btn-next'),
    categoryBtn: root.querySelector('#wl-btn-category'),
    confirmOverlay: root.querySelector('#wl-confirm-overlay'),
    confirmLockBtn: root.querySelector('#wl-confirm-lock'),
    confirmCancelBtn: root.querySelector('#wl-confirm-cancel'),
    stealPanel: root.querySelector('#wl-steal-panel'),
    stealTeamName: root.querySelector('#wl-steal-team-name'),
    stealLeftBtn: root.querySelector('#wl-steal-left'),
    stealRightBtn: root.querySelector('#wl-steal-right'),
    stealSkipBtn: root.querySelector('#wl-steal-skip'),
  };

  const state = {
    round: newRound(),
    /** True needle position, what we score against. */
    needle: 0.5,
    /** Rendered needle position, eased toward `needle`. */
    displayNeedle: 0.5,
    /**
     * Game-loop phase for the current round:
     *   'aiming'         — needle is movable, nothing locked yet
     *   'confirming'     — confirmation modal is open (Space/Enter pressed)
     *   'awaiting-call'  — needle is locked; opposing team may call left/right
     *   'revealed'       — bands + score are shown; round is over
     */
    phase: 'aiming',
    score: null,
    /** Points each team gained this round, indexed like `teams`; set once revealed. */
    roundDeltas: null,
    /** The opposing team's steal call for this round, if any. */
    steal: { called: null, decided: false },
    teams: [
      { name: 'Team 1', score: 0 },
      { name: 'Team 2', score: 0 },
    ],
    /** Index into `teams` of the team currently moving the needle. */
    activeTeamIndex: 0,
    held: { direction: 0, fine: false, startedAt: 0 },
  };

  drawStaticGauge(el);

  // ─── Rendering ────────────────────────────────────────────────────────

  function renderRound() {
    el.round.textContent = state.round.number;
    el.leftLabel.textContent = state.round.left;
    el.rightLabel.textContent = state.round.right;
  }

  function renderNeedle() {
    el.needle.style.transform = `rotate(${positionToAngle(state.displayNeedle).toFixed(3)}deg)`;
  }

  function renderBands() {
    el.bandsContent.replaceChildren();

    for (const segment of bandRanges(state.round.target)) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', bandArcPath(segment.from, segment.to));
      path.setAttribute('class', `wl-band wl-band--${segment.points}`);
      el.bandsContent.appendChild(path);

      const { x, y } = bandLabelPoint(segment.from, segment.to);
      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('class', 'wl-band-label');
      label.setAttribute('x', x.toFixed(2));
      label.setAttribute('y', y.toFixed(2));
      label.textContent = segment.points;
      el.bandsContent.appendChild(label);
    }

    const inner = pointOnArc(GAUGE.rInner - 14, state.round.target);
    const outer = pointOnArc(GAUGE.rOuter + 14, state.round.target);
    el.targetLine.setAttribute('x1', inner.x.toFixed(2));
    el.targetLine.setAttribute('y1', inner.y.toFixed(2));
    el.targetLine.setAttribute('x2', outer.x.toFixed(2));
    el.targetLine.setAttribute('y2', outer.y.toFixed(2));
  }

  function renderScore() {
    if (state.score === null) {
      el.scoreText.textContent = '';
      el.scoreBreakdown.textContent = '';
      el.scoreBg.setAttribute('width', '0');
      el.scoreBg.setAttribute('height', '0');
      return;
    }

    el.scoreText.textContent = state.score === 0 ? 'MISSED IT' : `${state.score} POINTS!`;

    // e.g. "TEAM 1 +2   TEAM 2 +1" — how many points each team just gained.
    el.scoreBreakdown.textContent = state.roundDeltas
      ? `${state.teams[state.activeTeamIndex].name} +${state.roundDeltas[state.activeTeamIndex]}` +
        `   ${state.teams[opposingTeamIndex()].name} +${state.roundDeltas[opposingTeamIndex()]}`
      : '';

    // Size the backing pill to wrap whatever text turned out to be there
    // (one line or two), so the score stays readable even when the needle
    // is pointing right through it.
    const mainBox = el.scoreText.getBBox();
    const breakdownBox = el.scoreBreakdown.textContent ? el.scoreBreakdown.getBBox() : null;

    const padX = 40;
    const padY = 18;
    const left = Math.min(mainBox.x, breakdownBox ? breakdownBox.x : mainBox.x);
    const right = Math.max(
      mainBox.x + mainBox.width,
      breakdownBox ? breakdownBox.x + breakdownBox.width : mainBox.x + mainBox.width
    );
    const top = mainBox.y;
    const bottom = breakdownBox ? breakdownBox.y + breakdownBox.height : mainBox.y + mainBox.height;

    el.scoreBg.setAttribute('x', (left - padX).toFixed(2));
    el.scoreBg.setAttribute('y', (top - padY).toFixed(2));
    el.scoreBg.setAttribute('width', (right - left + padX * 2).toFixed(2));
    el.scoreBg.setAttribute('height', (bottom - top + padY * 2).toFixed(2));
    el.scoreBg.setAttribute('rx', ((bottom - top + padY * 2) / 2).toFixed(2));
  }

  /** Index of the team NOT currently moving the needle. */
  function opposingTeamIndex() {
    return state.activeTeamIndex === 0 ? 1 : 0;
  }

  function renderTeams() {
    state.teams.forEach((team, i) => {
      const teamEl = el.teamEls[i];
      teamEl.score.textContent = team.score;
      // Don't clobber the text while the moderator is actively editing it.
      if (document.activeElement !== teamEl.name) {
        teamEl.name.textContent = team.name;
      }
      const isActive = i === state.activeTeamIndex;
      teamEl.root.classList.toggle('is-active', isActive);
      teamEl.root.classList.toggle('is-opposing', !isActive);

      // Show how many points each team just gained, until the next round.
      if (state.phase === 'revealed' && state.roundDeltas) {
        teamEl.delta.textContent = `+${state.roundDeltas[i]}`;
        teamEl.delta.hidden = false;
      } else {
        teamEl.delta.hidden = true;
      }
    });
  }

  function renderPhase() {
    root.dataset.phase = state.phase;
    // Kept for the existing `.wl-board[data-revealed='true']` CSS hook.
    root.dataset.revealed = String(state.phase === 'revealed');
    el.confirmOverlay.hidden = state.phase !== 'confirming';
    el.stealPanel.hidden = state.phase !== 'awaiting-call';
    // During the steal-call step, Reveal stays disabled until the opposing
    // team has made a call (left/right) or explicitly skipped it.
    const canReveal = state.phase === 'aiming' || (state.phase === 'awaiting-call' && state.steal.decided);
    el.revealBtn.disabled = !canReveal;
    el.revealBtn.textContent = state.phase === 'awaiting-call' || state.phase === 'revealed' ? 'Reveal' : 'Lock';
    // Next only makes sense once this round's reveal has actually happened.
    el.nextBtn.disabled = state.phase !== 'revealed';
    // Category can only change before the needle is locked.
    el.categoryBtn.disabled = state.phase !== 'aiming';
  }

  function renderStealPanel() {
    el.stealTeamName.textContent = state.teams[opposingTeamIndex()].name;
    el.stealLeftBtn.classList.toggle('is-selected', state.steal.called === 'left');
    el.stealRightBtn.classList.toggle('is-selected', state.steal.called === 'right');
    el.stealSkipBtn.classList.toggle('is-selected', state.steal.decided && state.steal.called === null);
  }

  async function refreshQr() {
    await renderQr(el.qr, clueUrlForRound(state.round));
  }

  // ─── Actions ──────────────────────────────────────────────────────────

  function moveNeedle(delta) {
    if (state.phase !== 'aiming') return;
    state.needle = clampPosition(state.needle + delta);
  }

  /** Space/Enter: what happens depends on where we are in the round. */
  function handlePrimaryAction() {
    if (state.phase === 'aiming') {
      openConfirm();
    } else if (state.phase === 'confirming') {
      confirmLock();
    } else if (state.phase === 'awaiting-call') {
      doReveal();
    }
  }

  function openConfirm() {
    if (state.phase !== 'aiming') return;
    state.phase = 'confirming';
    state.held.direction = 0;
    renderPhase();
  }

  function cancelConfirm() {
    if (state.phase !== 'confirming') return;
    state.phase = 'aiming';
    renderPhase();
  }

  /** Locks the needle and opens the floor for the opposing team's call. */
  function confirmLock() {
    if (state.phase !== 'confirming') return;
    state.phase = 'awaiting-call';
    state.steal = { called: null, decided: false };
    renderStealPanel();
    renderPhase();
  }

  /** @param {'left'|'right'|null} call null means skipping the steal. */
  function setStealCall(call) {
    if (state.phase !== 'awaiting-call') return;
    state.steal = { called: call, decided: true };
    renderStealPanel();
    renderPhase();
  }

  function doReveal() {
    // A steal decision (left/right/skip) must be made first.
    if (state.phase !== 'awaiting-call' || !state.steal.decided) return;

    const activeIndex = state.activeTeamIndex;
    const opposingIndex = opposingTeamIndex();
    const activeScore = calculateScore(state.needle, state.round.target);

    // Steal rule: the opposing team earns 1 point for a correct left/right
    // call, unless the active team nailed the exact 4-point center — that
    // blocks the steal regardless of the call.
    const stealPoint =
      state.steal.called &&
      activeScore !== 4 &&
      stealCorrect(state.needle, state.round.target, state.steal.called)
        ? 1
        : 0;

    state.phase = 'revealed';
    state.score = activeScore;
    state.teams[activeIndex].score += activeScore;
    state.teams[opposingIndex].score += stealPoint;

    const roundDeltas = [0, 0];
    roundDeltas[activeIndex] = activeScore;
    roundDeltas[opposingIndex] = stealPoint;
    state.roundDeltas = roundDeltas;

    state.held.direction = 0;

    // The bands are drawn now, in full, but they're covered by the opaque
    // screen sitting on top of them; nothing is visible until the screen's
    // reveal animation (below) rotates it out of the way.
    renderBands();
    renderScore();
    renderTeams();
    renderPhase();

    // Restart the CSS animations from the top. Reflow is forced via
    // getBoundingClientRect() rather than offsetWidth, since offsetWidth
    // is unreliable on SVG elements in some browsers.
    el.screenRotor.classList.remove('is-revealed');
    el.score.classList.remove('is-revealed');
    void el.screenRotor.getBoundingClientRect();
    el.screenRotor.classList.add('is-revealed');
    el.score.classList.add('is-revealed');
  }

  function nextRound() {
    if (state.phase !== 'revealed') return;

    state.round = newRound(state.round.number, state.round.promptIndex);
    state.needle = 0.5;
    state.displayNeedle = 0.5;
    state.phase = 'aiming';
    state.score = null;
    state.roundDeltas = null;
    state.steal = { called: null, decided: false };
    // Alternate which team moves the needle each round.
    state.activeTeamIndex = opposingTeamIndex();
    state.held.direction = 0;

    // Snap the screen back to fully covering (no transition) for the next
    // round's reveal.
    el.screenRotor.classList.remove('is-revealed');
    el.score.classList.remove('is-revealed');
    el.bandsContent.replaceChildren();

    renderRound();
    renderScore();
    renderNeedle();
    renderTeams();
    renderPhase();
    refreshQr();
  }

  function reroll() {
    if (state.phase !== 'aiming') return;
    state.round = rerollTarget(state.round);
    refreshQr();
  }

  /** Swap to a different spectrum (and a fresh target) before locking in. */
  function changeCategory() {
    if (state.phase !== 'aiming') return;
    state.round = rerollCategory(state.round);
    renderRound();
    refreshQr();
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  function renameTeam(index, rawName) {
    const name = rawName.trim() || `Team ${index + 1}`;
    state.teams[index].name = name;
    el.teamEls[index].name.textContent = name;
    if (state.phase === 'awaiting-call') renderStealPanel();
  }

  // ─── Animation loop ───────────────────────────────────────────────────

  let lastFrame = performance.now();

  function frame(now) {
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;

    const held = state.held;
    if (held.direction !== 0 && now - held.startedAt > HOLD_DELAY_MS) {
      const rate = held.fine ? FINE_GLIDE_PER_SECOND : GLIDE_PER_SECOND;
      moveNeedle(held.direction * rate * dt);
    }

    const difference = state.needle - state.displayNeedle;
    if (Math.abs(difference) > 0.00005) {
      state.displayNeedle += difference * Math.min(1, dt * SMOOTHING);
      renderNeedle();
    } else if (state.displayNeedle !== state.needle) {
      state.displayNeedle = state.needle;
      renderNeedle();
    }

    requestAnimationFrame(frame);
  }

  // ─── Input ────────────────────────────────────────────────────────────

  function startHold(direction, fine) {
    if (state.phase !== 'aiming') return;
    if (state.held.direction === direction && state.held.fine === fine) return;
    state.held = { direction, fine, startedAt: performance.now() };
    moveNeedle(direction * (fine ? FINE_STEP : STEP));
  }

  function endHold(direction) {
    if (state.held.direction === direction) {
      state.held.direction = 0;
    }
  }

  function onKeyDown(event) {
    // Don't hijack keystrokes while the moderator is editing a team name.
    if (event.target && event.target.isContentEditable) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    switch (event.key) {
      case 'ArrowLeft':
      case 'PageUp':
        event.preventDefault();
        if (!event.repeat) startHold(-1, event.shiftKey);
        break;

      case 'ArrowRight':
      case 'PageDown':
        event.preventDefault();
        if (!event.repeat) startHold(1, event.shiftKey);
        break;

      case ' ':
      case 'Spacebar':
      case 'Enter':
        event.preventDefault();
        if (!event.repeat) handlePrimaryAction();
        break;

      case 'Escape':
        event.preventDefault();
        cancelConfirm();
        break;

      case ',':
        if (state.phase === 'awaiting-call') {
          event.preventDefault();
          setStealCall('left');
        }
        break;

      case '.':
        if (state.phase === 'awaiting-call') {
          event.preventDefault();
          setStealCall('right');
        }
        break;

      default:
        if (event.repeat) return;

        switch (event.key.toLowerCase()) {
          case 'n':
            event.preventDefault();
            nextRound();
            break;
          case 'r':
            event.preventDefault();
            reroll();
            break;
          case 'f':
            event.preventDefault();
            toggleFullscreen();
            break;
          case 'q':
            event.preventDefault();
            el.qrPanel.classList.toggle('is-large');
            break;
          case 's':
            if (state.phase === 'awaiting-call') {
              event.preventDefault();
              setStealCall(null);
            }
            break;
          case 'c':
            event.preventDefault();
            changeCategory();
            break;
          default:
            break;
        }
    }
  }

  function onKeyUp(event) {
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') endHold(-1);
    if (event.key === 'ArrowRight' || event.key === 'PageDown') endHold(1);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    state.held.direction = 0;
  });

  // Backup on-screen controls for mouse / trackpad.
  bindHoldButton(root.querySelector('#wl-btn-left'), () => startHold(-1, false), () => endHold(-1));
  bindHoldButton(root.querySelector('#wl-btn-right'), () => startHold(1, false), () => endHold(1));
  el.revealBtn.addEventListener('click', handlePrimaryAction);
  el.nextBtn.addEventListener('click', nextRound);
  el.categoryBtn.addEventListener('click', changeCategory);
  el.qrPanel.addEventListener('click', () => el.qrPanel.classList.toggle('is-large'));

  el.confirmLockBtn.addEventListener('click', confirmLock);
  el.confirmCancelBtn.addEventListener('click', cancelConfirm);
  el.stealLeftBtn.addEventListener('click', () => setStealCall('left'));
  el.stealRightBtn.addEventListener('click', () => setStealCall('right'));
  el.stealSkipBtn.addEventListener('click', () => setStealCall(null));

  el.teamEls.forEach((teamEl, i) => {
    teamEl.name.addEventListener('blur', () => renameTeam(i, teamEl.name.textContent));
    teamEl.name.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        teamEl.name.blur();
      }
    });
  });

  // ─── Go ───────────────────────────────────────────────────────────────

  renderRound();
  renderNeedle();
  renderScore();
  renderTeams();
  renderPhase();
  refreshQr();
  requestAnimationFrame(frame);
}

function bindHoldButton(button, onStart, onEnd) {
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    onStart();
  });
  button.addEventListener('pointerup', onEnd);
  button.addEventListener('pointercancel', onEnd);
  button.addEventListener('pointerleave', onEnd);
}

/** Draw the pieces of the dial that never change: the track and the ticks. */
function drawStaticGauge(el) {
  el.gauge.setAttribute('viewBox', GAUGE.viewBox);
  el.track.setAttribute('d', bandArcPath(0, 1));
  // Same shape as the track: this is the panel that sits over the bands
  // pre-reveal and rotates away to expose them.
  el.screen.setAttribute('d', bandArcPath(0, 1));

  el.ticks.replaceChildren();
  for (let i = 0; i <= 20; i++) {
    const position = i / 20;
    const major = i % 5 === 0;
    const from = pointOnArc(GAUGE.rOuter - (major ? 30 : 16), position);
    const to = pointOnArc(GAUGE.rOuter, position);

    const tick = document.createElementNS(SVG_NS, 'line');
    tick.setAttribute('class', major ? 'wl-tick wl-tick--major' : 'wl-tick');
    tick.setAttribute('x1', from.x.toFixed(2));
    tick.setAttribute('y1', from.y.toFixed(2));
    tick.setAttribute('x2', to.x.toFixed(2));
    tick.setAttribute('y2', to.y.toFixed(2));
    el.ticks.appendChild(tick);
  }
}
