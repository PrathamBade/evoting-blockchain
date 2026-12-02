/* VOTECHAIN — Static GitHub Pages Client-Side Engine
   Implements SHA-256 Proof-of-Work blockchain & election workflow in browser storage. */

const STORAGE_KEY = 'votechain_pages_state_v1';
const DIFFICULTY = 3;

async function sha256(message) {
  const bytes = new TextEncoder().encode(message);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function canonicalBlockPayload(block) {
  const ordered = {
    index: block.index,
    nonce: block.nonce,
    previous_hash: block.previous_hash,
    timestamp: block.timestamp,
    vote_data: block.vote_data
  };
  return JSON.stringify(ordered);
}

async function computeBlockHash(block) {
  return sha256(canonicalBlockPayload(block));
}

async function mineBlock(index, timestamp, voteData, previousHash) {
  const block = {
    index,
    timestamp,
    vote_data: voteData,
    previous_hash: previousHash,
    nonce: 0,
    hash: ''
  };
  const target = '0'.repeat(DIFFICULTY);
  while (true) {
    const hash = await computeBlockHash(block);
    if (hash.startsWith(target)) {
      block.hash = hash;
      return block;
    }
    block.nonce += 1;
  }
}

async function isValidChain(chain) {
  const target = '0'.repeat(DIFFICULTY);
  for (let i = 1; i < chain.length; i++) {
    const prev = chain[i - 1];
    const curr = chain[i];
    if (curr.previous_hash !== prev.hash) return false;
    if ((await computeBlockHash(curr)) !== curr.hash) return false;
    if (!curr.hash.startsWith(target)) return false;
  }
  return true;
}

async function createInitialState() {
  const genesis = {
    index: 0,
    timestamp: Date.now() / 1000,
    vote_data: { genesis: true },
    previous_hash: '0',
    nonce: 0,
    hash: ''
  };
  genesis.hash = await computeBlockHash(genesis);

  return {
    candidates: [
      { id: 1, name: 'BJP' },
      { id: 2, name: 'Congress' },
      { id: 3, name: 'AAP' }
    ],
    voters: [
      { voter_id: 'voter1', name: 'Pratham Bade', secret_hash: await sha256('pass1'), has_voted: false },
      { voter_id: 'voter2', name: 'Hello world', secret_hash: await sha256('pass2'), has_voted: false },
      { voter_id: 'voter3', name: 'Koi to vote krdo', secret_hash: await sha256('pass3'), has_voted: false }
    ],
    admin_hash: await sha256('adminpass'),
    chain: [genesis]
  };
}

let state = null;
let session = { voter_id: null, voter_name: null, has_voted: false, admin_authed: false };
let currentRoute = 'dashboard';
let alertMsg = null;
let lastBlockIndex = null;
let currentFullHash = '';

async function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      state = JSON.parse(raw);
      return;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
  state = await createInitialState();
  saveState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setAlert(type, text) {
  alertMsg = { type, text };
}

function renderAlertHtml() {
  if (!alertMsg) return '';
  const icon = alertMsg.type === 'success' ? '✅' : alertMsg.type === 'warning' ? '⚠️' : '❌';
  const html = `
    <ul class="vc-alerts" role="alert">
      <li class="vc-alert vc-alert--${esc(alertMsg.type)}">
        <span aria-hidden="true">${icon}</span>
        ${esc(alertMsg.text)}
      </li>
    </ul>`;
  alertMsg = null;
  return html;
}

function syncSessionFromState() {
  if (!session.voter_id) return;
  const voter = state.voters.find(v => v.voter_id === session.voter_id);
  if (!voter) {
    session = { voter_id: null, voter_name: null, has_voted: false, admin_authed: session.admin_authed };
  } else {
    session.voter_name = voter.name;
    session.has_voted = voter.has_voted;
  }
}

function renderNav() {
  const navVoteItem = document.getElementById('navVoteItem');
  navVoteItem.style.display = session.voter_id && !session.has_voted ? '' : 'none';

  document.querySelectorAll('#navLinks a').forEach(a => {
    a.classList.toggle('active', a.dataset.route === currentRoute);
  });

  const navRight = document.getElementById('navRight');
  if (session.voter_id) {
    const initial = (session.voter_name || 'V').charAt(0).toUpperCase();
    navRight.innerHTML = `
      <div class="vc-nav__voter-pill" role="status">
        <span class="vc-nav__avatar" aria-hidden="true">${esc(initial)}</span>
        ${esc(session.voter_name)}
      </div>
      <a href="#logout" class="vc-nav__logout" id="logoutBtn">Sign out</a>
    `;
    document.getElementById('logoutBtn').addEventListener('click', e => {
      e.preventDefault();
      session.voter_id = null;
      session.voter_name = null;
      session.has_voted = false;
      setAlert('success', 'You have been logged out.');
      navigate('login');
    });
  } else {
    navRight.innerHTML = `<a href="#login" class="vc-btn vc-btn--primary vc-btn--sm" data-route="login">Login</a>`;
  }
}

async function renderDashboard() {
  const valid = await isValidChain(state.chain);
  const main = document.getElementById('main-content');

  const welcomeHtml = session.voter_id
    ? `
      <div class="vc-welcome__eyebrow">Authenticated Voter</div>
      <div class="vc-welcome__name">Welcome, ${esc(session.voter_name)}!</div>
      <div class="vc-welcome__desc">
        You are participating in the <strong>General Election</strong>.
        Your vote is secured by SHA-256 proof-of-work blockchain technology.
      </div>
      <div class="vc-welcome__badges">
        <span class="vc-badge vc-badge--open">● Election Open</span>
        <span class="vc-badge vc-badge--info">🔗 Blockchain Active</span>
        ${session.has_voted ? '<span class="vc-badge vc-badge--open">✅ Vote Cast</span>' : ''}
      </div>`
    : `
      <div class="vc-welcome__eyebrow">General Election</div>
      <div class="vc-welcome__name">Welcome to VOTECHAIN</div>
      <div class="vc-welcome__desc">
        A secure, transparent, blockchain-powered voting platform.
        Log in with your voter credentials to participate.
      </div>
      <div class="vc-welcome__badges">
        <span class="vc-badge vc-badge--open">● Election Open</span>
        <span class="vc-badge vc-badge--info">🔐 Authentication Required</span>
      </div>`;

  const candidateCards = state.candidates.map(c => `
    <div class="vc-candidate" style="cursor:default;">
      <div class="vc-candidate__avatar" aria-hidden="true">${esc(c.name.charAt(0).toUpperCase())}</div>
      <div class="vc-candidate__name">${esc(c.name)}</div>
      <div class="vc-candidate__sub">Candidate #${c.id}</div>
    </div>`).join('');

  let mainColumn = '';
  if (session.voter_id) {
    if (!session.has_voted) {
      mainColumn = `
        <div class="vc-vote-cta" role="region" aria-label="Cast your vote">
          <div class="vc-vote-cta__icon" aria-hidden="true">🗳️</div>
          <div class="vc-vote-cta__heading">Ready to Cast Your Vote?</div>
          <div class="vc-vote-cta__desc">
            Select your preferred candidate on the voting page.
            Your choice is anonymised before being recorded on the blockchain.
          </div>
          <a href="#vote" data-route="vote" class="vc-btn vc-btn--green vc-btn--lg">🗳️ Cast Your Vote</a>
        </div>
        <div class="vc-card" style="margin-top:24px;">
          <div class="vc-card__title">Candidates in This Election</div>
          <div class="vc-card__heading" style="margin-bottom:16px;">Choose Your Representative</div>
          <div class="vc-candidates">${candidateCards}</div>
          <div class="text-center mt-4">
            <a href="#vote" data-route="vote" class="vc-btn vc-btn--primary">Go to Voting Page →</a>
          </div>
        </div>`;
    } else {
      mainColumn = `
        <div class="vc-card vc-card--accent-top vc-card--accent-green">
          <div class="text-center" style="padding: 20px 0;">
            <div style="font-size:2.5rem;margin-bottom:12px;" aria-hidden="true">✅</div>
            <div style="font-size:1.25rem;font-weight:700;margin-bottom:8px;">Vote Successfully Recorded</div>
            <p class="text-muted" style="font-size:.92rem;line-height:1.6;">
              Thank you for participating in this election.
              Your vote has been recorded on the blockchain and cannot be changed.
            </p>
            <div style="margin-top:20px;">
              <a href="#chain" data-route="chain" class="vc-btn vc-btn--outline">🔗 View Blockchain Record</a>
            </div>
          </div>
        </div>`;
    }
  } else {
    mainColumn = `
      <div class="vc-card vc-card--accent-top">
        <div class="text-center" style="padding: 20px 0;">
          <div style="font-size:2.5rem;margin-bottom:12px;" aria-hidden="true">🔐</div>
          <div style="font-size:1.2rem;font-weight:700;margin-bottom:8px;">Authentication Required</div>
          <p class="text-muted" style="font-size:.9rem;line-height:1.6;max-width:360px;margin:0 auto 20px;">
            Please log in with your registered Voter ID and Security Code to access the voting system.
          </p>
          <a href="#login" data-route="login" class="vc-btn vc-btn--primary">🗓️ Login to Vote</a>
        </div>
      </div>
      <div class="vc-card" style="margin-top:24px;">
        <div class="vc-card__title">This Election</div>
        <div class="vc-card__heading" style="margin-bottom:16px;">Registered Candidates</div>
        <div class="vc-candidates">${candidateCards}</div>
      </div>`;
  }

  const eligibilitySidebar = session.voter_id ? `
    <div class="vc-card vc-card--accent-top" role="region" aria-label="Voter status">
      <div class="vc-card__title">Voter Status</div>
      <div class="vc-card__heading" style="margin-bottom:16px;">Eligibility</div>
      <div class="vc-eligibility">
        <div class="vc-status-row">
          <span class="vc-status-row__label">Voter ID</span>
          <span class="vc-status-pill vc-status-pill--blue font-mono" style="font-size:.75rem;">${esc(session.voter_id)}</span>
        </div>
        <div class="vc-status-row">
          <span class="vc-status-row__label">Registration</span>
          <span class="vc-status-pill vc-status-pill--green">✓ Verified</span>
        </div>
        <div class="vc-status-row">
          <span class="vc-status-row__label">Eligibility</span>
          ${!session.has_voted
            ? '<span class="vc-status-pill vc-status-pill--green">✓ Eligible</span>'
            : '<span class="vc-status-pill vc-status-pill--amber">✓ Vote Cast</span>'}
        </div>
        <div class="vc-status-row">
          <span class="vc-status-row__label">Participation</span>
          ${session.has_voted
            ? '<span class="vc-status-pill vc-status-pill--green">✓ Participated</span>'
            : '<span class="vc-status-pill vc-status-pill--blue">○ Pending</span>'}
        </div>
      </div>
    </div>` : '';

  main.innerHTML = `
    <div class="vc-page">
      ${renderAlertHtml()}
      <div class="vc-welcome" role="banner">
        <div class="vc-welcome__icon" aria-hidden="true">🗳️</div>
        <div class="vc-welcome__text">${welcomeHtml}</div>
      </div>
      <div class="vc-dash-grid">
        <div>${mainColumn}</div>
        <div class="vc-dash-sidebar">
          ${eligibilitySidebar}
          <div class="vc-card vc-card--accent-top vc-card--accent-navy" role="region" aria-label="Blockchain status">
            <div class="vc-card__title">Blockchain</div>
            <div class="vc-card__heading" style="margin-bottom:16px;">Chain Status</div>
            <div>
              <div class="vc-chain-stat">
                <div class="vc-chain-stat__icon" aria-hidden="true">📦</div>
                <div>
                  <div class="vc-chain-stat__value">${state.chain.length}</div>
                  <div class="vc-chain-stat__label">Total Blocks</div>
                </div>
              </div>
              <div class="vc-chain-stat">
                <div class="vc-chain-stat__icon" aria-hidden="true">🗳️</div>
                <div>
                  <div class="vc-chain-stat__value">${Math.max(state.chain.length - 1, 0)}</div>
                  <div class="vc-chain-stat__label">Votes Recorded</div>
                </div>
              </div>
              <div class="vc-chain-stat">
                <div class="vc-chain-stat__icon" aria-hidden="true">🔒</div>
                <div>
                  <div class="vc-chain-stat__value" style="color:${valid ? 'var(--green-dark)' : 'var(--danger)'}">
                    ${valid ? '✓ Valid' : '✗ Invalid'}
                  </div>
                  <div class="vc-chain-stat__label">Integrity Check</div>
                </div>
              </div>
            </div>
            <div class="mt-4">
              <a href="#chain" data-route="chain" class="vc-btn vc-btn--outline vc-btn--sm vc-btn--full">View Full Ledger</a>
            </div>
          </div>
          <div style="text-align:center;">
            <a href="#admin" data-route="admin" class="text-muted text-sm" style="text-decoration:underline;">Election Administration</a>
          </div>
        </div>
      </div>
    </div>`;
}

function renderLogin() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="vc-login-shell">
      <div class="vc-login-box">
        <div class="vc-login-top">
          <div class="vc-login-top__lock" aria-hidden="true">🔐</div>
          <div class="vc-login-top__logo">VOTECHAIN</div>
          <div class="vc-login-top__sub">Secure Blockchain Election Platform</div>
        </div>
        <div class="vc-login-body">
          ${renderAlertHtml()}
          <form id="demoLoginForm">
            <div class="vc-form-group">
              <label class="vc-form-label" for="voter_id">Voter ID</label>
              <div class="vc-input-wrap">
                <span class="vc-input-icon" aria-hidden="true">👤</span>
                <input type="text" id="voter_id" class="vc-form-control" placeholder="e.g. voter1" required autocomplete="username">
              </div>
            </div>
            <div class="vc-form-group">
              <label class="vc-form-label" for="secret">Security Code</label>
              <div class="vc-input-wrap">
                <span class="vc-input-icon" aria-hidden="true">🔑</span>
                <input type="password" id="secret" class="vc-form-control" placeholder="Enter your security code" required autocomplete="current-password">
              </div>
              <p class="vc-form-hint">Your credentials were provided by the election authority.</p>
            </div>
            <button type="submit" class="vc-btn vc-btn--primary vc-btn--full" id="loginBtn">🗓️ Sign in to Vote</button>
          </form>
          <div class="vc-creds-box">
            <strong>Demo Credentials:</strong><br>
            <code>voter1</code> / <code>pass1</code> &bull;
            <code>voter2</code> / <code>pass2</code> &bull;
            <code>voter3</code> / <code>pass3</code>
          </div>
        </div>
        <div class="vc-login-footer">
          <p>Your vote is anonymous. The system records only a cryptographic hash of your voter ID.</p>
        </div>
      </div>
    </div>`;

  document.getElementById('demoLoginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const voterId = document.getElementById('voter_id').value.trim();
    const secret = document.getElementById('secret').value.trim();
    const voter = state.voters.find(v => v.voter_id === voterId);
    if (!voter) {
      setAlert('danger', 'Voter ID not found.');
      return renderLogin();
    }
    const secretHash = await sha256(secret);
    if (voter.secret_hash !== secretHash) {
      setAlert('danger', 'Invalid credentials. Please try again.');
      return renderLogin();
    }
    if (voter.has_voted) {
      setAlert('warning', 'You have already cast your vote in this election.');
      return renderLogin();
    }
    session.voter_id = voter.voter_id;
    session.voter_name = voter.name;
    session.has_voted = false;
    setAlert('success', `Welcome, ${voter.name}! Please cast your vote below.`);
    navigate('dashboard');
  });
}

function renderVote() {
  if (!session.voter_id) {
    setAlert('danger', 'Please log in to vote.');
    return navigate('login');
  }
  if (session.has_voted) {
    setAlert('warning', 'You have already cast your vote.');
    return navigate('dashboard');
  }

  const main = document.getElementById('main-content');
  const cards = state.candidates.map(c => `
    <div class="vc-candidate" role="radio" aria-checked="false" tabindex="0" data-cid="${c.id}">
      <input type="radio" name="candidate" value="${c.id}" id="c${c.id}">
      <div class="vc-candidate__avatar" aria-hidden="true">${esc(c.name.charAt(0).toUpperCase())}</div>
      <label for="c${c.id}" class="vc-candidate__name" style="cursor:pointer;">${esc(c.name)}</label>
      <div class="vc-candidate__sub">Candidate #${c.id}</div>
      <div class="vc-candidate__check">✓ Selected</div>
    </div>`).join('');

  main.innerHTML = `
    <div class="vc-page" style="max-width:800px;">
      ${renderAlertHtml()}
      <div class="vc-card vc-card--accent-top" style="margin-bottom:24px;">
        <div class="flex items-center gap-3" style="margin-bottom:6px;">
          <span style="font-size:1.5rem;" aria-hidden="true">🗳️</span>
          <div>
            <div class="vc-card__title">General Election</div>
            <div class="vc-card__heading">Cast Your Vote</div>
          </div>
        </div>
        <p class="text-muted text-sm">
          Voting as <strong>${esc(session.voter_name)}</strong> (ID: <code>${esc(session.voter_id)}</code>).
          Select a candidate below, then confirm your submission. Your vote is final and cannot be changed once submitted.
        </p>
      </div>
      <form id="demoVoteForm">
        <fieldset style="border:none;padding:0;margin:0;">
          <legend class="vc-card__heading" style="margin-bottom:20px;">
            Select Your Candidate <span class="text-muted text-sm" style="font-weight:400;"> — choose one</span>
          </legend>
          <div class="vc-candidates">${cards}</div>
        </fieldset>
        <div class="vc-alert vc-alert--info" style="margin-top:20px;">
          <span aria-hidden="true">ℹ️</span>
          <span><strong>Important:</strong> Your vote is final. Only your voter ID hash is stored on the blockchain — not your name or identity.</span>
        </div>
        <div class="text-center mt-6">
          <button type="submit" class="vc-btn vc-btn--green vc-btn--lg">🗳️ Review & Confirm Vote</button>
          <div style="margin-top:12px;">
            <a href="#dashboard" data-route="dashboard" class="text-muted text-sm" style="text-decoration:underline;">Cancel &mdash; return to dashboard</a>
          </div>
        </div>
      </form>
    </div>`;

  let pendingCandidateId = null;
  document.querySelectorAll('.vc-candidate').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.vc-candidate').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      card.querySelector('input[type=radio]').checked = true;
    });
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    });
  });

  const overlay = document.getElementById('confirmOverlay');
  const submitBtn = document.getElementById('confirmSubmitBtn');

  document.getElementById('demoVoteForm').addEventListener('submit', e => {
    e.preventDefault();
    const checked = document.querySelector('input[name="candidate"]:checked');
    if (!checked) {
      setAlert('warning', 'Please select a candidate before submitting.');
      return renderVote();
    }
    pendingCandidateId = Number(checked.value);
    const cand = state.candidates.find(c => c.id === pendingCandidateId);
    document.getElementById('selectedCandidateName').textContent = cand ? cand.name : `Candidate #${pendingCandidateId}`;
    overlay.classList.add('open');
  });

  submitBtn.onclick = async () => {
    if (pendingCandidateId == null) return;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Mining Block…';

    const voterHash = await sha256(session.voter_id);
    const prev = state.chain[state.chain.length - 1];
    const newBlock = await mineBlock(
      prev.index + 1,
      Date.now() / 1000,
      { voter_hash: voterHash, candidate_id: pendingCandidateId },
      prev.hash
    );

    state.chain.push(newBlock);
    const voter = state.voters.find(v => v.voter_id === session.voter_id);
    if (voter) voter.has_voted = true;
    session.has_voted = true;
    lastBlockIndex = newBlock.index;
    saveState();

    overlay.classList.remove('open');
    submitBtn.disabled = false;
    submitBtn.textContent = '✓ Submit Vote';
    setAlert('success', `Your vote was recorded on Block #${newBlock.index}. Thank you for participating!`);
    navigate('confirmation');
  };
}

async function renderConfirmation() {
  if (!session.voter_id || !session.has_voted) {
    return navigate('dashboard');
  }
  const valid = await isValidChain(state.chain);
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="vc-page">
      <div class="vc-confirmation">
        <div class="vc-confirmation__icon" role="img" aria-label="Vote successfully recorded">✅</div>
        <div class="vc-confirmation__title">Vote Successfully Recorded!</div>
        <div class="vc-confirmation__desc">
          Thank you, <strong>${esc(session.voter_name)}</strong>.
          Your vote has been permanently recorded on the VOTECHAIN blockchain.
        </div>
        ${lastBlockIndex !== null ? `
          <div class="vc-block-ref" role="status">
            <span class="vc-block-ref__label">📦 Block Reference</span>
            <span class="vc-block-ref__val">#${lastBlockIndex}</span>
          </div>` : ''}
        <div class="vc-card vc-card--accent-top vc-card--accent-green" style="margin-bottom:24px;text-align:left;">
          <div class="flex items-center gap-2" style="margin-bottom:6px;">
            <span style="font-size:1.2rem;" aria-hidden="true">🔗</span>
            <div class="vc-card__heading" style="font-size:.95rem;">Blockchain Integrity</div>
          </div>
          ${valid
            ? '<p class="text-sm" style="color:var(--green-dark);font-weight:600;">✓ Chain integrity verified locally in your browser.</p>'
            : '<p class="text-sm" style="color:var(--danger);font-weight:600;">✗ Chain integrity check failed.</p>'}
        </div>
        <div class="vc-alert vc-alert--info" style="text-align:left;margin-bottom:24px;">
          <span aria-hidden="true">🔐</span>
          <span class="text-sm"><strong>Ballot Privacy:</strong> Only a SHA-256 hash of your voter ID is stored in the block.</span>
        </div>
        <div class="flex gap-3" style="justify-content:center;flex-wrap:wrap;">
          <a href="#chain" data-route="chain" class="vc-btn vc-btn--primary">🔗 View Blockchain Ledger</a>
          <a href="#dashboard" data-route="dashboard" class="vc-btn vc-btn--outline">← Return to Dashboard</a>
        </div>
      </div>
    </div>`;
}

async function renderChain() {
  const valid = await isValidChain(state.chain);
  const main = document.getElementById('main-content');

  const visHtml = state.chain.map((b, i) => `
    <div class="vc-vis-block ${b.index === 0 ? 'genesis' : ''}" role="listitem">
      <div class="vc-vis-block__num">${b.index === 0 ? 'Genesis' : '#' + b.index}</div>
      <div class="vc-vis-block__hash">${esc(b.hash.slice(0, 8))}&hellip;</div>
    </div>
    ${i < state.chain.length - 1 ? '<span class="vc-vis-arrow" aria-hidden="true">&rarr;</span>' : ''}`
  ).join('');

  const rowsHtml = state.chain.map(b => `
    <tr class="${b.index === 0 ? 'genesis' : ''}">
      <td><span class="vc-block-num">${b.index === 0 ? '🌱 Genesis' : '#' + b.index}</span></td>
      <td><span class="font-mono text-sm text-muted">${Number(b.timestamp).toFixed(2)}</span></td>
      <td>
        <span class="font-mono text-sm">
          ${b.index === 0
            ? '<em class="text-muted">Genesis block</em>'
            : `candidate_id=${esc(b.vote_data.candidate_id)}<br>voter=<span class="text-muted">${esc(String(b.vote_data.voter_hash).slice(0, 12))}&hellip;</span>`}
        </span>
      </td>
      <td><button type="button" class="vc-hash" data-hash="${esc(b.previous_hash)}">${esc(b.previous_hash.slice(0, 16))}&hellip;</button></td>
      <td><button type="button" class="vc-hash" data-hash="${esc(b.hash)}">${esc(b.hash.slice(0, 16))}&hellip;</button></td>
    </tr>`).join('');

  main.innerHTML = `
    <div class="vc-page">
      <div class="vc-chain-header" role="banner">
        <h1>🔗 Blockchain Ledger</h1>
        <p>Immutable, auditable record of all votes recorded in this election.</p>
        <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;">
          <span class="vc-badge vc-badge--info">🔐 SHA-256 PoW</span>
          <span class="vc-badge ${valid ? 'vc-badge--open' : 'vc-badge--closed'}">${valid ? '✓ Chain Valid' : '✗ Chain Invalid'}</span>
        </div>
      </div>
      <div class="vc-chain-stats">
        <div class="vc-chain-stat-card">
          <div class="vc-chain-stat-card__icon vc-chain-stat-card__icon--blue">📦</div>
          <div><div class="vc-chain-stat-card__num">${state.chain.length}</div><div class="vc-chain-stat-card__lbl">Total Blocks</div></div>
        </div>
        <div class="vc-chain-stat-card">
          <div class="vc-chain-stat-card__icon vc-chain-stat-card__icon--green">🗳️</div>
          <div><div class="vc-chain-stat-card__num">${Math.max(state.chain.length - 1, 0)}</div><div class="vc-chain-stat-card__lbl">Vote Records</div></div>
        </div>
        <div class="vc-chain-stat-card">
          <div class="vc-chain-stat-card__icon vc-chain-stat-card__icon--navy">🔒</div>
          <div><div class="vc-chain-stat-card__num">256-bit</div><div class="vc-chain-stat-card__lbl">Hash Strength</div></div>
        </div>
        <div class="vc-chain-stat-card">
          <div class="vc-chain-stat-card__icon vc-chain-stat-card__icon--blue">⛏️</div>
          <div><div class="vc-chain-stat-card__num">PoW-${DIFFICULTY}</div><div class="vc-chain-stat-card__lbl">Mining Difficulty</div></div>
        </div>
      </div>
      <div class="vc-card" style="margin-bottom:24px;overflow:hidden;">
        <div class="vc-card__title" style="margin-bottom:12px;">Chain Visualisation</div>
        <div class="vc-chain-vis" role="list">${visHtml}</div>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:24px;">
        <button type="button" class="vc-btn vc-btn--primary" id="refreshChainBtn">🔄 Refresh</button>
        <button type="button" class="vc-btn vc-btn--outline" id="validateChainBtn">Validate Integrity</button>
        <button type="button" class="vc-btn vc-btn--ghost" style="background:var(--navy);color:#fff;" id="exportChainBtn">⤓ Export JSON</button>
        <a href="#dashboard" data-route="dashboard" class="vc-btn vc-btn--outline">&larr; Dashboard</a>
      </div>
      <div class="vc-table-wrap">
        <table class="vc-table">
          <thead>
            <tr><th>Block</th><th>Timestamp</th><th>Vote Data</th><th>Previous Hash</th><th>Block Hash</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>`;

  document.querySelectorAll('.vc-hash').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFullHash = btn.dataset.hash;
      document.getElementById('hashValue').textContent = currentFullHash;
      document.getElementById('hashOverlay').classList.add('open');
    });
  });

  document.getElementById('refreshChainBtn').addEventListener('click', () => renderChain());
  document.getElementById('validateChainBtn').addEventListener('click', async e => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Validating…';
    const ok = await isValidChain(state.chain);
    btn.textContent = ok ? '✅ Chain Valid' : '❌ Chain Invalid';
    btn.classList.toggle('vc-btn--green', ok);
    btn.classList.toggle('vc-btn--danger', !ok);
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = 'Validate Integrity';
      btn.classList.remove('vc-btn--green', 'vc-btn--danger');
    }, 3000);
  });

  document.getElementById('exportChainBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.chain, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `votechain_export_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

function renderAdmin() {
  const main = document.getElementById('main-content');
  if (!session.admin_authed) {
    main.innerHTML = `
      <div class="vc-page">
        <div class="vc-admin-header" role="banner">
          <h1>⚙️ Election Administration</h1>
          <p>Manage candidates, voters, and review live election results.</p>
        </div>
        ${renderAlertHtml()}
        <div class="vc-card vc-card--accent-top" style="max-width:420px;margin:0 auto;">
          <div class="text-center" style="margin-bottom:24px;">
            <div style="font-size:2rem;margin-bottom:8px;" aria-hidden="true">🔐</div>
            <div class="vc-card__heading">Administrator Authentication</div>
            <p class="text-muted text-sm" style="margin-top:4px;">Enter your admin password to access the dashboard.</p>
          </div>
          <form id="adminLoginForm">
            <div class="vc-form-group">
              <label class="vc-form-label" for="adminPassword">Admin Password</label>
              <div class="vc-input-wrap">
                <span class="vc-input-icon" aria-hidden="true">🔑</span>
                <input type="password" id="adminPassword" class="vc-form-control" placeholder="Enter admin password" required>
              </div>
            </div>
            <button type="submit" class="vc-btn vc-btn--primary vc-btn--full">Access Dashboard</button>
          </form>
          <div class="vc-creds-box"><strong>Demo Admin Password:</strong> <code>adminpass</code></div>
          <div style="text-align:center;margin-top:16px;">
            <a href="#dashboard" data-route="dashboard" class="text-muted text-sm" style="text-decoration:underline;">&larr; Back to Voter Dashboard</a>
          </div>
        </div>
      </div>`;

    document.getElementById('adminLoginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const pwd = document.getElementById('adminPassword').value;
      if ((await sha256(pwd)) === state.admin_hash) {
        session.admin_authed = true;
        renderAdmin();
      } else {
        setAlert('danger', 'Invalid admin password.');
        renderAdmin();
      }
    });
    return;
  }

  const results = {};
  for (const b of state.chain.slice(1)) {
    const cid = b.vote_data && b.vote_data.candidate_id;
    if (cid) results[cid] = (results[cid] || 0) + 1;
  }
  const totalVotes = Object.values(results).reduce((a, b) => a + b, 0);
  const participated = state.voters.filter(v => v.has_voted).length;
  const turnout = state.voters.length ? ((totalVotes / state.voters.length) * 100).toFixed(1) : '0.0';

  const resultCards = totalVotes
    ? Object.entries(results).map(([cid, cnt]) => {
        const cand = state.candidates.find(c => c.id === Number(cid));
        const pct = ((cnt / totalVotes) * 100).toFixed(1);
        return `
          <div class="vc-result-card">
            <div class="vc-result-card__name">${esc(cand ? cand.name : `Candidate #${cid}`)}</div>
            <div class="vc-result-card__count">${cnt}</div>
            <div class="vc-result-card__pct">${pct}% of votes</div>
            <div class="vc-progress"><div class="vc-progress__fill" style="width:${pct}%"></div></div>
          </div>`;
      }).join('')
    : '<p class="text-muted text-center" style="padding:24px 0;">No votes have been cast yet.</p>';

  main.innerHTML = `
    <div class="vc-page">
      <div class="vc-admin-header" role="banner">
        <h1>⚙️ Election Administration</h1>
        <p>Manage candidates, voters, and review live election results.</p>
      </div>
      ${renderAlertHtml()}
      <div class="vc-admin-stats">
        <div class="vc-admin-stat"><div class="vc-admin-stat__num">${state.candidates.length}</div><div class="vc-admin-stat__lbl">Candidates</div><div class="vc-admin-stat__sub">Registered</div></div>
        <div class="vc-admin-stat"><div class="vc-admin-stat__num">${state.voters.length}</div><div class="vc-admin-stat__lbl">Voters</div><div class="vc-admin-stat__sub">Registered</div></div>
        <div class="vc-admin-stat"><div class="vc-admin-stat__num">${totalVotes}</div><div class="vc-admin-stat__lbl">Votes Cast</div><div class="vc-admin-stat__sub">${turnout}% turnout</div></div>
        <div class="vc-admin-stat"><div class="vc-admin-stat__num">${participated}</div><div class="vc-admin-stat__lbl">Participated</div><div class="vc-admin-stat__sub">Live count</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;" class="admin-cols">
        <div class="vc-card vc-card--accent-top">
          <div class="vc-card__heading" style="margin-bottom:16px;">➕ Add Candidate</div>
          <form id="addCandForm">
            <div class="vc-form-group">
              <label class="vc-form-label" for="candName">Candidate Name</label>
              <input type="text" id="candName" class="vc-form-control" placeholder="Full candidate name" required>
            </div>
            <button type="submit" class="vc-btn vc-btn--primary">Add Candidate</button>
          </form>
        </div>
        <div class="vc-card vc-card--accent-top">
          <div class="vc-card__heading" style="margin-bottom:16px;">➕ Register Voter</div>
          <form id="addVoterForm">
            <div class="vc-form-group"><label class="vc-form-label" for="vId">Voter ID</label><input type="text" id="vId" class="vc-form-control" required></div>
            <div class="vc-form-group"><label class="vc-form-label" for="vName">Full Name</label><input type="text" id="vName" class="vc-form-control" required></div>
            <div class="vc-form-group"><label class="vc-form-label" for="vSecret">Security Code</label><input type="password" id="vSecret" class="vc-form-control" required></div>
            <button type="submit" class="vc-btn vc-btn--primary">Register Voter</button>
          </form>
        </div>
      </div>
      <div class="vc-card" style="margin-top:24px;">
        <div class="vc-card__heading" style="margin-bottom:16px;">📊 Live Election Results</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;">${resultCards}</div>
      </div>
      <div style="text-align:center;margin-top:28px;">
        <a href="#dashboard" data-route="dashboard" class="vc-btn vc-btn--outline">&larr; Voter Dashboard</a>
        <a href="#chain" data-route="chain" class="vc-btn vc-btn--outline" style="margin-left:12px;">🔗 Blockchain Ledger</a>
      </div>
    </div>`;

  document.getElementById('addCandForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('candName').value.trim();
    if (!name) return;
    const nextId = state.candidates.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    state.candidates.push({ id: nextId, name });
    saveState();
    setAlert('success', `Candidate "${name}" added successfully.`);
    renderAdmin();
  });

  document.getElementById('addVoterForm').addEventListener('submit', async e => {
    e.preventDefault();
    const voter_id = document.getElementById('vId').value.trim();
    const name = document.getElementById('vName').value.trim();
    const secret = document.getElementById('vSecret').value.trim();
    if (!voter_id || !name || !secret) return;
    if (state.voters.some(v => v.voter_id === voter_id)) {
      setAlert('warning', 'That Voter ID is already registered.');
      return renderAdmin();
    }
    state.voters.push({ voter_id, name, secret_hash: await sha256(secret), has_voted: false });
    saveState();
    setAlert('success', `Voter "${name}" (${voter_id}) registered successfully.`);
    renderAdmin();
  });
}

async function navigate(route) {
  currentRoute = route || 'dashboard';
  if (location.hash.replace('#', '') !== currentRoute) {
    history.replaceState(null, '', `#${currentRoute}`);
  }
  syncSessionFromState();
  renderNav();

  if (currentRoute === 'login') return renderLogin();
  if (currentRoute === 'vote') return renderVote();
  if (currentRoute === 'confirmation') return renderConfirmation();
  if (currentRoute === 'chain') return renderChain();
  if (currentRoute === 'admin') return renderAdmin();
  return renderDashboard();
}

document.addEventListener('click', e => {
  const link = e.target.closest('[data-route]');
  if (!link) return;
  e.preventDefault();
  navigate(link.dataset.route);
});

window.addEventListener('hashchange', () => {
  const route = location.hash.replace('#', '') || 'dashboard';
  navigate(route);
});

document.addEventListener('DOMContentLoaded', async () => {
  await loadState();

  // Global modal hooks
  document.getElementById('confirmCancelBtn').addEventListener('click', () => {
    document.getElementById('confirmOverlay').classList.remove('open');
  });
  document.getElementById('confirmOverlay').addEventListener('click', e => {
    if (e.target.id === 'confirmOverlay') e.target.classList.remove('open');
  });
  document.getElementById('closeHashBtn').addEventListener('click', () => {
    document.getElementById('hashOverlay').classList.remove('open');
  });
  document.getElementById('hashOverlay').addEventListener('click', e => {
    if (e.target.id === 'hashOverlay') e.target.classList.remove('open');
  });
  document.getElementById('copyHashBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(currentFullHash).then(() => {
      const btn = document.getElementById('copyHashBtn');
      btn.textContent = 'Copied!';
      setTimeout(() => (btn.textContent = 'Copy'), 1800);
    });
  });

  document.getElementById('navHamburger').addEventListener('click', () => {
    const links = document.getElementById('navLinks');
    const open = links.style.display === 'flex';
    links.style.display = open ? '' : 'flex';
    links.style.flexDirection = 'column';
    links.style.position = 'absolute';
    links.style.top = '64px';
    links.style.left = '0';
    links.style.right = '0';
    links.style.background = '#101B35';
    links.style.padding = '16px';
    links.style.zIndex = '300';
  });

  document.getElementById('resetDemoBtn').addEventListener('click', async () => {
    localStorage.removeItem(STORAGE_KEY);
    session = { voter_id: null, voter_name: null, has_voted: false, admin_authed: false };
    lastBlockIndex = null;
    await loadState();
    setAlert('info', 'Demo blockchain and voter list reset to initial state.');
    navigate('dashboard');
  });

  const initialRoute = location.hash.replace('#', '') || 'dashboard';
  navigate(initialRoute);
});
