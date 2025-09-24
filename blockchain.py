import time
import hashlib
import json

class Block:
    def __init__(self, index, timestamp, vote_data, previous_hash, nonce=0):
        self.index = index
        self.timestamp = timestamp  
        #timestamp used so that if a hacker tries to breach with the data it cannot match that timestamp.
        self.vote_data = vote_data  # dictionary {voter_hash, candidate_id}
        self.previous_hash = previous_hash
        #how blockchain works
        self.nonce = nonce
        self.hash = self.compute_hash()

# json.dumps makes it into 
    def compute_hash(self):
        block_string = json.dumps({
            'index': self.index,
            'timestamp': self.timestamp,
            'vote_data': self.vote_data,
            'previous_hash': self.previous_hash,
            'nonce': self.nonce
        }, sort_keys=True).encode()
        return hashlib.sha256(block_string).hexdigest()

class Blockchain:
    difficulty = 3 

    def __init__(self):
        self.chain = []
        self.create_genesis_block()

    def create_genesis_block(self):
        genesis_block = Block(0, time.time(), {"genesis": True}, "0")
        self.chain.append(genesis_block)

    def last_block(self):
        return self.chain[-1]

    def proof_of_work(self, block):
        block.nonce = 0
        computed_hash = block.compute_hash()
        while not computed_hash.startswith('0' * Blockchain.difficulty):
            block.nonce += 1
            computed_hash = block.compute_hash()
        return computed_hash

    def add_block(self, vote_data):
        prev = self.last_block()
        index = prev.index + 1
        timestamp = time.time()
        new_block = Block(index, timestamp, vote_data, prev.hash)
        new_block.hash = self.proof_of_work(new_block)
        self.chain.append(new_block)
        return new_block

    def is_valid_chain(self):
        for i in range(1, len(self.chain)):
            prev = self.chain[i-1]
            curr = self.chain[i]
            if curr.previous_hash != prev.hash:
                return False
            if curr.compute_hash() != curr.hash:
                return False
            if not curr.hash.startswith('0' * Blockchain.difficulty):
                return False
        return True

    def to_list(self):
        return [
            {
                "index": b.index,
                "timestamp": b.timestamp,
                "vote_data": b.vote_data,
                "previous_hash": b.previous_hash,
                "nonce": b.nonce,
                "hash": b.hash
            }
            for b in self.chain
        ]
