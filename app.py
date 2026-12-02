from flask import Flask, render_template, request, redirect, url_for, flash, jsonify, session
import sqlite3
import hashlib
from blockchain import Blockchain
import os

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-secret-key")
DB = 'db.sqlite3'

# global blockchain (in-memory for this demo)
if not os.path.exists('db.sqlite3'):
    print("No DB found. Run init_db.py first.")
blockchain = Blockchain()

def get_db_conn():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn

@app.route('/')
def home():
    conn = get_db_conn()
    candidates = conn.execute('SELECT * FROM candidates').fetchall()
    conn.close()
    voter_id   = session.get('voter_id')
    voter_name = session.get('voter_name', voter_id)
    has_voted  = session.get('has_voted', False)
    # Live blockchain stats for dashboard card
    chain_length = len(blockchain.chain)
    chain_valid  = blockchain.is_valid_chain()
    return render_template(
        'index.html',
        candidates=candidates,
        voter_id=voter_id,
        voter_name=voter_name,
        has_voted=has_voted,
        chain_length=chain_length,
        chain_valid=chain_valid
    )

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'GET':
        return render_template('login.html')
    voter_id    = request.form['voter_id'].strip()
    secret      = request.form['secret'].strip()
    secret_hash = hashlib.sha256(secret.encode()).hexdigest()
    conn  = get_db_conn()
    voter = conn.execute('SELECT * FROM voters WHERE voter_id=?', (voter_id,)).fetchone()
    if not voter:
        flash('Voter ID not found.', 'danger')
        conn.close()
        return redirect(url_for('login'))
    if voter['secret_hash'] != secret_hash:
        flash('Invalid credentials. Please try again.', 'danger')
        conn.close()
        return redirect(url_for('login'))
    if voter['has_voted']:
        flash('You have already cast your vote in this election.', 'warning')
        conn.close()
        return redirect(url_for('login'))
    # Store minimal info in session (no secret, no hash)
    session['voter_id']   = voter_id
    session['voter_name'] = voter['name']
    session['has_voted']  = bool(voter['has_voted'])
    conn.close()
    flash(f'Welcome, {voter["name"]}! Please cast your vote below.', 'success')
    return redirect(url_for('home'))

@app.route('/logout')
def logout():
    session.clear()
    flash('You have been logged out.', 'success')
    return redirect(url_for('login'))

@app.route('/vote', methods=['GET', 'POST'])
def vote():
    voter_id = session.get('voter_id')
    if not voter_id:
        flash('Please log in to vote.', 'danger')
        return redirect(url_for('login'))
    # Re-check DB to prevent session tampering
    conn  = get_db_conn()
    voter = conn.execute('SELECT * FROM voters WHERE voter_id=?', (voter_id,)).fetchone()
    if not voter:
        conn.close()
        session.clear()
        flash('Voter record not found.', 'danger')
        return redirect(url_for('login'))
    if voter['has_voted']:
        conn.close()
        session['has_voted'] = True
        flash('You have already cast your vote.', 'warning')
        return redirect(url_for('home'))
    candidates = conn.execute('SELECT * FROM candidates').fetchall()
    conn.close()
    if request.method == 'GET':
        return render_template('vote.html',
                               candidates=candidates,
                               voter_id=voter_id,
                               voter_name=session.get('voter_name', voter_id))
    candidate_id = request.form.get('candidate')
    if not candidate_id:
        flash('Please select a candidate before submitting.', 'warning')
        return redirect(url_for('vote'))
    voter_hash = hashlib.sha256(voter_id.encode()).hexdigest()
    vote_data  = {'voter_hash': voter_hash, 'candidate_id': int(candidate_id)}
    new_block  = blockchain.add_block(vote_data)
    conn = get_db_conn()
    conn.execute('UPDATE voters SET has_voted=1 WHERE voter_id=?', (voter_id,))
    conn.commit()
    conn.close()
    session['has_voted'] = True
    flash(f'Your vote was recorded on Block #{new_block.index}. Thank you for participating!', 'success')
    return redirect(url_for('confirmation', block_index=new_block.index))

@app.route('/confirmation')
def confirmation():
    voter_id    = session.get('voter_id')
    voter_name  = session.get('voter_name', voter_id)
    has_voted   = session.get('has_voted', False)
    block_index = request.args.get('block_index', type=int)
    if not voter_id or not has_voted:
        return redirect(url_for('home'))
    return render_template('confirmation.html',
                           voter_name=voter_name,
                           block_index=block_index,
                           chain_valid=blockchain.is_valid_chain())

@app.route('/admin', methods=['GET', 'POST'])
def admin():
    if request.method == 'POST':
        password = request.form['password']
        pwd_hash = hashlib.sha256(password.encode()).hexdigest()
        conn  = get_db_conn()
        admin_row = conn.execute('SELECT * FROM admin WHERE id=1').fetchone()
        conn.close()
        if admin_row and admin_row['password_hash'] == pwd_hash:
            conn       = get_db_conn()
            candidates = conn.execute('SELECT * FROM candidates').fetchall()
            voters     = conn.execute('SELECT voter_id, name, has_voted FROM voters').fetchall()
            conn.close()
            results = {}
            for b in blockchain.chain[1:]:
                cid = b.vote_data.get('candidate_id')
                if cid:
                    results[cid] = results.get(cid, 0) + 1
            return render_template('admin.html',
                                   candidates=candidates,
                                   voters=voters,
                                   results=results)
        else:
            flash('Invalid admin password.', 'danger')
            return redirect(url_for('admin'))
    return render_template('admin.html', candidates=None, voters=None, results=None)

@app.route('/admin/add_candidate', methods=['POST'])
def add_candidate():
    name = request.form['name'].strip()
    if not name:
        flash('Candidate name is required.', 'warning')
        return redirect(url_for('admin'))
    conn = get_db_conn()
    conn.execute('INSERT INTO candidates (name) VALUES (?)', (name,))
    conn.commit()
    conn.close()
    flash(f'Candidate "{name}" added successfully.', 'success')
    return redirect(url_for('admin'))

@app.route('/admin/add_voter', methods=['POST'])
def add_voter():
    voter_id = request.form.get('voter_id', '').strip()
    name     = request.form.get('name', '').strip()
    secret   = request.form.get('secret', '').strip()
    if not voter_id or not name or not secret:
        flash('Voter ID, name, and security code are all required.', 'warning')
        return redirect(url_for('admin'))
    secret_hash = hashlib.sha256(secret.encode()).hexdigest()
    conn = get_db_conn()
    try:
        conn.execute(
            'INSERT INTO voters (voter_id, name, secret_hash) VALUES (?, ?, ?)',
            (voter_id, name, secret_hash)
        )
        conn.commit()
    except sqlite3.IntegrityError:
        flash('That Voter ID is already registered.', 'warning')
        conn.close()
        return redirect(url_for('admin'))
    conn.close()
    flash(f'Voter "{name}" ({voter_id}) registered successfully.', 'success')
    return redirect(url_for('admin'))

@app.route('/chain')
def view_chain():
    chain_list = blockchain.to_list()
    chain_valid = blockchain.is_valid_chain()
    return render_template('chain.html', chain=chain_list, chain_valid=chain_valid)

@app.route('/api/chain')
def api_chain():
    return jsonify(blockchain.to_list())

@app.route('/api/valid')
def api_valid():
    return jsonify({'is_valid': blockchain.is_valid_chain()})

if __name__ == '__main__':
    app.run(debug=True)
