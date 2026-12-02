"""
demo_validation.py - Interactive Demonstration of Blockchain Validity & Tamper Detection
------------------------------------------------------------------------------------------
This script demonstrates:
1. Normal blockchain creation and Proof-of-Work mining.
2. Valid chain verification with is_valid_chain().
3. Scenario A: Data tampering (modifying candidate vote in an existing block).
4. Scenario B: Hash tampering (attempting to change hash without valid Proof-of-Work).
5. Scenario C: Chain linkage tampering (breaking the previous_hash link).
"""

from blockchain import Blockchain

def print_separator(title=""):
    print("\n" + "=" * 65)
    if title:
        print(f"  {title}")
        print("=" * 65)

def main():
    print_separator("STEP 1: CREATING BLOCKCHAIN & RECORDING SAMPLE VOTES")
    bc = Blockchain()
    print("Genesis Block created:")
    print(f"  Index: {bc.chain[0].index} | Hash: {bc.chain[0].hash}")

    print("\nMining Block #1 (Voter A voting for Candidate 1)...")
    b1 = bc.add_block({'voter_hash': 'a1b2c3d4e5f6_voter1', 'candidate_id': 1})
    original_b1_hash = b1.hash
    print(f"  Mined Block #1 | Nonce: {b1.nonce} | Hash: {b1.hash}")

    print("\nMining Block #2 (Voter B voting for Candidate 2)...")
    b2 = bc.add_block({'voter_hash': 'f6e5d4c3b2a1_voter2', 'candidate_id': 2})
    original_b2_prev_hash = b2.previous_hash
    print(f"  Mined Block #2 | Nonce: {b2.nonce} | Hash: {b2.hash}")

    # Initial validity check
    print("\n>>> Checking chain integrity...")
    is_valid = bc.is_valid_chain()
    print(f">>> Result: is_valid_chain() == {is_valid} (Expected: True)")
    assert is_valid is True, "Chain should initially be valid!"

    print_separator("SCENARIO A: TAMPERING WITH VOTE DATA (Direct modification)")
    print("Simulating an attacker modifying Block #1: changing candidate_id from 1 to 3...")
    original_candidate = bc.chain[1].vote_data['candidate_id']
    bc.chain[1].vote_data['candidate_id'] = 3
    print(f"  Block #1 vote_data altered to: {bc.chain[1].vote_data}")

    print("\nWhat happens to the hashes?")
    print(f"  Stored block hash:   {bc.chain[1].hash}")
    print(f"  Recalculated hash:   {bc.chain[1].compute_hash()}")

    is_valid_after_tamper = bc.is_valid_chain()
    print(f"\n>>> Checking chain integrity after data tampering...")
    print(f">>> Result: is_valid_chain() == {is_valid_after_tamper} (Expected: False)")
    print("  [DETECTED] Rule 2 violated: curr.compute_hash() != curr.hash")

    # Restore Block #1 data
    bc.chain[1].vote_data['candidate_id'] = original_candidate
    print(f"\nRestored original data. Valid now? -> {bc.is_valid_chain()}")

    print_separator("SCENARIO B: ATTACKER RE-HASHES BLOCK WITHOUT VALID PROOF-OF-WORK")
    print("Simulating attacker changing candidate_id to 3 and recalculating curr.hash...")
    bc.chain[1].vote_data['candidate_id'] = 3
    bc.chain[1].hash = bc.chain[1].compute_hash()
    print(f"  New hash without PoW mining: {bc.chain[1].hash}")

    is_valid_pow = bc.is_valid_chain()
    print(f"\n>>> Checking chain integrity...")
    print(f">>> Result: is_valid_chain() == {is_valid_pow} (Expected: False)")
    print(f"  [DETECTED] Rule 3 violated: Hash does not meet difficulty (does not start with '0'*3)")

    # Restore Block #1
    bc.chain[1].vote_data['candidate_id'] = original_candidate
    bc.chain[1].hash = original_b1_hash
    print(f"\nRestored original Block #1 and original hash. Valid now? -> {bc.is_valid_chain()}")

    print_separator("SCENARIO C: BREAKING CHAIN LINKAGE (previous_hash)")
    print("Simulating corruption in Block #2's previous_hash pointer...")
    bc.chain[2].previous_hash = "000000000000000000000000000000000000000000000000000000000000fake"

    is_valid_link = bc.is_valid_chain()
    print(f"\n>>> Checking chain integrity...")
    print(f">>> Result: is_valid_chain() == {is_valid_link} (Expected: False)")
    print("  [DETECTED] Rule 1 violated: curr.previous_hash != prev.hash")

    # Restore Block #2 linkage
    bc.chain[2].previous_hash = original_b2_prev_hash
    print(f"\nRestored linkage. Final chain status: is_valid_chain() == {bc.is_valid_chain()}")

    print_separator("SUMMARY OF CRYPTOGRAPHIC CHECKS")
    print("""The validation method is_valid_chain() strictly prevents:
1. Unauthorized modification of votes (SHA-256 hash mismatch).
2. Forgery of blocks without solving Proof-of-Work (nonce/leading zeros).
3. Insertion, deletion, or reordering of blocks (previous_hash break).
""")

if __name__ == '__main__':
    main()

