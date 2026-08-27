import sqlite3
import os
import hashlib

DB = 'db.sqlite3'

if os.path.exists(DB):
    print("Deleting old DB for fresh init...")
    os.remove(DB)

conn = sqlite3.connect(DB)
c = conn.cursor()

# voters: id text, name, secret_hash, has_voted (0/1)
c.execute('''
CREATE TABLE voters (
    voter_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    secret_hash TEXT NOT NULL,
    has_voted INTEGER DEFAULT 0
)
''')


c.execute('''
CREATE TABLE candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
)
''')


c.execute('''
CREATE TABLE admin (
    id INTEGER PRIMARY KEY,
    password_hash TEXT NOT NULL
)
''')

candidates = [('BJP',), ('Congress',), ('AAP',)]
c.executemany('INSERT INTO candidates (name) VALUES (?)', candidates)


voters = [
    ('voter1', 'Pratham Bade', hashlib.sha256('pass1'.encode()).hexdigest(), 0),
    ('voter2', 'Hello world', hashlib.sha256('pass2'.encode()).hexdigest(), 0),
    ('voter3', 'Koi to vote krdo', hashlib.sha256('pass3'.encode()).hexdigest(), 0)
]
c.executemany('INSERT INTO voters (voter_id, name, secret_hash, has_voted) VALUES (?,?,?,?)', voters)

# admin password 'adminpass'
admin_hash = hashlib.sha256('adminpass'.encode()).hexdigest()
c.execute('INSERT INTO admin (id, password_hash) VALUES (1,?)', (admin_hash,))

conn.commit()
conn.close()
print("DB initialized with sample voters and candidates.")
print("Admin password: adminpass")
print("Sample voters: voter1/pass1, voter2/pass2, voter3/pass3")
