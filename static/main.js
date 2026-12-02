/* VOTECHAIN — main.js */

// ---------- Candidate selection ----------
function initCandidateCards() {
  document.querySelectorAll('.vc-candidate').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.vc-candidate').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      const radio = card.querySelector('input[type=radio]');
      if (radio) radio.checked = true;
    });
    // Keyboard accessibility
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    });
  });
}

// ---------- Vote confirmation modal ----------
function initVoteConfirmModal() {
  const form    = document.getElementById('voteForm');
  const modal   = document.getElementById('confirmModal');
  const overlay = document.getElementById('confirmOverlay');
  const selName = document.getElementById('selectedCandidateName');
  const submitBtn = document.getElementById('confirmSubmitBtn');

  if (!form || !modal) return;

  form.addEventListener('submit', e => {
    const radio = form.querySelector('input[type=radio]:checked');
    if (!radio) {
      e.preventDefault();
      alert('Please select a candidate before submitting.');
      return;
    }
    e.preventDefault();
    // Show candidate name in confirmation
    const card = radio.closest('.vc-candidate');
    const name = card ? card.querySelector('.vc-candidate__name')?.textContent : 'Your selection';
    if (selName) selName.textContent = name;
    overlay.classList.add('open');
  });

  // Cancel
  document.getElementById('confirmCancelBtn')?.addEventListener('click', () => {
    overlay.classList.remove('open');
  });

  // Close on overlay click
  overlay?.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.remove('open');
  });

  // Confirm: actually submit the form
  submitBtn?.addEventListener('click', () => {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';
    form.submit();
  });
}

// ---------- Hash modal (chain page) ----------
function initHashModal() {
  const overlay = document.getElementById('hashOverlay');
  const hashEl  = document.getElementById('hashValue');
  let current   = '';

  window.showFullHash = hash => {
    current = hash;
    if (hashEl) hashEl.textContent = hash;
    if (overlay) overlay.classList.add('open');
  };

  overlay?.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
  document.getElementById('closeHashBtn')?.addEventListener('click', () => overlay.classList.remove('open'));
  document.getElementById('copyHashBtn')?.addEventListener('click', () => {
    navigator.clipboard.writeText(current).then(() => {
      const btn = document.getElementById('copyHashBtn');
      btn.textContent = 'Copied!';
      setTimeout(() => btn.textContent = 'Copy', 1800);
    });
  });
}

// ---------- Chain page: validate via API ----------
function initChainValidate() {
  const btn = document.getElementById('validateChainBtn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    btn.disabled = true;
    btn.textContent = 'Validating…';
    fetch('/api/valid')
      .then(r => r.json())
      .then(d => {
        btn.textContent = d.is_valid ? '✅ Chain Valid' : '❌ Chain Invalid';
        btn.classList.toggle('vc-btn--green', d.is_valid);
        btn.classList.toggle('vc-btn--danger', !d.is_valid);
      })
      .catch(() => { btn.textContent = 'Error'; })
      .finally(() => { setTimeout(() => { btn.disabled = false; btn.textContent = 'Validate Integrity'; btn.classList.remove('vc-btn--green','vc-btn--danger'); }, 3000); });
  });
}

// ---------- Chain page: export ----------
window.exportChain = function() {
  fetch('/api/chain')
    .then(r => r.json())
    .then(data => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url;
      a.download = `votechain_export_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
};

// ---------- Mobile nav toggle ----------
function initMobileNav() {
  const hamburger = document.getElementById('navHamburger');
  const links     = document.getElementById('navLinks');
  if (!hamburger || !links) return;
  hamburger.addEventListener('click', () => {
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
}

// ---------- Flash auto-dismiss ----------
function initFlashDismiss() {
  setTimeout(() => {
    document.querySelectorAll('.vc-alert').forEach(el => {
      el.style.transition = 'opacity .5s';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 500);
    });
  }, 6000);
}

// ---------- Login button loading state ----------
function initLoginForm() {
  const form = document.getElementById('loginForm');
  const btn  = document.getElementById('loginBtn');
  if (!form || !btn) return;
  form.addEventListener('submit', () => {
    btn.disabled = true;
    btn.textContent = 'Authenticating…';
  });
}

// ---------- Boot ----------
document.addEventListener('DOMContentLoaded', () => {
  initCandidateCards();
  initVoteConfirmModal();
  initHashModal();
  initChainValidate();
  initMobileNav();
  initFlashDismiss();
  initLoginForm();
  console.log('VOTECHAIN loaded');
});
