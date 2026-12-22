"""Run: python3 independent-verify.py  (needs the cryptography package)."""
import json, hashlib, os, urllib.request
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.exceptions import InvalidSignature
import base64
out=os.path.dirname(os.path.abspath(__file__))+"/"; base=out+"../../../"
signed=json.load(open(out+"receipt.json")); rb=json.load(open(out+"database-readback.json")); j=json.load(open(out+"journey.json"))
committed=json.load(open(base+"shared/receipt-key.json"))["publicKey"]
live=json.load(urllib.request.urlopen(j["target"]+"/api/receipt-key"))["publicKey"]
canon=lambda v: json.dumps(v,sort_keys=True,separators=(",",":"),ensure_ascii=False)
def signature_ok(body, digest, sig):
    if hashlib.sha256(canon(body).encode()).hexdigest()!=digest: return False
    x=committed["x"]+"="*(-len(committed["x"])%4)
    try: Ed25519PublicKey.from_public_bytes(base64.urlsafe_b64decode(x)).verify(bytes.fromhex(sig), digest.encode()); return True
    except InvalidSignature: return False
r=signed["receipt"]; f=r["form"]; q=rb["request"][0]; e=rb["effectsForThisCase"][0]
keys=["requestId","lampId","expectedVersion","draftId","draftRevision","reason","priority","action"]
forged=dict(r, status="CANCELED")
checks=[
 ("live public key equals the committed one", live==committed),
 ("digest and Ed25519 signature", signature_ok(r, signed["digest"], signed["signature"])),
 ("an altered copy is rejected", not signature_ok(forged, signed["digest"], signed["signature"])),
 ("form hashes to its seal", hashlib.sha256(canon({k:f[k] for k in keys}).encode()).hexdigest()==f["hash"]),
 ("seal matches the database", f["hash"]==q["form_hash"]),
 ("verdict matches the database", r["status"]==q["status"]=="COMPLETED"),
 ("one effect in receipt and database", r["effectCount"]==1 and len(rb["effectsForThisCase"])==1 and rb["effectCountForThisLamp"]==1),
 ("effect matches the database", r["effect"]["beforeVersion"]==e["before_version"] and r["effect"]["afterVersion"]==e["after_version"]==rb["lamp"][0]["version"] and r["effect"]["lampId"]==e["lamp_id"]),
 ("lamp is off in the database", rb["lamp"][0]["state"]=="OFF"),
 ("four departments ledgered", sorted(d["dept"] for d in r["departments"])==sorted(a["dept"] for a in rb["attestations"]) and len(rb["ledgerRows"])==4),
]
text="Independent check: Python, its own canonical JSON and the 'cryptography' library. No project code.\n\n"
text+="".join(f"{'ok  ' if ok else 'FAIL'} {name}\n" for name,ok in checks)
text+=f"\n{'VALID' if all(ok for _,ok in checks) else 'INVALID'}: receipt {signed['digest']}\n"
open(out+"independent-verification.txt","w").write(text); print(text)
