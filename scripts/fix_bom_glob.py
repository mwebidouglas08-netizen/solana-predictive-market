import json, glob
for p in glob.glob(packages/*/package.json) + glob.glob(tests/*/package.json):
    b = open(p, rb).read()
    if b.startswith(b\xef\xbb\xbf):
        obj = json.loads(b.decode(utf-8-sig))
        open(p, w, encoding=utf-8).write(json.dumps(obj, indent=2) + \n)
        print(fixed, p)
print(ok)
