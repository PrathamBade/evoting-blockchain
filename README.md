# Educational E-Voting (Blockchain) Demo

## What this is
A local demo of an e-voting system that records votes in a simple proof-of-work blockchain (single-node). Intended for learning only — not for real elections.

## Setup (Linux / Mac / Windows w/ WSL)
1. Create a Python venv and activate it:
   python -m venv venv
   source venv/bin/activate   # (Windows: venv\Scripts\activate)

2. Install dependencies:
   pip install -r requirements.txt

3. Initialize database (creates sample voters and candidates):
   python init_db.py

4. Run the app:
   python app.py

5. Open in browser:
   http://127.0.0.1:5000/
   Login as voter: /login (sample voters in init_db.py)
   Admin: /admin (password 'adminpass' by default)

## Files of interest
- `blockchain.py` : simple PoW blockchain
- `app.py` : Flask app, routes for voting and admin
- `init_db.py` : initializes `db.sqlite3` with sample voters, candidates, and admin
- `templates/` & `static/` : VOTECHAIN Flask UI
- `docs/` : static client-side VOTECHAIN demo for GitHub Pages (uses Web Crypto SHA-256 + `localStorage`)
- `Procfile` & `render.yaml` : production deployment config for Render / Railway (`gunicorn app:app`)

## Deployment

### GitHub Pages (Static Client-Side Demo)
GitHub Pages only serves static HTML/CSS/JS and cannot execute Python/Flask/SQLite. The `docs/` directory provides an interactive browser-based demo of VOTECHAIN deployed via `.github/workflows/pages.yml`.
- In your GitHub repository: **Settings → Pages → Build and deployment → Source: GitHub Actions** (or **Deploy from a branch → `main` / `/docs`**).

### Full Flask + SQLite Backend (Render / Railway)
1. Push this repository to GitHub.
2. Connect the repository on [Render](https://render.com) (Blueprint uses `render.yaml`) or Railway (`Procfile`).
3. The server automatically runs `init_db.py` on build and binds `gunicorn app:app`.

## Important notes & limitations
- This is a single-node blockchain — no distributed consensus or tamperproof network.
- Voter "secrets" are simple hashed strings here. In real systems you need strong authentication, anonymity, and legal safeguards.
- Results are computed from the in-memory chain; in practice you'd persist chain storage and run multiple nodes.
- Do NOT use this for real voting without security review and improvements.

## Want enhancements?
- Add digital signatures for voters (ECDSA).
- Replace PoW with a permissioned consensus (e.g., Raft) for a private network.
- Store chain on disk or in DB.
- Add HTTPS, sessions, and stronger authentication.
