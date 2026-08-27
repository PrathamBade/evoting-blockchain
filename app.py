from flask import Flask, render_template, request, redirect, url_for, flash, jsonify
import sqlite3
import hashlib
from blockchain import Blockchain
import os
# render_templates is used to load html contents
# request used to handle sesucre login sessions
# redirect used to handle leading users to another page.
# jsonify converts to json file.
app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-secret-key")
DB = 'db.sqlite3'

# global blockchain (in-memory for this demo)
if not os.path.exists('db.sqlite3'):
    print("No DB found. Run init_db.py first.")
blockchain = Blockchain()
#creates global object for blockchain 

def get_db_conn():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    #row_factory makes query results behave like dictionaries.
    return conn

@app.route('/')
def home():
    conn = get_db_conn()
    candidates = conn.execute('SELECT * FROM candidates').fetchall()
    conn.close()
    return render_template('index.html', candidates=candidates)

@app.route('/login', methods=['GET','POST'])
def login():
    if request.method == 'GET':
        return render_template('login.html')
    voter_id = request.form['voter_id'].strip()
    secret = request.form['secret'].strip()
    secret_hash = hashlib.sha256(secret.encode()).hexdigest()
    conn = get_db_conn()
    voter = conn.execute('SELECT * FROM voters WHERE voter_id=?', (voter_id,)).fetchone()
    if not voter:
        flash('Voter ID not found', 'danger')
        conn.close()
        return redirect(url_for('login'))
    if voter['secret_hash'] != secret_hash:
        flash('Invalid credentials', 'danger')
        conn.close()
        return redirect(url_for('login'))
    if voter['has_voted']:
        flash('You have already voted', 'danger')
        conn.close()
        return redirect(url_for('login'))

    conn.close()
    return redirect(url_for('vote', voter_id=voter_id))

@app.route('/vote', methods=['GET','POST'])
def vote():
    voter_id = request.args.get('voter_id')
    if not voter_id:
        flash('Invalid access to vote', 'danger')
        return redirect(url_for('login'))
    conn = get_db_conn()
    candidates = conn.execute('SELECT * FROM candidates').fetchall()
    conn.close()
    if request.method == 'GET':
        return render_template('index.html', candidates=candidates, voter_id=voter_id)
    candidate_id = request.form.get('candidate')
    # basic validation
    if not candidate_id:
        flash('Choose a candidate', 'warning')
        return redirect(url_for('vote', voter_id=voter_id))
    # build vote_data — store only voter hash to avoid storing raw id
    voter_hash = hashlib.sha256(voter_id.encode()).hexdigest()
    vote_data = {'voter_hash': voter_hash, 'candidate_id': int(candidate_id)}
    new_block = blockchain.add_block(vote_data)
    # mark voter as voted in DB
    conn = get_db_conn()
    conn.execute('UPDATE voters SET has_voted=1 WHERE voter_id=?', (voter_id,))
    conn.commit()
    conn.close()
    flash(f'Vote cast successfully! Block #{new_block.index} created.', 'success')
    return redirect(url_for('home'))

@app.route('/admin', methods=['GET','POST'])
def admin():
    # simple admin auth by POSTing password (not session-persistent here)
    if request.method == 'POST':
        password = request.form['password']
        pwd_hash = hashlib.sha256(password.encode()).hexdigest()
        conn = get_db_conn()
        admin = conn.execute('SELECT * FROM admin WHERE id=1').fetchone()
        conn.close()
        if admin and admin['password_hash'] == pwd_hash:
            # show admin UI
            conn = get_db_conn()
            candidates = conn.execute('SELECT * FROM candidates').fetchall()
            voters = conn.execute('SELECT voter_id, name, has_voted FROM voters').fetchall()
            conn.close()
            # compute results from blockchain
            results = {}
            for b in blockchain.chain[1:]:
                cid = b.vote_data.get('candidate_id')
                if cid:
                    results[cid] = results.get(cid, 0) + 1
            return render_template('admin.html', candidates=candidates, voters=voters, results=results)
        else:
            flash('Invalid admin password', 'danger')
            return redirect(url_for('admin'))
    return render_template('admin.html', candidates=None, voters=None, results=None)

@app.route('/admin/add_candidate', methods=['POST'])
def add_candidate():
    name = request.form['name'].strip()
    if not name:
        flash('Candidate name required', 'warning')
        return redirect(url_for('admin'))
    conn = get_db_conn()
    conn.execute('INSERT INTO candidates (name) VALUES (?)', (name,))
    conn.commit()
    conn.close()
    flash('Candidate added', 'success')
    return redirect(url_for('admin'))

@app.route('/admin/add_voter', methods=['POST'])
def add_voter():
    voter_id = request.form.get('voter_id', '').strip()
    name = request.form.get('name', '').strip()
    secret = request.form.get('secret', '').strip()

    if not voter_id or not name or not secret:
        flash('Voter ID, name, and security code are required', 'warning')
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
        flash('That voter ID is already registered', 'warning')
        conn.close()
        return redirect(url_for('admin'))
    conn.close()
    flash(f'Voter {voter_id} added successfully', 'success')
    return redirect(url_for('admin'))

@app.route('/chain')
def view_chain():
    chain_list = blockchain.to_list()
    return render_template('chain.html', chain=chain_list)

@app.route('/api/chain')
def api_chain():
    return jsonify(blockchain.to_list())

@app.route('/api/valid')
def api_valid():
    return jsonify({'is_valid': blockchain.is_valid_chain()})

if __name__ == '__main__':
    app.run(debug=True)
