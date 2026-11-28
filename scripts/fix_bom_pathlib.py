import json, pathlib
for base in ["packages", "tests"]:
    for p in pathlib.Path(base).glob("*/package.json"):
        b = p.read_bytes()
        if b.startswith(b"\xef\xbb\xbf"):
            obj = json.loads(b.decode("utf-8-sig"))
            p.write_text(json.dumps(obj, indent=2) + "\n", encoding="utf-8")
            print("fixed", p)
print("ok")
